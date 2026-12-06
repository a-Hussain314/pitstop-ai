'use client';

import { useState } from 'react';
import { buttonPrimary } from '@/components/ui/Modal';
import { NewAppointmentDialog } from './NewAppointmentDialog';

// The page itself stays a Server Component; only this button needs state
export function NewAppointmentButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonPrimary}>
        + New appointment
      </button>
      {open && <NewAppointmentDialog onClose={() => setOpen(false)} />}
    </>
  );
}
