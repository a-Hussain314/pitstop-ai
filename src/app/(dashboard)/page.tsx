// Server component: no hooks here. Each section is a client component that loads its own data.
import { StatsRow } from '@/components/appointments/StatsRow';
import { AppointmentsTable } from '@/components/appointments/AppointmentsTable';
import { NewAppointmentButton } from '@/components/appointments/NewAppointmentButton';

export default function DashboardPage() {
  return (
    <>
      {/* Page title + the main action, top right */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Appointments</h1>
          <p className="text-sm text-slate-500">Approve AI bookings and manage the schedule.</p>
        </div>
        <NewAppointmentButton />
      </div>
      <StatsRow />
      <AppointmentsTable />
    </>
  );
}
