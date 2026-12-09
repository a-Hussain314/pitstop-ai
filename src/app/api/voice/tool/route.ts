import { z } from 'zod';
import { bookingToolDefinitions, type BookingToolName } from '@/server/ai/tools';
import { runVoiceTool } from '@/server/ai/voice';

const toolNames = Object.keys(bookingToolDefinitions) as [BookingToolName, ...BookingToolName[]];

// The relay message from the browser: which tool, with which arguments (checked again in runVoiceTool)
const toolRequestSchema = z.object({
  name: z.enum(toolNames),
  args: z.record(z.string(), z.unknown()),
});

// POST /api/voice/tool — during a call Gemini sends tool calls to the BROWSER (it holds the WebSocket);
// the browser forwards them here and sends our answer back to Gemini.
// Public like the chat: anyone could call it directly, so it gets the same validation as the chat tools.
export async function POST(req: Request) {
  const parsed = toolRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Invalid request' }, { status: 400 });

  try {
    return Response.json(await runVoiceTool(parsed.data.name, parsed.data.args));
  } catch (err) {
    console.error('❌ voice tool failed', err);
    return Response.json({ ok: false, reason: 'server_error' }, { status: 500 });
  }
}
