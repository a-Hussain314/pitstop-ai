import type { Appointment } from '@/trpc/types';
import { SERVICE_LABEL } from '@/lib/appointments';
import { inputClass } from '@/components/ui/TextField';

// Service dropdown, shared by the booking form and the edit dialog
export function ServiceSelect({
  value,
  onChange,
}: {
  value: Appointment['service'];
  onChange: (service: Appointment['service']) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-slate-500">Service</span>
      <select value={value} onChange={(e) => onChange(e.target.value as Appointment['service'])} className={inputClass}>
        {Object.entries(SERVICE_LABEL).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
