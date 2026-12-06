'use client';

import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';
import { StatCard } from '@/components/ui/StatCard';

export function StatsRow() {
  const trpc = useTRPC();
  const { data, isPending, isError } = useQuery(trpc.appointment.stats.queryOptions());

  if (isPending) return <div className="h-24 animate-pulse rounded-2xl bg-slate-200/60" />;
  if (isError) return <p className="text-sm text-rose-600">Could not load stats.</p>;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Needs approval" value={data.pending} accent="text-amber-600" />
      <StatCard label="Upcoming (confirmed)" value={data.upcoming} />
      <StatCard label="Next 7 days" value={data.next7Days} />
    </div>
  );
}
