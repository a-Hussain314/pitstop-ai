import { createCallerFactory, createTRPCRouter } from './trpc';
import { customerRouter } from './routers/customer';

// All routers together -> "customer.search", ...
export const appRouter = createTRPCRouter({
  customer: customerRouter,
});

// Only the TYPE goes to the frontend (for autocomplete + type checking).
export type AppRouter = typeof appRouter;

// Call procedures directly from server code (used later by the AI).
export const createCaller = createCallerFactory(appRouter);
