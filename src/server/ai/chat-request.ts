import { z } from 'zod';
import { safeValidateUIMessages, type UIMessage } from 'ai';
import { MAX_CHAT_MESSAGES, MAX_CHAT_TEXT_LENGTH } from '@/lib/chat';
import { bookingTools } from './tools';

// The chat endpoint is PUBLIC (customers, no login), so anyone can call it with curl.
// Step 1 (this Zod schema): only what matters for safety and cost.
// Step 2 (safeValidateUIMessages): the AI SDK checks the full message shape.
const chatRequestSchema = z.object({
  messages: z
    .array(
      z.looseObject({
        // Only user/assistant: a 'system' message from the browser could override our instructions
        role: z.enum(['user', 'assistant']),
        parts: z.array(z.looseObject({ type: z.string(), text: z.string().max(MAX_CHAT_TEXT_LENGTH).optional() })),
      }),
    )
    .min(1)
    .max(MAX_CHAT_MESSAGES),
});

// Request → the validated conversation, or null if anything is wrong (→ 400, the model is never called)
export async function parseChatRequest(req: Request): Promise<UIMessage[] | null> {
  const parsed = chatRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return null;

  const validated = await safeValidateUIMessages({ messages: parsed.data.messages, tools: bookingTools });
  return validated.success ? validated.data : null;
}
