'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';
import { formatTime } from '@/lib/appointments';
import { workshopDate } from '@/lib/time';
import { TextField } from '@/components/ui/TextField';

type Props = {
  date: string; // "YYYY-MM-DD" or '' (no day picked yet)
  onDateChange: (date: string) => void;
  value: Date | null; // the picked slot
  onChange: (slot: Date | null) => void;
  current?: Date; // when editing: the appointment's own slot (the server reports it as taken, so we add it back)
};

// Day input + the free 1-hour slots of that day. Used by the booking form and the edit dialog.
export function SlotPicker({ date, onDateChange, value, onChange, current }: Props) {
  const trpc = useTRPC();
  const [today] = useState(() => workshopDate(new Date())); // read the clock once; past days can't be picked
  const slotsQuery = useQuery(trpc.appointment.availableSlots.queryOptions({ date }, { enabled: date !== '' }));

  const slots = [...(slotsQuery.data ?? [])];
  if (current && workshopDate(current) === date && !slots.some((s) => s.getTime() === current.getTime())) {
    slots.push(current);
    slots.sort((a, b) => a.getTime() - b.getTime());
  }

  return (
    <div className="space-y-3">
      <TextField
        label="Day"
        type="date"
        min={today}
        value={date}
        onChange={(e) => {
          onDateChange(e.target.value);
          onChange(null); // a slot from another day is no longer valid
        }}
      />

      {date && (
        <div>
          <p className="mb-2 text-sm text-slate-500">Free slots</p>
          {slotsQuery.isPending ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : slots.length === 0 ? (
            <p className="text-sm text-slate-500">No free slots (closed or fully booked).</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {slots.map((s) => {
                const selected = value?.getTime() === s.getTime();
                const isCurrent = current?.getTime() === s.getTime();
                return (
                  <button
                    key={s.getTime()}
                    type="button"
                    onClick={() => onChange(s)}
                    aria-pressed={selected}
                    className={`rounded-lg px-3 py-1.5 text-sm ring-1 ${
                      selected ? 'bg-slate-900 text-white ring-slate-900' : 'ring-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {formatTime(s)}
                    {isCurrent && <span className="ml-1 opacity-70">(current)</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
