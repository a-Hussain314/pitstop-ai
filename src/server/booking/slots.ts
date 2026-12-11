import { and, gte, lt, ne } from 'drizzle-orm';
import { db } from '@/db';
import { appointments } from '@/db/schema';
import { CLOSE_HOUR, OPEN_HOUR, isWorkingDay, workshopTime } from '@/lib/time';

// Free 1-hour slots of one day ("YYYY-MM-DD"), as exact moments (Date).
// Plain function, no tRPC and no auth: the staff dashboard AND the AI assistant call it.
// Returns only free times, never bookings or customers: safe to show to the public.
// Expects a valid date: each caller validates its own input (tRPC Zod / AI tool schema).
export async function getAvailableSlots(date: string): Promise<Date[]> {
  if (!isWorkingDay(date)) return []; // weekend → closed

  // All slots of that day: 08:00, 09:00 … 16:00 in Vienna
  const slots: Date[] = [];
  for (let hour = OPEN_HOUR; hour < CLOSE_HOUR; hour++) slots.push(workshopTime(date, hour));

  // Active bookings between opening and closing time of that day
  const booked = await db
    .select({ startsAt: appointments.startsAt })
    .from(appointments)
    .where(
      and(
        gte(appointments.startsAt, workshopTime(date, OPEN_HOUR)),
        lt(appointments.startsAt, workshopTime(date, CLOSE_HOUR)),
        ne(appointments.status, 'cancelled'),
      ),
    );

  const taken = new Set(booked.map((b) => b.startsAt.getTime()));
  const now = Date.now();
  return slots.filter((slot) => slot.getTime() > now && !taken.has(slot.getTime()));
}
