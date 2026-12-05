'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@/trpc/client';
import type { Appointment } from '@/trpc/types';
import { SERVICE_LABEL, formatDay, formatTime } from '@/lib/appointments';
import { useRefreshAppointments } from '@/hooks/useRefreshAppointments';
import { errorMessage } from '@/lib/errors';
import { TextField, inputClass } from '@/components/ui/TextField';
import { CustomerPicker, type Customer } from './CustomerPicker';

// Staff books an appointment while on the phone with the customer → status 'confirmed'
export function BookingForm() {
  const trpc = useTRPC();
  const refreshAppointments = useRefreshAppointments();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [service, setService] = useState<Appointment['service']>('oil_change');
  const [date, setDate] = useState(''); // "YYYY-MM-DD" from <input type="date">
  const [slot, setSlot] = useState<Date | null>(null);

  // Free slots only once a day is picked
  const slotsQuery = useQuery(trpc.appointment.availableSlots.queryOptions({ date }, { enabled: date !== '' }));

  const book = useMutation(
    trpc.appointment.book.mutationOptions({
      onSuccess: () => {
        if (customer && slot) toast.success(`Booked: ${customer.name}, ${formatDay(slot)} ${formatTime(slot)}`);
        refreshAppointments(); // dashboard + free slots
        // Reset everything → ready for the next phone call
        setCustomer(null);
        setService('oil_change');
        setDate('');
        setSlot(null);
      },
      // Keep the form as it is, so staff can just pick another slot (e.g. CONFLICT: slot taken a second ago)
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <h2 className="mb-4 font-semibold text-slate-900">New appointment</h2>

      <div className="grid gap-4 md:grid-cols-3">
        <CustomerPicker value={customer} onChange={setCustomer} />

        <label className="block">
          <span className="mb-1 block text-sm text-slate-500">Service</span>
          <select
            value={service}
            onChange={(e) => setService(e.target.value as Appointment['service'])}
            className={inputClass}
          >
            {Object.entries(SERVICE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <TextField
          label="Day"
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setSlot(null); // a slot from another day is no longer valid
          }}
        />
      </div>

      {date && (
        <div className="mt-4">
          <p className="mb-2 text-sm text-slate-500">Free slots</p>
          {slotsQuery.isPending ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : !slotsQuery.data?.length ? (
            <p className="text-sm text-slate-500">No free slots (closed or fully booked).</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {slotsQuery.data.map((s) => (
                <button
                  key={s.getTime()}
                  type="button"
                  onClick={() => setSlot(s)}
                  className={`rounded-lg px-3 py-1.5 text-sm ring-1 ${
                    slot?.getTime() === s.getTime()
                      ? 'bg-slate-900 text-white ring-slate-900'
                      : 'ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {formatTime(s)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-4">
        <p className="text-sm text-slate-500">
          {customer && slot
            ? `${customer.name} · ${SERVICE_LABEL[service]} · ${formatDay(slot)}, ${formatTime(slot)}`
            : 'Pick a customer and a slot'}
        </p>
        <button
          type="button"
          onClick={() => customer && slot && book.mutate({ customerId: customer.id, service, startsAt: slot })}
          disabled={!customer || !slot || book.isPending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-40"
        >
          {book.isPending ? 'Booking…' : 'Book'}
        </button>
      </div>
    </section>
  );
}
