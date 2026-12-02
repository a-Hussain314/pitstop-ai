import { z } from 'zod';
import { asc, ilike, or } from 'drizzle-orm';
import { createTRPCRouter, publicProcedure } from '../trpc';
import { customers } from '@/db/schema';
import { TRPCError } from '@trpc/server';
import { looksLikePhone, normalizePhone } from '@/lib/phone';

export const customerRouter = createTRPCRouter({
  // READ: all customers sorted by name
  list: publicProcedure.query(({ ctx }) =>
    ctx.db.select().from(customers).orderBy(asc(customers.name)),
  ),

  // READ: search by name or phone (staff booking form only; the AI never reads customer data)
  search: publicProcedure
    .input(z.object({ query: z.string().min(2) }))
    .query(({ ctx, input }) => {
      // "0660 12" → "+4366012", so it matches numbers stored as "+43660…"
      const text = looksLikePhone(input.query) ? normalizePhone(input.query) : input.query;
      const pattern = `%${text}%`;
      return ctx.db
        .select()
        .from(customers)
        .where(or(ilike(customers.name, pattern), ilike(customers.phone, pattern)))
        .orderBy(asc(customers.name)) // predictable order: alphabetical
        .limit(8); // enough to pick from; type more to narrow down
    }),

  // WRITE: add a new customer (used by the staff booking form)
  create: publicProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(100),
        phone: z.string().trim().min(6).max(30).transform(normalizePhone),
        car: z.string().trim().min(2).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const [created] = await ctx.db.insert(customers).values(input).returning();
        return created; // the form needs the new id to book right after
      } catch (err) {
        // phone is UNIQUE in the table → Postgres error 23505 if it already exists
        const e = err as { code?: string; cause?: { code?: string } };
        if (e?.code === '23505' || e?.cause?.code === '23505') {
          throw new TRPCError({ code: 'CONFLICT', message: 'A customer with this phone number already exists' });
        }
        throw err;
      }
    }),
});