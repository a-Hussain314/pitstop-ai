'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';

// The ONE place that knows which appointment queries to reload, and when.
//   refresh.everything() → after THIS tab changed an appointment (table, tab counts, free slots)
//   refresh.table()      → the "↻ Refresh" button: rows + tab counts (they come in one response)
//   refresh.availableSlots()  → realtime: free slots in an open booking/edit dialog (never moves table rows)
export function useAppointmentRefresh() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  // pathKey() = every query under that name, whatever its input (any tab, any day, …)
  return {
    everything: () => queryClient.invalidateQueries({ queryKey: trpc.appointment.pathKey() }),
    table: () => queryClient.invalidateQueries({ queryKey: trpc.appointment.list.pathKey() }),
    availableSlots: () => queryClient.invalidateQueries({ queryKey: trpc.appointment.availableSlots.pathKey() }),
  };
}
