import { on } from 'node:events';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, gte, ilike, inArray, lt, ne, or, type SQL } from 'drizzle-orm';
import { createTRPCRouter, protectedProcedure } from '../trpc';
import { appointments, customers, serviceEnum, statusEnum } from '@/db/schema';
import { CLOSE_HOUR, OPEN_HOUR, isWorkingDay, isWorkshopSlot, workshopTime } from '@/lib/time';
import { looksLikePhone, normalizePhone } from '@/lib/phone';
import { SORT_COLUMNS, SORT_DIRECTIONS, type SortColumn } from '@/lib/sort';
import { appointmentEvents, notifyAppointmentsChanged, startListening, type AppointmentChange } from '../realtime';
import { isUniqueViolation } from '../db-errors';

// "8" → "08:00", so the error message always matches the real opening hours
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

// Shared rule for book + update: the server decides what a valid slot is, never the UI.
function assertBookableSlot(startsAt: Date) {
  if (startsAt.getTime() < Date.now()) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot book in the past' });
  }
  if (!isWorkshopSlot(startsAt)) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Pick a full hour within opening hours (Mon–Fri, ${hourLabel(OPEN_HOUR)}–${hourLabel(CLOSE_HOUR - 1)})`,
    });
  }
}

// Sort name from the client → real database column
const ORDER_BY_COLUMN = {
  startsAt: appointments.startsAt, // appointment time
  customer: customers.name,
  createdAt: appointments.createdAt, // when it was booked
} satisfies Record<SortColumn, unknown>; // every sort name must have a column

export const appointmentRouter = createTRPCRouter({
  // READ: appointments with their customer. Everything optional:
  //   list()                                                → all, newest booking first
  //   list({ statuses: ['pending', 'confirmed'] })          → only these statuses
  //   list({ services: ['tire_change'] })                   → only these services
  //   list({ search: 'huber' })                             → customer name or phone contains "huber"
  //   list({ sortBy: 'startsAt', sortDir: 'asc' })          → soonest appointment first
  list: protectedProcedure
    .input(
      z
        .object({
          statuses: z.array(z.enum(statusEnum.enumValues)).optional(),
          services: z.array(z.enum(serviceEnum.enumValues)).optional(),
          search: z.string().trim().max(100).optional(),
          sortBy: z.enum(SORT_COLUMNS).optional(),
          sortDir: z.enum(SORT_DIRECTIONS).optional(),
        })
        .optional(),
    )
    .query(({ ctx, input = {} }) => {
      const { statuses, services, search, sortBy = 'createdAt', sortDir = 'desc' } = input;

      // Only the conditions that were asked for; and() of nothing = no WHERE
      const conditions: (SQL | undefined)[] = [];
      if (statuses?.length) conditions.push(inArray(appointments.status, statuses));
      if (services?.length) conditions.push(inArray(appointments.service, services));
      if (search) {
        const text = looksLikePhone(search) ? normalizePhone(search) : search;
        conditions.push(or(ilike(customers.name, `%${text}%`), ilike(customers.phone, `%${text}%`)));
      }

      const direction = sortDir === 'asc' ? asc : desc;

      return (
        ctx.db
          .select({
            id: appointments.id,
            service: appointments.service,
            startsAt: appointments.startsAt,
            status: appointments.status,
            source: appointments.source,
            notes: appointments.notes,
            createdAt: appointments.createdAt,
            customer: { id: customers.id, name: customers.name, phone: customers.phone, car: customers.car },
          })
          .from(appointments)
          .innerJoin(customers, eq(appointments.customerId, customers.id))
          .where(and(...conditions))
          // id as tie-breaker → same order on every request when values are equal (e.g. same customer)
          .orderBy(direction(ORDER_BY_COLUMN[sortBy]), direction(appointments.id))
      );
    }),

  // READ: KPI numbers for the dashboard, counted by the database
  stats: protectedProcedure.query(async ({ ctx }) => {
    const now = new Date();
    const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    // $count(table, where) → SELECT count(*) FROM table WHERE ...
    // Promise.all runs the 3 queries at the same time instead of one after another
    const [pending, upcoming, next7Days] = await Promise.all([
      ctx.db.$count(appointments, eq(appointments.status, 'pending')),
      ctx.db.$count(appointments, and(eq(appointments.status, 'confirmed'), gte(appointments.startsAt, now))),
      ctx.db.$count(
        appointments,
        and(
          eq(appointments.status, 'confirmed'),
          gte(appointments.startsAt, now),
          lt(appointments.startsAt, weekAhead),
        ),
      ),
    ]);

    return { pending, upcoming, next7Days }; // plain numbers
  }),

  // READ: free 1-hour slots on a day in WORKSHOP time, e.g. { date: "2026-12-10" }
  availableSlots: protectedProcedure
    .input(z.object({ date: z.iso.date() })) // "YYYY-MM-DD" AND a real day (2026-02-31 is rejected)
    .query(async ({ ctx, input }) => {
      if (!isWorkingDay(input.date)) return []; // weekend → closed

      // All slots of that day, as exact moments: 08:00, 09:00 … 16:00 in Vienna
      const slots: Date[] = [];
      for (let hour = OPEN_HOUR; hour < CLOSE_HOUR; hour++) slots.push(workshopTime(input.date, hour));

      // Active bookings between opening and closing time of that day
      const booked = await ctx.db
        .select({ startsAt: appointments.startsAt })
        .from(appointments)
        .where(
          and(
            gte(appointments.startsAt, workshopTime(input.date, OPEN_HOUR)),
            lt(appointments.startsAt, workshopTime(input.date, CLOSE_HOUR)),
            ne(appointments.status, 'cancelled'),
          ),
        );

      const taken = new Set(booked.map((b) => b.startsAt.getTime()));
      const now = Date.now();
      return slots.filter((slot) => slot.getTime() > now && !taken.has(slot.getTime()));
    }),

  // WRITE: staff books while on the phone with the customer → always 'staff' + 'confirmed'.
  // `source` is NOT an input: a browser must never be able to fake an "AI" booking.
  // The AI gets its own procedure later (pending, needs approval).
  book: protectedProcedure
    .input(
      z.object({
        customerId: z.number().int().positive(),
        service: z.enum(serviceEnum.enumValues),
        startsAt: z.coerce.date(),
        notes: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      assertBookableSlot(input.startsAt);
      try {
        const [created] = await ctx.db
          .insert(appointments)
          .values({ ...input, status: 'confirmed', source: 'staff' })
          .returning();
        await notifyAppointmentsChanged({ type: 'created', id: created.id, source: created.source, by: ctx.tabId });
        return created;
      } catch (err) {
        if (isUniqueViolation(err))
          throw new TRPCError({ code: 'CONFLICT', message: 'This time slot is already booked' });
        throw err;
      }
    }),

  // WRITE: staff edits service, time or notes of a pending/confirmed appointment (status stays the same)
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        service: z.enum(serviceEnum.enumValues),
        startsAt: z.coerce.date(),
        notes: z.string().trim().max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      assertBookableSlot(input.startsAt);
      try {
        const [updated] = await ctx.db
          .update(appointments)
          .set({ service: input.service, startsAt: input.startsAt, notes: input.notes || null })
          .where(and(eq(appointments.id, input.id), inArray(appointments.status, ['pending', 'confirmed'])))
          .returning();
        if (!updated) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Only pending or confirmed appointments can be edited' });
        }
        await notifyAppointmentsChanged({ type: 'updated', id: updated.id, source: updated.source, by: ctx.tabId });
        return updated;
      } catch (err) {
        if (isUniqueViolation(err))
          throw new TRPCError({ code: 'CONFLICT', message: 'This time slot is already booked' });
        throw err;
      }
    }),

  // WRITE: staff approves a pending appointment
  approve: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const [updated] = await ctx.db
      .update(appointments)
      .set({ status: 'confirmed' })
      .where(and(eq(appointments.id, input.id), eq(appointments.status, 'pending')))
      .returning();
    if (!updated) throw new TRPCError({ code: 'NOT_FOUND', message: 'No pending appointment with this id' });
    await notifyAppointmentsChanged({ type: 'approved', id: updated.id, source: updated.source, by: ctx.tabId });
    return updated;
  }),

  // WRITE: cancel
  cancel: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const [updated] = await ctx.db
      .update(appointments)
      .set({ status: 'cancelled' })
      .where(and(eq(appointments.id, input.id), ne(appointments.status, 'cancelled')))
      .returning();
    if (!updated) throw new TRPCError({ code: 'NOT_FOUND', message: 'Appointment not found or already cancelled' });
    await notifyAppointmentsChanged({ type: 'cancelled', id: updated.id, source: updated.source, by: ctx.tabId });
    return updated;
  }),

  // REALTIME: keeps an open line (SSE) to the browser and sends every appointment change down it.
  // protectedProcedure → only logged-in staff can open it.
  onChange: protectedProcedure.subscription(async function* ({ signal }) {
    // Make sure this server is listening to Postgres (only the first call really starts it)
    await startListening();

    // Wait for the next 'change' event, send it to the browser, wait again ... forever.
    // `signal` fires when the tab closes → the loop stops and the listener is removed.
    for await (const [change] of on(appointmentEvents, 'change', { signal })) {
      yield change as AppointmentChange;
    }
  }),
});
