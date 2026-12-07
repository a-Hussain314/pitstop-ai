import { initTRPC, TRPCError } from '@trpc/server';
import superjson from 'superjson';
import { db } from '@/db';
import { SESSION_COOKIE, isValidSession } from './session';

// Read one cookie from the raw "Cookie" header: "a=1; pitstop_session=abc" → "abc"
function readCookie(headers: Headers, name: string): string | undefined {
  return headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

// Context: created for every request. Available as `ctx` in every procedure.
export const createTRPCContext = async (opts: { headers: Headers }) => {
  return {
    db,
    headers: opts.headers,
    isLoggedIn: isValidSession(readCookie(opts.headers, SESSION_COOKIE)),
    tabId: opts.headers.get('x-tab-id'), // which browser tab sent this request (null if none)
  };
};

type Context = Awaited<ReturnType<typeof createTRPCContext>>;

// One tRPC instance for the whole app. superjson keeps Dates as Dates.
const t = initTRPC.context<Context>().create({
  transformer: superjson,
  // Settings for subscriptions over SSE (the open line to the browser)
  sse: {
    // Vercel kills a request after 5 min → we end it ourselves at 4.5 min;
    // the browser reconnects right away, the user notices nothing
    maxDurationMs: 4.5 * 60 * 1000,
    // Send a tiny "ping" every 15 s, so proxies don't close a quiet line
    ping: { enabled: true, intervalMs: 15000 },
    // Browser side: no message (not even a ping) for 20 s → the line is dead → reconnect.
    // Must be bigger than the ping interval.
    client: { reconnectAfterInactivityMs: 20000 },
  },
});

// Middleware: runs before/after every procedure, logs how long it took.
const timingMiddleware = t.middleware(async ({ path, type, next }) => {
  const start = Date.now();
  const result = await next();
  console.log(`[tRPC] ${type} ${path} took ${Date.now() - start}ms`);
  return result;
});

// Building blocks we use in the routers.
export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const publicProcedure = t.procedure.use(timingMiddleware);

// Staff-only procedures: no valid session cookie → UNAUTHORIZED, the procedure never runs.
// (The AI chat will use its own public procedures later.)
export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.isLoggedIn) throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Please log in again' });
  return next();
});
