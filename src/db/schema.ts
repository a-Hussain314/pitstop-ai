// `relations` lets Drizzle know how tables are connected,
// so we can later fetch a customer together with their appointments in one query.
import { relations, sql } from 'drizzle-orm';

// Building blocks for PostgreSQL tables and column types.
import {
  pgTable,      // creates a table
  pgEnum,       // creates a list of allowed values (an enum type in Postgres)
  serial,       // auto-incrementing integer: 1, 2, 3...
  integer,      // whole number
  text,         // string of any length
  timestamp,    // date + time
  uniqueIndex,  // rule that prevents duplicate values in a column
} from 'drizzle-orm/pg-core';

// ─────────────────────────────────────────────────────────────
// ENUMS: the only values a column is allowed to have.
// If someone tries to save a value that's not in the list,
// Postgres itself rejects it.
// ─────────────────────────────────────────────────────────────

// Which service the customer booked.
// First argument = name of the enum type inside Postgres.
export const serviceEnum = pgEnum('service', [
  'oil_change',
  'tire_change',
  'inspection',
  'repair',
]);

// Lifecycle of an appointment:
// pending   -> proposed (e.g. by the AI), waiting for staff approval
// confirmed -> approved by a staff member
// done      -> the car was serviced
// cancelled -> cancelled by staff or customer
export const statusEnum = pgEnum('appointment_status', [
  'pending',
  'confirmed',
  'done',
  'cancelled',
]);

// Who created the appointment: a staff member or the AI assistant.
// Useful later for stats like "how many bookings did the AI handle?"
export const sourceEnum = pgEnum('appointment_source', ['staff', 'ai']);

// ─────────────────────────────────────────────────────────────
// TABLE: customers
// ─────────────────────────────────────────────────────────────
// pgTable('customers', {...}) creates a table called "customers" in Postgres.
// In each line:  tsName: type('db_column_name')
//   - the left side is how we use it in TypeScript (camelCase)
//   - the string is the real column name in the database (snake_case)
export const customers = pgTable('customers', {
  // Unique ID for every customer, generated automatically (1, 2, 3...).
  // primaryKey() = the main identifier of each row, can never repeat.
  id: serial('id').primaryKey(),

  // Customer's full name. notNull() = required, can't be empty.
  name: text('name').notNull(),

  // Phone number. unique() = two customers can't have the same number.
  // The AI will use the phone number to find the right customer.
  phone: text('phone').notNull().unique(),

  // Car model, e.g. "VW Golf 2019". No notNull() = optional (can be null).
  car: text('car'),

  // When the row was created.
  // withTimezone: true -> stores the time zone too, so Vienna time and UTC don't get mixed up.
  // defaultNow() -> Postgres fills in the current time automatically.
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ─────────────────────────────────────────────────────────────
// TABLE: appointments
// ─────────────────────────────────────────────────────────────
export const appointments = pgTable(
  'appointments',
  {
    id: serial('id').primaryKey(),

    // FOREIGN KEY: links the appointment to a customer.
    // references(() => customers.id) means this number MUST exist in customers.id.
    // If you try to save an appointment for customer 999 that doesn't exist,
    // Postgres throws an error. The database protects the data itself.
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),

    // The booked service. Only values from serviceEnum are allowed.
    service: serviceEnum('service').notNull(),

    // Date and time of the appointment, stored with time zone.
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),

    // Current status. If we don't send a value, it becomes 'pending'.
    status: statusEnum('status').notNull().default('pending'),

    // Who created it. If we don't send a value, it becomes 'staff'.
    source: sourceEnum('source').notNull().default('staff'),

    // Optional free text, e.g. "Customer will wait at the workshop".
    notes: text('notes'),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },

  // Second argument: extra rules for the table (indexes, constraints).
  // `t` gives us access to the columns defined above.
  (t) => [
    // Only ONE active appointment per time slot.
    // Cancelled appointments are ignored, so a cancelled slot can be booked again.
    // This is called a "partial unique index" (a unique rule with a WHERE condition).
    uniqueIndex('appointments_active_slot_unique')
      .on(t.startsAt)
      .where(sql`${t.status} <> 'cancelled'`),
  ],
);

// ─────────────────────────────────────────────────────────────
// RELATIONS
// ─────────────────────────────────────────────────────────────
// These DON'T change the database. They only tell Drizzle how tables are related,
// so we can write nice queries like:
//   db.query.customers.findFirst({ with: { appointments: true } })

// One customer has MANY appointments.
export const customersRelations = relations(customers, ({ many }) => ({
  appointments: many(appointments),
}));

// Each appointment belongs to ONE customer.
// fields     = the column in THIS table (appointments.customerId)
// references = the column it points to (customers.id)
export const appointmentsRelations = relations(appointments, ({ one }) => ({
  customer: one(customers, {
    fields: [appointments.customerId],
    references: [customers.id],
  }),
}));

// ─────────────────────────────────────────────────────────────
// TYPES generated automatically from the tables.
// If we change a column above, these types update by themselves.
// ─────────────────────────────────────────────────────────────

// Shape of a row when we READ from the table (all columns present).
export type Customer = typeof customers.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;

// Shape of the data when we INSERT a new row.
// Columns with defaults (id, status, source, createdAt) become optional here.
export type NewAppointment = typeof appointments.$inferInsert;