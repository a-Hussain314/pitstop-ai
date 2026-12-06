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

// Human in the loop: staff approves or declines a booking made by the AI.
// Approve = one click (can still be cancelled later). Decline = "Are you sure?" dialog (can't be undone).
// Each table row has its own instance → its own isPending, no need to compare ids.
export function PendingActions({ appointment }: { appointment: Appointment }) {
  const trpc = useTRPC();
  const refreshAppointments = useRefreshAppointments();
  const [confirmDecline, setConfirmDecline] = useState(false);

  const approve = useMutation(
    trpc.appointment.approve.mutationOptions({
      onSuccess: () => {
        toast.success('Appointment approved');
        refreshAppointments();
      },
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );

  const decline = useMutation(
    trpc.appointment.cancel.mutationOptions({
      onSuccess: () => {
        toast.success('Booking declined');
        setConfirmDecline(false);
        refreshAppointments();
      },
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );

  return (
    <div className="flex justify-end gap-1">
      <button
        type="button"
        onClick={() => approve.mutate({ id: appointment.id })}
        disabled={approve.isPending}
        className="rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
      >
        {approve.isPending ? 'Approving…' : 'Approve'}
      </button>
      <button
        type="button"
        onClick={() => setConfirmDecline(true)}
        disabled={approve.isPending}
        className="rounded-md px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-rose-600 disabled:opacity-50"
      >
        Decline
      </button>

      {confirmDecline && (
        <ConfirmDialog
          title="Decline AI booking?"
          description="The requested time slot will be freed for other bookings. This can't be undone."
          keepLabel="Keep booking"
          confirmLabel="Decline booking"
          pendingLabel="Declining…"
          isPending={decline.isPending}
          onConfirm={() => decline.mutate({ id: appointment.id })}
          onClose={() => setConfirmDecline(false)}
        >
          <AppointmentSummary appointment={appointment} />
        </ConfirmDialog>
      )}
    </div>
  );
}
