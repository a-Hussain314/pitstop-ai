import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@/server/root'; // type only → no server code in the browser

export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;

// ONE appointment row as returned by appointment.list (includes the joined customer)
export type Appointment = RouterOutputs['appointment']['list']['items'][number];
