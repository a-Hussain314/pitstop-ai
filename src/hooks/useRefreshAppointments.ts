'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';

// Returns a function that refetches EVERY appointment query: the table (any filter), the stats
// and the free slots. Call it after this tab changed an appointment.
export function useRefreshAppointments() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // pathKey() = every query under appointment.*
  return () => queryClient.invalidateQueries({ queryKey: trpc.appointment.pathKey() });
}
