import { eq } from 'drizzle-orm';
import { db, type DbExecutor } from '@/db';
import { customers } from '@/db/schema';
import { normalizePhone } from '@/lib/phone';

type NewCustomer = { name: string; phone: string; car: string };

// The ONE way to add a customer (staff form and AI requests).
// The phone is stored normalized ("0660 123" → "+43660123") so the UNIQUE rule catches duplicates.
// Throws a unique violation (UNIQUE_CUSTOMER_PHONE) if the number already exists: each caller handles it.
export async function insertCustomer(executor: DbExecutor, customer: NewCustomer) {
  const [created] = await executor
    .insert(customers)
    .values({ ...customer, phone: normalizePhone(customer.phone) })
    .returning();
  return created;
}

// Who is this number? Only for the phone agent, where caller ID proves the caller has the phone.
// Never exposed to the chat or the browser: they can't prove whose number it is.
export async function findCustomerByPhone(phone: string) {
  const [customer] = await db
    .select({ id: customers.id, name: customers.name, car: customers.car })
    .from(customers)
    .where(eq(customers.phone, normalizePhone(phone)))
    .limit(1);
  return customer ?? null;
}
