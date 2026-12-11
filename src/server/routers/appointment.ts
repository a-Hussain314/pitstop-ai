import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, ilike, inArray, ne, or, type SQL } from 'drizzle-orm';
import { createTRPCRouter, protectedProcedure } from '../trpc';
import { appointments, customers, serviceEnum, statusEnum } from '@/db/schema';
import { CLOSE_HOUR, OPEN_HOUR } from '@/lib/time';
import { looksLikePhone, normalizePhone } from '@/lib/phone';
import { SORT_COLUMNS, SORT_DIRECTIONS, type SortColumn } from '@/lib/sort';
import { appointmentChanges, notifyAppointmentsChanged } from '../realtime';
import { isUniqueViolation } from '../db-errors';
import { getAvailableSlots } from '../booking/slots';
import { bookingProblem } from '../booking/rules';
import { insertAppointment } from '../booking/appointments';

type AppointmentStatus = (typeof statusEnum.enumValues)[number];

// "8" → "08:00", so the error message always matches the real opening hours
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

// Turns the shared booking rule into a message for the staff (shown as an error toast)
function assertBookableSlot(startsAt: Date) {
  const problem = bookingProblem(startsAt);
  if (problem === 'past') {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot book in the past' });
  }
  if (problem === 'outside_opening_hours') {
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
  // READ: the appointments table. Everything optional:
  //   list()                                                → all, newest booking first
  //   list({ statuses: ['pending', 'confirmed'] })          → only these statuses (the active tab)
  //   list({ services: ['tire_change'] })                   → only these services
  //   list({ search: 'huber' })                             → customer name or phone contains "huber"
  //   list({ sortBy: 'startsAt', sortDir: 'asc' })          → soonest appointment first
  //
  // Returns { items, meta }:
  //   items       → the rows of the current tab
  //   meta.counts → how many appointments EACH status has (for the tab badges).
  //                 Same search + service filters, but NOT the tab's status filter,
  //                 so every tab can show its own number.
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
    .query(async ({ ctx, input = {} }) => {
      const { statuses, services, search, sortBy = 'createdAt', sortDir = 'desc' } = input;

      // Filters shared by the rows AND the counts (and() of nothing = no WHERE)
      const sharedFilters: (SQL | undefined)[] = [];
      if (services?.length) sharedFilters.push(inArray(appointments.service, services));
      if (search) {
        const text = looksLikePhone(search) ? normalizePhone(search) : search;
        sharedFilters.push(or(ilike(customers.name, `%${text}%`), ilike(customers.phone, `%${text}%`)));
      }

      // The tab's status filter: only for the rows
      const rowFilters = statuses?.length ? [...sharedFilters, inArray(appointments.status, statuses)] : sharedFilters;

      const direction = sortDir === 'asc' ? asc : desc;

      // Two simple queries, sent to the database at the same time → one response for the browser
      const [items, countRows] = await Promise.all([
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
          .where(and(...rowFilters))
          // id as tie-breaker → same order on every request when values are equal (e.g. same customer)
          .orderBy(direction(ORDER_BY_COLUMN[sortBy]), direction(appointments.id)),

        // SELECT status, count(*) … GROUP BY status → [{ status: 'pending', count: 4 }, …]
        ctx.db
          .select({ status: appointments.status, count: count() })
          .from(appointments)
          .innerJoin(customers, eq(appointments.customerId, customers.id))
          .where(and(...sharedFilters))
          .groupBy(appointments.status),
      ]);

      // Every status gets a number, also the ones with no rows (they don't appear in GROUP BY)
      const counts: Record<AppointmentStatus, number> = { pending: 0, confirmed: 0, done: 0, cancelled: 0 };
      for (const row of countRows) counts[row.status] = row.count;

      return { items, meta: { counts } };
    }),

  // READ: free slots of one day, for the staff booking dialog.
  // The logic lives in getAvailableSlots (shared with the AI assistant); this procedure only guards the door.
  availableSlots: protectedProcedure
    .input(z.object({ date: z.iso.date() })) // "YYYY-MM-DD" AND a real day (2026-02-31 is rejected)
    .query(({ input }) => getAvailableSlots(input.date)),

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
        const created = await insertAppointment(ctx.db, { ...input, status: 'confirmed', source: 'staff' });
        await notifyAppointmentsChanged('created', created, ctx.tabId);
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
        await notifyAppointmentsChanged('updated', updated, ctx.tabId);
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
    await notifyAppointmentsChanged('approved', updated, ctx.tabId);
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
    await notifyAppointmentsChanged('cancelled', updated, ctx.tabId);
    return updated;
  }),

  // REALTIME: an open line (SSE) that sends every appointment change to the browser.
  // protectedProcedure → only logged-in staff can open it. The details live in realtime.ts.
  onChange: protectedProcedure.subscription(({ signal }) => appointmentChanges(signal)),
});
