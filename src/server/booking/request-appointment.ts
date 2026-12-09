import { db } from '@/db';
import { serviceEnum } from '@/db/schema';
import { workshopTime } from '@/lib/time';
import { notifyAppointmentsChanged } from '@/server/realtime';
import { UNIQUE_CUSTOMER_PHONE, violatedUniqueRule } from '@/server/db-errors';
import { bookingProblem } from './rules';
import { insertCustomer } from './customers';
import { insertAppointment } from './appointments';

export type AppointmentRequest = {
  name: string;
  phone: string;
  car: string;
  service: (typeof serviceEnum.enumValues)[number];
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:00"
  notes?: string;
};

// Not exceptions: normal answers the model can react to ("sorry, taken, how about…")
export type AppointmentRequestResult =
  | { ok: true; date: string; time: string; status: 'pending' }
  | { ok: false; reason: 'not_bookable' | 'slot_taken' | 'phone_registered' };

// The ONLY way the AI can write to the database: a NEW customer + a PENDING appointment.
// Same rule and same inserts as the staff dashboard; only the policy differs (pending, source 'ai').
export async function requestAppointment(request: AppointmentRequest): Promise<AppointmentRequestResult> {
  const { name, phone, car, service, date, time, notes } = request;
  const startsAt = workshopTime(date, Number(time.slice(0, 2))); // "11:00" → 11:00 in Vienna

  if (bookingProblem(startsAt)) return { ok: false, reason: 'not_bookable' };

  try {
    // All-or-nothing: if the hour is taken, the new customer is rolled back too
    // (otherwise their next try would fail with "phone already registered").
    const created = await db.transaction(async (tx) => {
      const customer = await insertCustomer(tx, { name, phone, car });
      return insertAppointment(tx, {
        customerId: customer.id,
        service,
        startsAt,
        notes,
        status: 'pending',
        source: 'ai',
      });
    });

    // After the commit: dashboard toast "New booking request from the AI assistant" (no staff tab)
    await notifyAppointmentsChanged('created', created, null);
    return { ok: true, date, time, status: 'pending' };
  } catch (err) {
    const rule = violatedUniqueRule(err);
    // A known number: anyone could type someone else's number, so the AI never books for it
    // and never says whose it is. Next step (README): verify the number by SMS code.
    if (rule === UNIQUE_CUSTOMER_PHONE) return { ok: false, reason: 'phone_registered' };
    if (rule) return { ok: false, reason: 'slot_taken' }; // the hour was booked since availableSlots
    throw err;
  }
}
