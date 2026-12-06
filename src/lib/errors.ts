import { TRPCClientError } from '@trpc/client';

const GENERIC = 'Something went wrong. Please try again.';

// Turn any error into a message that is safe and useful to show in a toast.
// - Our own TRPCErrors (e.g. "This time slot is already booked") → shown as they are
// - Zod validation errors (message is a JSON list of issues) → short hint
// - Server crashes, network errors, anything unknown → generic text (never leak internals)
export function errorMessage(error: unknown): string {
  if (!(error instanceof TRPCClientError)) return GENERIC;

  const code: string | undefined = error.data?.code;
  const message = error.message.trim();

  if (code === 'CONFLICT' || code === 'NOT_FOUND' || code === 'UNAUTHORIZED') return message;
  if (code === 'BAD_REQUEST') {
    const isZodDump = message.startsWith('[') || message.startsWith('{');
    return isZodDump ? 'Please check the input and try again.' : message;
  }
  return GENERIC;
}
