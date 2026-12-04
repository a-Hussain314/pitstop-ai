'use client'; // uses hooks + context → must be a client component

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink, routerType } from '@trpc/client';
import { createTRPCContext } from '@trpc/tanstack-react-query';
import { useState } from 'react';
import superjson from 'superjson';
import type { AppRouter } from '@/server/root'; // type only → no server code in the browser

// useTRPC() gives typed helpers, e.g. trpc.appointment.list.queryOptions()
export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

function makeQueryClient() {
  return new QueryClient({
    // Cached data counts as fresh for 30s → no refetch during that time
    defaultOptions: { queries: { staleTime: 30 * 1000 } },
  });
}

// Browser: one shared cache for the whole session.
// Server: a new cache per request, so users never see each other's data.
let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
  if (typeof window === 'undefined') return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}

export function TRPCReactProvider({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  // Lazy init → client is created once, on the first render
  const [trpcClient] = useState(() =>
    createTRPCClient({
      router: routerType<AppRouter>(),
      links: [
        httpBatchLink({
          url: '/api/trpc',
          transformer: superjson, // must match the server
        }),
      ],
    }),
  );

  return (
    // TanStack: runs queries and stores results → needed by useQuery / useMutation
    <QueryClientProvider client={queryClient}>
      {/* tRPC: builds queryKey + queryFn for each procedure → needed by useTRPC */}
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  );
}
