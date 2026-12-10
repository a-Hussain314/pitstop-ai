import { z } from 'zod';
import { agentToolNames, isPhoneAgent, runAgentTool } from '@/server/ai/agent-tools';

const agentRequestSchema = z.object({
  name: z.enum(agentToolNames),
  args: z.record(z.string(), z.unknown()).default({}),
  callerPhone: z.string().trim().min(6).max(30).optional(), // caller ID from LiveKit, trusted only here
});

// POST /api/agent/tool — the phone agent's door to our booking logic (it has no database access).
// 401 for anyone without the agent secret: this route trusts the caller's phone number.
export async function POST(req: Request) {
  if (!isPhoneAgent(req)) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const parsed = agentRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Invalid request' }, { status: 400 });

  try {
    const { name, args, callerPhone } = parsed.data;
    return Response.json(await runAgentTool(name, args, callerPhone));
  } catch (err) {
    console.error('❌ agent tool failed', err);
    return Response.json({ ok: false, reason: 'server_error' }, { status: 500 });
  }
}
