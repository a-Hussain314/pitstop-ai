// Postgres error 23505 = unique_violation: a UNIQUE column or index rejected the row.
// Drizzle sometimes wraps the driver error, so the code can be on the error itself or on its `cause`.
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}
