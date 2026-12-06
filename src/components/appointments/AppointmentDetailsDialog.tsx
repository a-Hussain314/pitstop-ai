'use client';

import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { toast } from 'sonner';
import { useTRPC } from '@/trpc/client';
import type { Appointment } from '@/trpc/types';
import { SERVICE_LABEL, STATUS_STYLE, formatDay, formatTime } from '@/lib/appointments';
import { workshopDate } from '@/lib/time';
import { errorMessage } from '@/lib/errors';
import { useRefreshAppointments } from '@/hooks/useRefreshAppointments';
import { Modal, buttonPrimary, buttonSecondary } from '@/components/ui/Modal';
import { inputClass } from '@/components/ui/TextField';
import { ServiceSelect } from './ServiceSelect';
import { SlotPicker } from './SlotPicker';

// Opens when staff clicks a row: all details, and an Edit mode for service, time and notes.
// Rendered only while open.
export function AppointmentDetailsDialog({
  appointment: a,
  onClose,
}: {
  appointment: Appointment;
  onClose: () => void;
}) {
  const titleId = useId();
  const [editing, setEditing] = useState(false);

  const [openedAt] = useState(() => Date.now()); // read the clock once, when the dialog opens
  // Only appointments that still lie ahead and are pending/confirmed can be changed
  const canEdit = (a.status === 'pending' || a.status === 'confirmed') && a.startsAt.getTime() > openedAt;

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <h3 id={titleId} className="text-lg font-semibold">
        {SERVICE_LABEL[a.service]} · {formatDay(a.startsAt)}, {formatTime(a.startsAt)}
      </h3>
      <div className="mt-2 flex gap-2">
        <span className={`rounded-md px-2 py-0.5 text-xs font-medium capitalize ring-1 ${STATUS_STYLE[a.status]}`}>
          {a.status}
        </span>
        {a.source === 'ai' && (
          <span className="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 ring-1 ring-violet-200">
            Booked by AI
          </span>
        )}
      </div>

      {editing ? (
        <EditForm appointment={a} onCancel={() => setEditing(false)} onSaved={onClose} />
      ) : (
        <>
          <dl className="mt-5 grid grid-cols-[6rem_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-slate-500">Customer</dt>
            <dd className="font-medium text-slate-900">{a.customer.name}</dd>
            <dt className="text-slate-500">Phone</dt>
            <dd>
              <a href={`tel:${a.customer.phone}`} className="text-slate-900 underline-offset-2 hover:underline">
                {a.customer.phone}
              </a>
            </dd>
            <dt className="text-slate-500">Car</dt>
            <dd className="text-slate-900">{a.customer.car}</dd>
            <dt className="text-slate-500">Notes</dt>
            <dd className="whitespace-pre-wrap text-slate-900">
              {a.notes || <span className="text-slate-400">—</span>}
            </dd>
            <dt className="text-slate-500">Booked</dt>
            <dd className="text-slate-900" title={a.createdAt.toLocaleString('de-AT')}>
              {formatDistanceToNowStrict(a.createdAt, { addSuffix: true })}
            </dd>
          </dl>

          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={onClose} className={buttonSecondary}>
              Close
            </button>
            {canEdit && (
              <button type="button" onClick={() => setEditing(true)} className={buttonPrimary}>
                Edit
              </button>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

function EditForm({
  appointment: a,
  onCancel,
  onSaved,
}: {
  appointment: Appointment;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const trpc = useTRPC();
  const refreshAppointments = useRefreshAppointments();

  // Start with the current values
  const [service, setService] = useState(a.service);
  const [date, setDate] = useState(workshopDate(a.startsAt));
  const [slot, setSlot] = useState<Date | null>(a.startsAt);
  const [notes, setNotes] = useState(a.notes ?? '');

  const update = useMutation(
    trpc.appointment.update.mutationOptions({
      onSuccess: () => {
        toast.success('Appointment updated');
        refreshAppointments();
        onSaved();
      },
      onError: (error) => toast.error(errorMessage(error)), // dialog stays open → staff can pick another slot
    }),
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (slot) update.mutate({ id: a.id, service, startsAt: slot, notes });
      }}
      className="mt-5 space-y-4"
    >
      <ServiceSelect value={service} onChange={setService} />
      <SlotPicker date={date} onDateChange={setDate} value={slot} onChange={setSlot} current={a.startsAt} />
      <label className="block">
        <span className="mb-1 block text-sm text-slate-500">Notes</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          maxLength={500}
          className={`${inputClass} resize-none`}
        />
      </label>

      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onCancel} disabled={update.isPending} className={buttonSecondary}>
          Cancel
        </button>
        <button type="submit" disabled={!slot || update.isPending} className={buttonPrimary}>
          {update.isPending ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}
