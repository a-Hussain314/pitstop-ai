import { initTRPC } from '@trpc/server';
import superjson from 'superjson';
import { db } from '@/db';

// Context: created for every request. Available as `ctx` in every procedure.
export const createTRPCContext = async (opts: { headers: Headers }) => {
  return { db, headers: opts.headers };
};

type Context = Awaited<ReturnType<typeof createTRPCContext>>;

// One tRPC instance for the whole app. superjson keeps Dates as Dates.
const t = initTRPC.context<Context>().create({
  transformer: superjson,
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