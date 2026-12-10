import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// Minimal staff login for the demo: one shared username/password from the environment.
// The cookie holds a token derived from SESSION_SECRET, never the password itself.
// Next steps (README): real user accounts, roles, rate limiting on login.

export const SESSION_COOKIE = 'pitstop_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days, in seconds

function env(name: 'ADMIN_USERNAME' | 'ADMIN_PASSWORD' | 'SESSION_SECRET'): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// Constant-time comparison: the time it takes doesn't reveal how many characters matched.
// Hashing first makes both sides the same length, which timingSafeEqual requires.
export function safeEqual(a: string, b: string): boolean {
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}

export function areCredentialsValid(username: string, password: string): boolean {
  // Check both, always (no early return), so a wrong username takes as long as a wrong password
  const userOk = safeEqual(username, env('ADMIN_USERNAME'));
  const passOk = safeEqual(password, env('ADMIN_PASSWORD'));
  return userOk && passOk;
}

// Same input + same secret → same token. Changing SESSION_SECRET logs everybody out.
export function createSessionToken(): string {
  return createHmac('sha256', env('SESSION_SECRET')).update('staff-session').digest('hex');
}

export function isValidSession(token: string | undefined): boolean {
  return !!token && safeEqual(token, createSessionToken());
}
