'use client';

import { useActionState } from 'react';
import { login, type LoginState } from './actions';
import { TextField } from '@/components/ui/TextField';
import { PasswordField } from '@/components/ui/PasswordField';
import { buttonPrimary } from '@/components/ui/Modal';
import Link from 'next/link';
import { Logo } from '@/components/ui/Logo';
import { WORKSHOP_PHONE } from '@/lib/contact';

export default function LoginPage() {
  // useActionState: runs the Server Action on submit, gives back its result and a pending flag
  const [state, formAction, isPending] = useActionState<LoginState, FormData>(login, {});

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <Logo size={40} />
          <div>
            <p className="font-semibold leading-tight text-slate-900">Pitstop AI</p>
            <p className="text-sm text-slate-500">Workshop dashboard</p>
          </div>
        </div>

        <form action={formAction} className="space-y-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h1 className="text-lg font-semibold text-slate-900">Staff login</h1>
          <TextField label="Username" name="username" autoComplete="username" required autoFocus />
          <PasswordField label="Password" name="password" autoComplete="current-password" required />

          {state.error && (
            <p role="alert" className="text-sm text-rose-600">
              {state.error}
            </p>
          )}

          <button type="submit" disabled={isPending} className={`${buttonPrimary} w-full`}>
            {isPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {/* This page is the site's entry point: customers book by chat or by phone, no login */}
        <p className="mt-6 text-center text-sm text-slate-500">
          Customer?{' '}
          <Link href="/chat" className="font-medium text-slate-900 underline">
            Book in the chat
          </Link>{' '}
          or call{' '}
          <a href={WORKSHOP_PHONE.href} className="font-medium text-slate-900 underline">
            {WORKSHOP_PHONE.display}
          </a>
        </p>
      </div>
    </main>
  );
}
