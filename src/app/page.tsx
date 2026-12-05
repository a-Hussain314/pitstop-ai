// Server component: no hooks here. Each section is a client component that loads its own data.
import { PageShell } from '@/components/ui/PageShell';
import { StatsRow } from '@/components/dashboard/StatsRow';
import { AppointmentsTable } from '@/components/dashboard/AppointmentsTable';
import { BookingForm } from '@/components/dashboard/BookingForm';

export default function DashboardPage() {
  return (
    <PageShell>
      <StatsRow />
      <BookingForm />
      <AppointmentsTable />
    </PageShell>
  );
}
