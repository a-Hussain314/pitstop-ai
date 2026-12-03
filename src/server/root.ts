import { createCallerFactory, createTRPCRouter } from './trpc';
import { appointmentRouter } from './routers/appointment';
import { customerRouter } from './routers/customer';

// All routers together -> "appointment.list", "customer.search", ...
export const appRouter = createTRPCRouter({
  appointment: appointmentRouter,
  customer: customerRouter,
});

// Only the TYPE goes to the frontend (for autocomplete + type checking).
export type AppRouter = typeof appRouter;

// Call procedures directly from server code (used later by the AI).
export const createCaller = createCallerFactory(appRouter);