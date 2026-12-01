// MUST be the first import: loads DATABASE_URL from .env (this script runs outside Next.js)
import 'dotenv/config';

import { sql } from 'drizzle-orm';
import { db } from './index';
import { customers, appointments, type NewAppointment } from './schema';

type NewCustomer = typeof customers.$inferInsert;

const CUSTOMER_COUNT = 300;
const APPOINTMENT_COUNT = 75;

// ─────────────────────────────────────────────────────────────
// Seeded random: same "random" data on every run → predictable demos
// ─────────────────────────────────────────────────────────────
let seed = 42;
function random() {
  seed = (seed * 1664525 + 1013904223) % 2 ** 32;
  return seed / 2 ** 32; // 0 ≤ x < 1
}
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];

// Date relative to today at a given hour (computer's local time = Vienna on your machine)
function at(daysFromToday: number, hour: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(hour, 0, 0, 0);
  return d;
}

const FIRST_NAMES = [
  'Max',
  'Anna',
  'Lukas',
  'Sophie',
  'Florian',
  'Julia',
  'David',
  'Lena',
  'Tobias',
  'Katharina',
  'Paul',
  'Laura',
  'Jakob',
  'Sarah',
  'Elias',
  'Hannah',
  'Felix',
  'Lisa',
  'Simon',
  'Marie',
  'Stefan',
  'Eva',
  'Michael',
  'Theresa',
  'Andreas',
  'Johanna',
  'Thomas',
  'Verena',
  'Markus',
  'Nina',
];
const LAST_NAMES = [
  'Huber',
  'Gruber',
  'Wagner',
  'Bauer',
  'Steiner',
  'Moser',
  'Hofer',
  'Leitner',
  'Berger',
  'Fuchs',
  'Eder',
  'Fischer',
  'Schmid',
  'Winkler',
  'Weber',
  'Schwarz',
  'Maier',
  'Schneider',
  'Reiter',
  'Mayer',
  'Brunner',
  'Lehner',
  'Wimmer',
  'Egger',
  'Auer',
  'Pichler',
  'Wolf',
  'Lang',
  'Baumgartner',
  'Haas',
];
const CARS = [
  'VW Golf',
  'VW Passat',
  'VW Polo',
  'Skoda Octavia',
  'Skoda Fabia',
  'BMW 320d',
  'BMW X1',
  'Audi A3',
  'Audi A4',
  'Mercedes C200',
  'Mercedes A180',
  'Toyota Yaris',
  'Toyota Corolla',
  'Seat Leon',
  'Renault Clio',
  'Hyundai i30',
  'Ford Focus',
  'Opel Astra',
  'Tesla Model 3',
  'Kia Ceed',
];
const PHONE_PREFIXES = ['660', '664', '676', '699', '650'];
const SERVICES = ['oil_change', 'tire_change', 'inspection', 'repair'] as const;
const NOTES = [
  'Customer will wait at the workshop',
  'Strange noise from the engine',
  'Brake pads replaced',
  'Winter tires in storage',
  'Booked via phone assistant',
  'Check air conditioning too',
];

async function main() {
  console.log('🌱 Seeding database...');

  // Wipe both tables and reset ids to 1, so the script can run again and again
  await db.execute(sql`TRUNCATE TABLE appointments, customers RESTART IDENTITY CASCADE`);

  // ── Customers ──────────────────────────────────────────────
  const customerRows: NewCustomer[] = Array.from({ length: CUSTOMER_COUNT }, (_, i) => ({
    name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
    // Index in the number → every phone is unique (phone has a unique constraint)
    // Same format as normalizePhone → "+436601000000"
    phone: `+43${pick(PHONE_PREFIXES)}${String(1000000 + i * 7919).slice(-7)}`,
    car: `${pick(CARS)} ${2012 + Math.floor(random() * 13)}`,
  }));
  const insertedCustomers = await db.insert(customers).values(customerRows).returning({ id: customers.id });

  // ── Free slots: weekdays, 08:00–16:00, from 3 weeks ago to 2 weeks ahead (today skipped) ──
  const slots: { day: number; hour: number }[] = [];
  for (let day = -21; day <= 14; day++) {
    if (day === 0) continue;
    const weekday = at(day, 12).getDay(); // 0 = Sunday, 6 = Saturday
    if (weekday === 0 || weekday === 6) continue;
    for (let hour = 8; hour <= 16; hour++) slots.push({ day, hour });
  }
  // Shuffle, then take the first N → every appointment gets a different slot (unique index)
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }

  // ── Appointments ───────────────────────────────────────────
  const appointmentRows: NewAppointment[] = slots.slice(0, APPOINTMENT_COUNT).map(({ day, hour }) => {
    const r = random();
    const isPast = day < 0;

    // Past: mostly done, some cancelled.
    // Future: mostly confirmed, ~15% pending AI bookings, some cancelled.
    let status: NewAppointment['status'];
    let source: NewAppointment['source'] = random() < 0.3 ? 'ai' : 'staff';
    if (isPast) status = r < 0.85 ? 'done' : 'cancelled';
    else if (r < 0.15) {
      status = 'pending';
      source = 'ai'; // only the AI creates pending bookings
    } else status = r < 0.9 ? 'confirmed' : 'cancelled';

    // Booked 0–14 days before the appointment, but never in the future
    const startsAt = at(day, hour);
    const bookedBefore = Math.min(startsAt.getTime(), Date.now());
    const createdAt = new Date(bookedBefore - random() * 14 * 24 * 60 * 60 * 1000);

    return {
      customerId: pick(insertedCustomers).id,
      service: pick(SERVICES),
      startsAt,
      createdAt,
      status,
      source,
      notes: random() < 0.25 ? pick(NOTES) : null,
    };
  });
  await db.insert(appointments).values(appointmentRows);

  const pendingCount = appointmentRows.filter((a) => a.status === 'pending').length;
  console.log(
    `✅ Inserted ${insertedCustomers.length} customers and ${appointmentRows.length} appointments (${pendingCount} pending)`,
  );
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$client.end(); // close the connection, otherwise the script never exits
  });
