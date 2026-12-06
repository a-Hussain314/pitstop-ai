'use client';

import { useState, type InputHTMLAttributes } from 'react';
import { inputClass } from './TextField';

type Props = { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

// Same look as TextField, plus an eye button that shows / hides the password
export function PasswordField({ label, ...inputProps }: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <label className="block">
      <span className="mb-1 block text-sm text-slate-500">{label}</span>
      <span className="relative block">
        {/* pr-10 → the text never runs under the button */}
        <input {...inputProps} type={visible ? 'text' : 'password'} className={`${inputClass} pr-10`} />
        <button
          type="button" // type="button" → clicking it does NOT submit the form
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-slate-400 hover:text-slate-700 focus-visible:text-slate-700 focus-visible:outline-none"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </span>
    </label>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4" aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4" aria-hidden>
      <path d="M2 12s3.5-7 10-7c2 0 3.7.6 5.1 1.5M22 12s-3.5 7-10 7c-2 0-3.7-.6-5.1-1.5" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="M3 3l18 18" strokeLinecap="round" />
    </svg>
  );
}
