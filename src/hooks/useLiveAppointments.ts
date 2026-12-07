import { useQueryClient } from '@tanstack/react-query';
import { useSubscription } from '@trpc/tanstack-react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { TAB_ID, useTRPC } from '@/trpc/client';

// Keeps the realtime line open while the table is on screen.
// listUpdatedAt = when the table's rows were last loaded (TanStack's dataUpdatedAt).
// Returns how many changes from OTHER tabs happened after that → the "N updates" button.
export function useLiveAppointments(listUpdatedAt: number) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [changeTimes, setChangeTimes] = useState<number[]>([]); // when each signal arrived

  useSubscription(
    trpc.appointment.onChange.subscriptionOptions(undefined, {
      onData: (change) => {
        if (change.by === TAB_ID) return; // my own action: this tab already refreshed itself

        // Numbers and free slots don't move table rows → refresh them right away
        queryClient.invalidateQueries({ queryKey: trpc.appointment.stats.queryKey() });
        queryClient.invalidateQueries({ queryKey: trpc.appointment.availableSlots.pathKey() });

        // The table waits for the user → we only count
        setChangeTimes((times) => [...times, Date.now()]);

        if (change.type === 'created' && change.source === 'ai') {
          toast('New booking request from the AI assistant', { description: 'Waiting for your approval' });
        }
      },
    }),
  );

  // Only changes that came AFTER the rows were loaded are "new".
  // Whenever the table reloads (Refresh, own action, filter change), this drops back to 0 by itself.
  return changeTimes.filter((time) => time > listUpdatedAt).length;
}