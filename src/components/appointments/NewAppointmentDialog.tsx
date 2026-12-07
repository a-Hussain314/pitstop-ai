'use client';

import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@/trpc/client';
import type { Appointment } from '@/trpc/types';
import { SERVICE_LABEL, formatDay, formatTime } from '@/lib/appointments';
import { errorMessage } from '@/lib/errors';
import { workshopDate } from '@/lib/time';
import { useRefreshAppointments } from '@/hooks/useRefreshAppointments';
import { Modal, buttonPrimary, buttonSecondary } from '@/components/ui/Modal';
import { inputClass } from '@/components/ui/TextField';
import { CustomerPicker, type Customer } from './CustomerPicker';
import { SlotPicker } from './SlotPicker';
import { ServiceSelect } from './ServiceSelect';

// Staff books an appointment while on the phone with the customer → status 'confirmed'.
// Rendered only while open, so every time it opens the form starts empty (no manual reset needed).
export function NewAppointmentDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const titleId = useId();
  const refreshAppointments = useRefreshAppointments();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [service, setService] = useState<Appointment['service']>('oil_change');
  const [date, setDate] = useState(() => workshopDate(new Date())); // start with today (Vienna)
  const [slot, setSlot] = useState<Date | null>(null);
  const [notes, setNotes] = useState('');

  const book = useMutation(
    trpc.appointment.book.mutationOptions({
      onSuccess: () => {
        if (customer && slot) toast.success(`Booked: ${customer.name}, ${formatDay(slot)} ${formatTime(slot)}`);
        refreshAppointments(); // table, stats + free slots
        onClose();
      },
      // Keep the dialog open, so staff can just pick another slot (e.g. CONFLICT: slot taken a second ago)
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );

  const canBook = !!customer && !!slot && !book.isPending;

  return (
    <Modal onClose={onClose} labelledBy={titleId} size="lg">
      <form
        onSubmit={(e) => {
          e.preventDefault(); // no page reload
          if (customer && slot) {
            book.mutate({ customerId: customer.id, service, startsAt: slot, notes: notes.trim() || undefined });
          }
        }}
      >
        <h3 id={titleId} className="text-lg font-semibold">
          New appointment
        </h3>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <CustomerPicker value={customer} onChange={setCustomer} />
            <ServiceSelect value={service} onChange={setService} />
            <label className="block">
              <span className="mb-1 block text-sm text-slate-500">Notes (optional)</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="e.g. strange noise from the engine"
                className={`${inputClass} resize-none`}
              />
            </label>
          </div>
          <SlotPicker date={date} onDateChange={setDate} value={slot} onChange={setSlot} />
        </div>

        {/* Summary on the left, actions on the right */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-sm text-slate-500">
            {customer && slot
              ? `${customer.name} · ${SERVICE_LABEL[service]} · ${formatDay(slot)}, ${formatTime(slot)}`
              : 'Pick a customer and a slot'}
          </p>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className={buttonSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={!canBook} className={buttonPrimary}>
              {book.isPending ? 'Booking…' : 'Book'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
