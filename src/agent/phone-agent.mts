// The PHONE voice agent: a long-running Node process (NOT part of Next.js, NOT on Vercel).
//
// Who does what on a phone call:
//   LiveKit Cloud  → answers the phone number, puts the caller in a "room", sends us a job
//   this file      → joins the room, connects to Gemini Live, streams audio both ways, runs tools
//   Gemini Live    → the brain: understands the caller, decides which tool to call, speaks
//   our Vercel API → /api/voice/tool runs the booking logic and talks to the database
//
// It does what VoiceCall.tsx does in the browser, but on a server, because a phone has no browser.
// Least privilege: this process holds only a Gemini key, never DATABASE_URL.
//
// Run locally:  npm run agent        (connects to LiveKit Cloud and waits for calls)
import 'dotenv/config'; // load .env (LIVEKIT_*, GOOGLE_API_KEY, PITSTOP_API_URL) before anything else
import { fileURLToPath } from 'node:url';
import { type JobContext, ServerOptions, beta, cli, defineAgent, llm, voice } from '@livekit/agents';
import * as google from '@livekit/agents-plugin-google';
import { bookingInstructions } from '@/server/ai/instructions';
import { VOICE_MODEL } from '@/server/ai/model';
import { bookingToolSchemas, type BookingToolName } from '@/server/ai/tool-schemas';

// Where our Next.js app runs: localhost while testing, the Vercel URL once the agent is deployed
const API_URL = process.env.PITSTOP_API_URL ?? 'http://localhost:3000';

// Gemini asked for a tool → we don't touch the database here, we ask our own API (same route the
// browser uses). It validates the arguments again and returns business errors as values
// (slot_taken, phone_registered, invalid_input), which we hand back to Gemini unchanged.
async function runToolOnServer(name: BookingToolName, args: unknown) {
  try {
    const response = await fetch(`${API_URL}/api/voice/tool`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, args }),
      signal: AbortSignal.timeout(10_000), // never leave the caller in silence forever
    });
    return await response.json();
  } catch (error) {
    console.error('❌ tool request failed', name, error);
    return { ok: false, reason: 'server_error' }; // Gemini apologises instead of going quiet
  }
}

// The same two tools as the chat and the browser call: same names, descriptions and schemas.
// LiveKit sends the schema to Gemini; when Gemini calls the tool, execute() runs here.
const bookingTools = [
  llm.tool({
    name: 'availableSlots',
    description: bookingToolSchemas.availableSlots.description,
    parameters: bookingToolSchemas.availableSlots.inputSchema,
    execute: (args) => runToolOnServer('availableSlots', args),
  }),
  llm.tool({
    name: 'requestAppointment',
    description: bookingToolSchemas.requestAppointment.description,
    parameters: bookingToolSchemas.requestAppointment.inputSchema,
    execute: (args) => runToolOnServer('requestAppointment', args),
  }),
];

// Hanging up: LiveKit's ready-made tool. It waits until the goodbye has been played,
// then closes the session and deletes the room, which disconnects the phone caller.
const endCallTool = beta.createEndCallTool({
  endInstructions: 'Only say goodbye if you have not said it yet.',
});

class BookingAgent extends voice.Agent {
  // Runs once when the agent joins the call: on the phone the agent speaks first
  override async onEnter() {
    this.session.generateReply({ instructions: 'Greet the caller briefly and ask how you can help.' });
  }
}

export default defineAgent({
  // LiveKit calls this once per call ("job"), in a fresh child process
  entry: async (ctx: JobContext) => {
    await ctx.connect(); // join the room the caller is in

    // On a phone call LiveKit tells us the caller's number (caller ID). It can be spoofed,
    // so it only saves the caller from dictating it; staff still confirm every booking by phone.
    const caller = await ctx.waitForParticipant();
    const callerPhone = caller.attributes['sip.phoneNumber'];
    const callerInfo = callerPhone
      ? `\nThe caller is calling from ${callerPhone}. Ask if they want to book with this number instead of asking them to dictate one, and still read it back digit by digit.`
      : '';

    const session = new voice.AgentSession({
      // Gemini Live = the brain. The plugin reads GOOGLE_API_KEY from the environment.
      llm: new google.realtime.RealtimeModel({ model: VOICE_MODEL, voice: 'Puck' }),
    });

    await session.start({
      room: ctx.room,
      agent: new BookingAgent({
        instructions: bookingInstructions('voice') + callerInfo,
        tools: [...bookingTools, endCallTool],
      }),
    });
  },
});

// The name the phone number's dispatch rule asks for (explicit dispatch): the agent joins ONLY
// rooms that request it by name, not every room in the project (LiveKit's advice for phone agents).
export const AGENT_NAME = 'pitstop-booking';

// Start the worker: register with LiveKit Cloud and wait for calls (dev / start from the command line)
cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: AGENT_NAME }));
