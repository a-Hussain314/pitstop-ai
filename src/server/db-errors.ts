// Names of our UNIQUE rules in Postgres (see src/db/schema.ts and the migrations)
export const UNIQUE_CUSTOMER_PHONE = 'customers_phone_unique'; // two customers can't share a phone
export const UNIQUE_ACTIVE_SLOT = 'appointments_active_slot_unique'; // one active appointment per hour

type PostgresError = { code?: string; constraint_name?: string };

// Drizzle sometimes wraps the driver error, so the details are on the error itself or on its `cause`
function postgresError(err: unknown): PostgresError | undefined {
  const e = err as (PostgresError & { cause?: PostgresError }) | null;
  return e?.code ? e : e?.cause;
}

// Postgres error 23505 = unique_violation: a UNIQUE column or index rejected the row.
export function isUniqueViolation(err: unknown): boolean {
  return postgresError(err)?.code === '23505';
}

// Which UNIQUE rule rejected the row? (one transaction can hit several: phone OR time slot)
export function violatedUniqueRule(err: unknown): string | undefined {
  const e = postgresError(err);
  return e?.code === '23505' ? e.constraint_name : undefined;
}
