'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

type Props = {
  onClose: () => void; // Escape, click on the backdrop, or the caller's own buttons
  labelledBy?: string; // id of the title → screen readers announce it
  size?: 'md' | 'lg'; // md = confirmations, details; lg = forms with two columns
  children: React.ReactNode;
};

const WIDTH = { md: 'max-w-md', lg: 'max-w-2xl' };

// Render it only while open:  {open && <Modal …>…</Modal>}
// - createPortal → the dialog lives directly in <body>, so it never inherits styles
//   from where it is used (e.g. a right-aligned, no-wrap table cell)
// - native <dialog> + showModal() → focus stays inside, page behind is inert
// - Escape asks the parent (onClose) instead of closing by itself, so a parent that says "not now"
//   (e.g. while a request is running) really keeps the dialog on screen
export function Modal({ onClose, labelledBy, size = 'md', children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault(); // Escape: don't let the browser close it on its own
        onClose();
      }}
      onClose={() => {
        // Rare: the browser closed it anyway (e.g. Escape pressed twice). Tell the parent, and
        // if the parent still renders this dialog (it said "not now"), show it again.
        onClose();
        requestAnimationFrame(() => {
          const dialog = ref.current;
          if (dialog?.isConnected && !dialog.open) dialog.showModal();
        });
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()} // click on the backdrop
      className={`m-auto w-[calc(100%-2rem)] ${WIDTH[size]} rounded-xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-900/40`}
    >
      {children}
    </dialog>,
    document.body,
  );
}

export const buttonSecondary =
  'rounded-lg px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50';
export const buttonPrimary =
  'rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50';
export const buttonDanger =
  'rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50';
