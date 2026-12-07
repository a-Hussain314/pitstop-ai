'use client';

import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';
import { StatCard } from '@/components/ui/StatCard';

export function StatsRow() {
  const trpc = useTRPC();
  const { data, isPending, isError } = useQuery(trpc.appointment.stats.queryOptions());

  // Loading: three placeholders with the real cards' size → nothing jumps when the numbers arrive
  if (isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[100px] animate-pulse rounded-2xl bg-slate-200/60" />
        ))}
      </div>
    );
  }
  if (isError) return <p className="text-sm text-rose-600">Could not load stats.</p>;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Needs approval" value={data.pending} accent="text-amber-600" />
      <StatCard label="Upcoming (confirmed)" value={data.upcoming} />
      <StatCard label="Next 7 days" value={data.next7Days} />
    </div>
  );
}
