// Server component: no hooks here. Each section is a client component that loads its own data.
import { PageShell } from '@/components/ui/PageShell';
import { StatsRow } from '@/components/dashboard/StatsRow';

export default function DashboardPage() {
  return (
    <PageShell>
      <StatsRow />
    </PageShell>
  );
}
