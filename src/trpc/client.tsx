'use client'; // uses hooks + context → must be a client component

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  TRPCClientError,
  createTRPCClient,
  httpBatchLink,
  httpSubscriptionLink,
  routerType,
  splitLink,
} from '@trpc/client';
import { createTRPCContext } from '@trpc/tanstack-react-query';
import type { AppRouter } from '@/server/root'; // type only → no server code in the browser
import superjson from 'superjson';
import { useState } from 'react';

// useTRPC() gives typed helpers, e.g. trpc.appointment.list.queryOptions()
export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

// A random id for this browser tab. Sent with every request, so the server can put it in the
// realtime signal, and this tab can ignore signals about its own actions.
// (This file also runs once on the server during rendering, where there is no tab.)
// Not crypto.randomUUID(): browsers only allow it on HTTPS or localhost, so it crashes on
// http://192.168.x.x (a phone on the same WiFi). This id needs to be unique, not secret.
export const TAB_ID =
  typeof window === 'undefined' ? 'server' : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

// Session expired or cookie removed → any query/mutation gets UNAUTHORIZED → back to the login page
export function redirectIfLoggedOut(error: unknown) {
  if (error instanceof TRPCClientError && error.data?.code === 'UNAUTHORIZED' && typeof window !== 'undefined') {
    // Full page load on purpose: drops all cached data of the logged-out session
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/login';
  }
}

function makeQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: redirectIfLoggedOut }),
    mutationCache: new MutationCache({ onError: redirectIfLoggedOut }),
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
        // Subscriptions need an open line (SSE); everything else goes in normal batched requests
        splitLink({
          condition: (op) => op.type === 'subscription',
          true: httpSubscriptionLink({
            url: '/api/trpc',
            transformer: superjson,
          }),
          false: httpBatchLink({
            url: '/api/trpc',
            transformer: superjson, // must match the server
            headers: { 'x-tab-id': TAB_ID }, // who made this request → ends up in the signal
          }),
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
