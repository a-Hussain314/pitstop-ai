'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@/trpc/client';
import type { Appointment } from '@/trpc/types';
import { useRefreshAppointments } from '@/hooks/useRefreshAppointments';
import { errorMessage } from '@/lib/errors';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AppointmentSummary } from './AppointmentSummary';

// Cancel an upcoming confirmed appointment, after an "Are you sure?" dialog
export function CancelButton({ appointment }: { appointment: Appointment }) {
  const trpc = useTRPC();
  const refreshAppointments = useRefreshAppointments();
  const [open, setOpen] = useState(false);

  const cancel = useMutation(
    trpc.appointment.cancel.mutationOptions({
      onSuccess: () => {
        toast.success('Appointment cancelled');
        setOpen(false);
        refreshAppointments();
      },
      onError: (error) => toast.error(errorMessage(error)), // dialog stays open → staff can retry
    }),
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md px-2 py-1 text-xs text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-rose-600"
      >
        Cancel
      </button>

      {open && (
        <ConfirmDialog
          title="Cancel appointment?"
          description="The customer's time slot will be freed for other bookings. This can't be undone."
          keepLabel="Keep appointment"
          confirmLabel="Cancel appointment"
          pendingLabel="Cancelling…"
          isPending={cancel.isPending}
          onConfirm={() => cancel.mutate({ id: appointment.id })}
          onClose={() => setOpen(false)}
        >
          <AppointmentSummary appointment={appointment} />
        </ConfirmDialog>
      )}
    </>
  );
}
