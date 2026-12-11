import type { DbExecutor } from '@/db';
import { appointments, serviceEnum } from '@/db/schema';

// Staff bookings are confirmed at once; AI bookings wait for a human (human-in-the-loop)
type NewAppointment = {
  customerId: number;
  service: (typeof serviceEnum.enumValues)[number];
  startsAt: Date;
  notes?: string;
} & ({ status: 'confirmed'; source: 'staff' } | { status: 'pending'; source: 'ai' });

// The ONE way to add an appointment (staff `book` and AI `requestAppointmentForNewCustomer`).
// Throws a unique violation (UNIQUE_ACTIVE_SLOT) if the hour is already taken: each caller handles it.
// No realtime notify here: inside a transaction we must only notify AFTER the commit.
export async function insertAppointment(executor: DbExecutor, appointment: NewAppointment) {
  const [created] = await executor.insert(appointments).values(appointment).returning();
  return created;
}
