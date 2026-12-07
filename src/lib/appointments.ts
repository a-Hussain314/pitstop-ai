import type { Appointment } from '@/trpc/types';
import { WORKSHOP_TZ } from './time';

export const SERVICE_LABEL: Record<Appointment['service'], string> = {
  oil_change: 'Oil change',
  tire_change: 'Tire change',
  inspection: 'Inspection',
  repair: 'Repair',
};

export const STATUS_STYLE: Record<Appointment['status'], string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  done: 'bg-slate-100 text-slate-600 ring-slate-200',
  cancelled: 'bg-rose-50 text-rose-700 ring-rose-200',
};

// Always show times in the workshop's time zone, not the viewer's
const dayFormat = new Intl.DateTimeFormat('de-AT', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  timeZone: WORKSHOP_TZ,
});
const timeFormat = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit', timeZone: WORKSHOP_TZ });

export const formatDay = (date: Date) => dayFormat.format(date);
export const formatTime = (date: Date) => timeFormat.format(date);
