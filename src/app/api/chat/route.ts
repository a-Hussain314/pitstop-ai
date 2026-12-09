import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream } from 'ai';
import { chatModel } from '@/server/ai/model';
import { BOOKING_INSTRUCTIONS } from '@/server/ai/instructions';
import { parseChatRequest } from '@/server/ai/chat-request';

// Vercel stops the function after 30 seconds (must stay above the 25 s model timeout below)
export const maxDuration = 30;

// What the customer sees when something goes wrong. The real error stays in our server logs.
const FRIENDLY_ERROR = 'Sorry, the assistant is busy right now. Please try again in a minute.';

// POST /api/chat — called by useChat in <ChatBox /> with the WHOLE conversation every time
export async function POST(req: Request) {
  const messages = await parseChatRequest(req);
  if (!messages) return Response.json({ error: 'Invalid request' }, { status: 400 });

  const result = streamText({
    model: chatModel,
    instructions: BOOKING_INSTRUCTIONS, // fixed on the server: the browser can never change them
    messages: await convertToModelMessages(messages), // UI format (ids, parts) → model format

    maxOutputTokens: 600, // a short chat answer; also caps the cost of one reply
    maxRetries: 1, // 1 try + 1 retry (the default 2 retries made the customer wait a full minute)
    timeout: { totalMs: 25_000 }, // give up and show FRIENDLY_ERROR instead of spinning forever
    abortSignal: req.signal, // the customer closed the tab → stop generating (and paying)

    // Errors happen INSIDE the stream (after the 200 response started), so nothing
    // throws here: without this callback they would be silently swallowed
    onError: ({ error }) => console.error('❌ chat stream failed', error),
  });

  // Model output → UI chunks (toUIMessageStream) → HTTP response as SSE (createUIMessageStreamResponse)
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream, onError: () => FRIENDLY_ERROR }),
  });
}
