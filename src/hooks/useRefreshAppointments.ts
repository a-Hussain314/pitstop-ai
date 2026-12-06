'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';

// Returns a function that refetches EVERY appointment.list query
// (all, pending, each table filter). Call it after any mutation that changes appointments.
export function useRefreshAppointments() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // pathKey() = every query under appointment.* (list with any filter + stats)
  return () => queryClient.invalidateQueries({ queryKey: trpc.appointment.pathKey() });
}
