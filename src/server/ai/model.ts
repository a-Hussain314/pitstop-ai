import { google } from '@ai-sdk/google';

// The ONE place that decides which Gemini model the assistant uses.
// flash-lite: free tier, fast, and plenty for booking conversations.
// (gemini-3.5-flash kept answering 503 "high demand" on the free tier.)
// The provider reads GOOGLE_GENERATIVE_AI_API_KEY from the environment by itself.
export const chatModel = google('gemini-3.5-flash-lite');

// Phone calls (speech-to-speech), used by the LiveKit phone agent (src/agent/phone-agent.mts).
// Kept here, in an import-light file, so the agent can read it without pulling in database code.
// gemini-3.8-live (GA, Sep 2026): in our phone tests clearly steadier than 3.1-flash-live-preview
// (followed the call flow, called the tools reliably, better voice). Override: PHONE_MODEL.
export const DEFAULT_PHONE_MODEL = 'gemini-3.8-live';
