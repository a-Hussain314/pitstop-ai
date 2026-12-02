import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { appRouter } from '@/server/root';
import { createTRPCContext } from '@/server/trpc';

// One Next.js route that receives EVERY tRPC request (/api/trpc/...)
// and hands it to tRPC.
const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ headers: req.headers }),
    onError: ({ path, error }) => console.error(`❌ tRPC ${path}: ${error.message}`),
  });

export { handler as GET, handler as POST };