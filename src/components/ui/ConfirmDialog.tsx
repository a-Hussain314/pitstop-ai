'use client';

import { useId } from 'react';
import { Modal, buttonDanger, buttonSecondary } from './Modal';

type Props = {
  title: string;
  description: string;
  children?: React.ReactNode; // optional details, e.g. the appointment summary
  keepLabel: string; // safe button
  confirmLabel: string; // destructive button
  pendingLabel: string;
  isPending: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

// "Are you sure?" for actions that can't be undone. Render only while open.
export function ConfirmDialog({
  title,
  description,
  children,
  keepLabel,
  confirmLabel,
  pendingLabel,
  isPending,
  onConfirm,
  onClose,
}: Props) {
  const titleId = useId();

  return (
    <Modal onClose={() => !isPending && onClose()} labelledBy={titleId}>
      <h3 id={titleId} className="text-lg font-semibold">
        {title}
      </h3>
      <p className="mt-2 text-sm text-slate-500">{description}</p>

      {children && <div className="mt-5">{children}</div>}

      <div className="mt-6 flex justify-end gap-3">
        {/* Safe button first → it gets the focus, so an accidental Enter does nothing harmful */}
        <button type="button" onClick={onClose} disabled={isPending} className={buttonSecondary}>
          {keepLabel}
        </button>
        <button type="button" onClick={onConfirm} disabled={isPending} className={buttonDanger}>
          {isPending ? pendingLabel : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
