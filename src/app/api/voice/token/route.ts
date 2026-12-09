import { createVoiceToken } from '@/server/ai/voice';

// POST /api/voice/token — called by <VoiceCall /> when the customer taps "Start call".
// Public (customers don't log in). The real API key never leaves the server:
// the browser gets a 1-use token that expires in a minute if unused.
export async function POST() {
  try {
    return Response.json(await createVoiceToken());
  } catch (err) {
    console.error('❌ voice token failed', err);
    return Response.json({ error: 'The assistant is not available right now.' }, { status: 503 });
  }
}
