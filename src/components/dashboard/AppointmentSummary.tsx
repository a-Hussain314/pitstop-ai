import type { Appointment } from '@/trpc/types';
import { SERVICE_LABEL, formatDay, formatTime } from '@/lib/appointments';

// Which appointment a dialog is about
export function AppointmentSummary({ appointment }: { appointment: Appointment }) {
  return (
    <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
      <p className="font-medium text-slate-900">{appointment.customer.name}</p>
      <p className="mt-0.5 text-slate-500">
        {SERVICE_LABEL[appointment.service]} · {formatDay(appointment.startsAt)}, {formatTime(appointment.startsAt)}
      </p>
    </div>
  );
}
