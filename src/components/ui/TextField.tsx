import type { InputHTMLAttributes } from 'react';

// One look for every text input / select in the app
export const inputClass =
  'w-full rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-200 outline-none focus:ring-slate-400';

// <label> wraps the input → clicking the label focuses the input, screen readers read it
export function TextField({ label, ...inputProps }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-slate-500">{label}</span>
      <input {...inputProps} className={inputClass} />
    </label>
  );
}
