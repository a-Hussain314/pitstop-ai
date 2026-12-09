import { z } from 'zod';
import { GoogleGenAI, Modality, type FunctionDeclaration, type LiveConnectConfig } from '@google/genai';
import { bookingInstructions } from './instructions';
import { bookingToolDefinitions, type BookingToolName } from './tools';

// Gemini Live model on the free tier (audio in, audio out). Tool calls are synchronous:
// the model waits silently until we send the result.
export const VOICE_MODEL = 'gemini-3.1-flash-live-preview';

// Server-side client with the REAL key. Ephemeral tokens only exist in the v1alpha API.
const google = new GoogleGenAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
  httpOptions: { apiVersion: 'v1alpha' },
});

// The model can't hang up by itself (the browser holds the WebSocket), so it ASKS with this tool.
// Voice only, and handled in the browser (no database): see VoiceCall.tsx.
export const END_CALL_TOOL = 'endCall';
const endCallDeclaration: FunctionDeclaration = {
  name: END_CALL_TOOL,
  description: 'Hang up the phone call. Call it only after the conversation is over and you have said goodbye.',
};

// Our tools in the shape Gemini Live wants: name + description + JSON Schema (no code).
// Same descriptions and schemas as the chat: they come from bookingToolDefinitions.
function voiceFunctionDeclarations(): FunctionDeclaration[] {
  const bookingDeclarations = Object.entries(bookingToolDefinitions).map(([name, definition]) => {
    const parameters = z.toJSONSchema(definition.inputSchema); // Zod → JSON Schema
    delete parameters.$schema; // meta field Gemini doesn't need
    return { name, description: definition.description, parametersJsonSchema: parameters };
  });
  return [...bookingDeclarations, endCallDeclaration];
}

// Everything about the call, decided on the SERVER and locked inside the token:
// the browser can't change the instructions, the tools or the model.
function voiceSessionConfig(): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: bookingInstructions('voice'),
    tools: [{ functionDeclarations: voiceFunctionDeclarations() }],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } }, // young, upbeat male voice
  };
}

// A short-lived token the browser uses INSTEAD of our API key to open the WebSocket to Gemini.
export async function createVoiceToken() {
  const now = Date.now();
  const token = await google.authTokens.create({
    config: {
      uses: 1, // opens exactly one call
      newSessionExpireTime: new Date(now + 60_000).toISOString(), // the call must start within 1 minute
      expireTime: new Date(now + 10 * 60_000).toISOString(), // and can't run longer than 10 minutes
      liveConnectConstraints: { model: VOICE_MODEL, config: voiceSessionConfig() }, // locked
    },
  });
  return { token: token.name!, model: VOICE_MODEL };
}

// Runs a tool the model asked for during a call. The browser relays the call to us
// (POST /api/voice/tool), so the input is untrusted: validate it with the same Zod schema.
// Problems go back to the MODEL as a normal result, so it can apologize or ask again.
export async function runVoiceTool(name: BookingToolName, args: unknown) {
  switch (name) {
    case 'availableSlots': {
      const input = bookingToolDefinitions.availableSlots.inputSchema.safeParse(args);
      return input.success ? bookingToolDefinitions.availableSlots.run(input.data) : invalidInput(input.error);
    }
    case 'requestAppointment': {
      const input = bookingToolDefinitions.requestAppointment.inputSchema.safeParse(args);
      return input.success ? bookingToolDefinitions.requestAppointment.run(input.data) : invalidInput(input.error);
    }
  }
}

function invalidInput(error: z.ZodError) {
  return { ok: false, reason: 'invalid_input', details: z.flattenError(error).fieldErrors };
}
