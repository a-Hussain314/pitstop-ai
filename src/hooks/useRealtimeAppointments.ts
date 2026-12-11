'use client';

import { useSubscription } from '@trpc/tanstack-react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { redirectIfLoggedOut, useTRPC } from '@/trpc/client';
import { TAB_ID } from '@/trpc/tab-id';
import { useAppointmentRefresh } from './useAppointmentRefresh';

// Keeps the realtime line open while the table is on screen.
//
// The table itself never reloads on its own (rows must not move under the cursor). Instead:
//   - every change made in ANOTHER tab is counted → the "↻ N updates" button
//   - a new AI booking also shows a toast
//   - free slots refresh at once (they only appear inside the booking/edit dialog)
//
// tableLoadedAt   = when the table's rows were last loaded (TanStack's dataUpdatedAt).
// onReviewRequest = the toast's "Review" button (the table jumps to the Pending tab).
// unseenChanges = changes that arrived AFTER that → drops back to 0 by itself whenever the table
//                 reloads (Refresh button, own action, tab/filter change, coming back to the tab).
export function useRealtimeAppointments({
  tableLoadedAt,
  onReviewRequest,
}: {
  tableLoadedAt: number;
  onReviewRequest: () => void;
}) {
  const trpc = useTRPC();
  const refresh = useAppointmentRefresh();
  const [arrivalTimes, setArrivalTimes] = useState<number[]>([]); // when each signal arrived

  useSubscription(
    trpc.appointment.onChange.subscriptionOptions(undefined, {
      // Every time the line opens: on page load AND after every reconnect (every 4.5 min, or when the
      // network comes back). A signal may have been missed in the gap → refresh the free slots.
      onStarted: refresh.availableSlots,

      onData: (change) => {
        if (change.byTab === TAB_ID) return; // my own action: this tab already refreshed itself

        refresh.availableSlots();
        setArrivalTimes((times) => [...times, Date.now()]);

        if (change.type === 'created' && change.source === 'ai') {
          toast('New booking request from the AI assistant', {
            description: 'Waiting for your approval',
            action: { label: 'Review', onClick: onReviewRequest },
          });
        }
      },

      // Session expired → the line can't reopen → back to the login page (like every other query)
      onError: redirectIfLoggedOut,
    }),
  );

  const unseenChanges = arrivalTimes.filter((time) => time > tableLoadedAt).length;
  return { unseenChanges };
}
