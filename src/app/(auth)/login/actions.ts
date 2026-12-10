'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, SESSION_MAX_AGE, areCredentialsValid, createSessionToken } from '@/server/session';

export type LoginState = { error?: string };

// Server Action used by the login form. Runs only on the server, so the password check
// and the secret never reach the browser.
export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get('username') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (!areCredentialsValid(username, password)) {
    return { error: 'Wrong username or password' };
  }

  (await cookies()).set(SESSION_COOKIE, createSessionToken(), {
    httpOnly: true, // JavaScript in the browser can't read it
    secure: process.env.NODE_ENV === 'production', // HTTPS only on Vercel
    sameSite: 'lax', // not sent with cross-site POSTs
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  redirect('/dashboard');
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}
