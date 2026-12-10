import { formatInTimeZone } from 'date-fns-tz';
import { db } from '@/db';
import { serviceEnum } from '@/db/schema';
import { WORKSHOP_TZ, workshopTime } from '@/lib/time';
import { notifyAppointmentsChanged } from '@/server/realtime';
import { UNIQUE_CUSTOMER_PHONE, violatedUniqueRule } from '@/server/db-errors';
import { bookingProblem } from './rules';
import { findCustomerByPhone, insertCustomer } from './customers';
import { insertAppointment } from './appointments';

type Service = (typeof serviceEnum.enumValues)[number];

// What the customer wants: the same for a new customer and a known caller
type AppointmentSlot = {
  service: Service;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:00"
  notes?: string;
};

export type AppointmentRequest = AppointmentSlot & { name: string; phone: string; car: string };

// Not exceptions: normal answers the model can react to ("sorry, taken, how about…").
// The weekday comes from OUR clock, so the model says the day that was really booked.
export type AppointmentRequestResult =
  | { ok: true; date: string; weekday: string; time: string; status: 'pending' }
  | { ok: false; reason: 'not_bookable'; hint: string }
  | { ok: false; reason: 'slot_taken' | 'phone_registered' | 'unknown_caller' };

const NOT_BOOKABLE = {
  ok: false,
  reason: 'not_bookable',
  hint: 'Only Monday to Friday, on the full hour within opening hours, in the future. Saturday and Sunday are closed.',
} as const;

// "11:00" on "2026-12-15" → that moment in Vienna, or null if the workshop can't take it (weekend, past, closed hour)
function bookableStart({ date, time }: AppointmentSlot): Date | null {
  const startsAt = workshopTime(date, Number(time.slice(0, 2)));
  return bookingProblem(startsAt) ? null : startsAt;
}

function booked(startsAt: Date, { date, time }: AppointmentSlot): AppointmentRequestResult {
  return { ok: true, date, weekday: formatInTimeZone(startsAt, WORKSHOP_TZ, 'EEEE'), time, status: 'pending' };
}

// Chat, browser voice and phone (for someone else): a NEW customer + a PENDING appointment.
// Same rule and same inserts as the staff dashboard; only the policy differs (pending, source 'ai').
export async function requestAppointment(request: AppointmentRequest): Promise<AppointmentRequestResult> {
  const { name, phone, car, ...slot } = request;
  const startsAt = bookableStart(slot);
  if (!startsAt) return NOT_BOOKABLE;

  try {
    // All-or-nothing: if the hour is taken, the new customer is rolled back too
    // (otherwise their next try would fail with "phone already registered").
    const created = await db.transaction(async (tx) => {
      const customer = await insertCustomer(tx, { name, phone, car });
      return insertAppointment(tx, {
        customerId: customer.id,
        service: slot.service,
        startsAt,
        notes: slot.notes,
        status: 'pending',
        source: 'ai',
      });
    });

    // After the commit: dashboard toast "New booking request from the AI assistant" (no staff tab)
    await notifyAppointmentsChanged('created', created, null);
    return booked(startsAt, slot);
  } catch (err) {
    const rule = violatedUniqueRule(err);
    // A known number: in chat or browser anyone could type someone else's number, so the AI never
    // books for it and never says whose it is. (Phone calls: requestAppointmentForCaller below.)
    if (rule === UNIQUE_CUSTOMER_PHONE) return { ok: false, reason: 'phone_registered' };
    if (rule) return { ok: false, reason: 'slot_taken' }; // the hour was booked since availableSlots
    throw err;
  }
}

// PHONE ONLY: book for the EXISTING customer who is calling. `callerPhone` must come from the phone
// network (caller ID via LiveKit), never from the model or the caller's words: owning the phone that
// is calling is our identity check. Still PENDING: caller ID can be spoofed, staff confirm by phone.
export async function requestAppointmentForCaller(
  callerPhone: string,
  slot: AppointmentSlot,
): Promise<AppointmentRequestResult> {
  const startsAt = bookableStart(slot);
  if (!startsAt) return NOT_BOOKABLE;

  const customer = await findCustomerByPhone(callerPhone);
  if (!customer) return { ok: false, reason: 'unknown_caller' };

  try {
    const created = await insertAppointment(db, {
      customerId: customer.id,
      service: slot.service,
      startsAt,
      notes: slot.notes,
      status: 'pending',
      source: 'ai',
    });
    await notifyAppointmentsChanged('created', created, null);
    return booked(startsAt, slot);
  } catch (err) {
    if (violatedUniqueRule(err)) return { ok: false, reason: 'slot_taken' };
    throw err;
  }
}
