'use client';

import { useState } from 'react';

const MIN_SPIN_MS = 500; // shorter spins look like a flicker (Firefox/SAP guidelines: 400–500 ms)
const CHECK_MS = 1000; // how long "✓ Updated" stays after a refresh

type Props = {
  unseenChanges: number; // changes from other tabs that are not in the table yet (realtime)
  isFetching: boolean; // the table is loading for another reason (tab or filter change)
  onRefresh: () => Promise<unknown>; // resolves when the new data has arrived
};

// "↻ Refresh" normally; turns amber "↻ 3 updates" when other tabs changed something.
// The table only reloads when the user clicks it, so rows never move under the cursor.
// After a click: the icon spins for at least 0.5 s, then a green "✓ Updated" for 1 s → the user SEES it worked,
// even when the request took 50 ms and nothing changed.
export function RefreshButton({ unseenChanges, isFetching, onRefresh }: Props) {
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'done'>('idle');
  const hasChanges = unseenChanges > 0;

  const handleClick = async () => {
    setPhase('spinning');
    // Wait for BOTH: the new data (applied to the table as soon as it arrives) and the minimum spin
    await Promise.all([onRefresh(), new Promise((resolve) => setTimeout(resolve, MIN_SPIN_MS))]);
    setPhase('done');
    setTimeout(() => setPhase('idle'), CHECK_MS);
  };

  const spinning = phase === 'spinning' || isFetching;

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-live="polite" // screen readers hear "Updated" too
      disabled={spinning}
      className={`inline-flex min-w-[6.5rem] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm ring-1 ${
        hasChanges
          ? 'bg-amber-50 font-medium text-amber-800 ring-amber-300 hover:bg-amber-100'
          : 'text-slate-600 ring-slate-200 hover:bg-slate-50'
      }`}
    >
      {phase === 'done' ? (
        <span aria-hidden className="text-emerald-600">
          ✓
        </span>
      ) : (
        <span aria-hidden className={spinning ? 'animate-spin' : ''}>
          ↻
        </span>
      )}
      {phase === 'done'
        ? 'Updated'
        : hasChanges
          ? `${unseenChanges} ${unseenChanges === 1 ? 'update' : 'updates'}`
          : 'Refresh'}
    </button>
  );
}
