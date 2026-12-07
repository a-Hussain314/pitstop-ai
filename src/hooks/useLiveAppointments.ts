import { useQueryClient } from '@tanstack/react-query';
import { useSubscription } from '@trpc/tanstack-react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { TAB_ID, redirectIfLoggedOut, useTRPC } from '@/trpc/client';

// Keeps the realtime line open while the table is on screen.
// listUpdatedAt = when the table's rows were last loaded (TanStack's dataUpdatedAt).
// Returns how many changes from OTHER tabs happened after that → the "N updates" button.
export function useLiveAppointments(listUpdatedAt: number) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [changeTimes, setChangeTimes] = useState<number[]>([]); // when each signal arrived

  // Numbers and free slots don't move table rows → safe to refresh any time
  const refreshNumbers = () => {
    queryClient.invalidateQueries({ queryKey: trpc.appointment.stats.queryKey() });
    queryClient.invalidateQueries({ queryKey: trpc.appointment.availableSlots.pathKey() });
  };

  useSubscription(
    trpc.appointment.onChange.subscriptionOptions(undefined, {
      // Called every time the line opens: on page load AND after every reconnect (every 4.5 min,
      // or when the network comes back). A signal may have been missed in the gap → refresh the numbers.
      // (On page load this is one extra small request; that's the price of keeping it simple.)
      onStarted: refreshNumbers,

      onData: (change) => {
        if (change.by === TAB_ID) return; // my own action: this tab already refreshed itself

        refreshNumbers();

        // The table waits for the user → we only count
        setChangeTimes((times) => [...times, Date.now()]);

        if (change.type === 'created' && change.source === 'ai') {
          toast('New booking request from the AI assistant', { description: 'Waiting for your approval' });
        }
      },

      // Session expired → the line can't reopen → back to the login page (like every other query)
      onError: redirectIfLoggedOut,
    }),
  );

  // Only changes that came AFTER the rows were loaded are "new".
  // Whenever the table reloads (Refresh, own action, filter change), this drops back to 0 by itself.
  return changeTimes.filter((time) => time > listUpdatedAt).length;
}
