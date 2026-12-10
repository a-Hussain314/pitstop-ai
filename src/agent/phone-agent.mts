// The PHONE voice agent: a long-running Node process (NOT part of Next.js, NOT on Vercel).
//
// Who does what on a phone call:
//   LiveKit Cloud  → answers the phone number, puts the caller in a "room", sends us a job
//   this file      → joins the room, connects to Gemini Live, streams audio both ways, runs tools
//   Gemini Live    → the brain: understands the caller, decides which tool to call, speaks
//   our Vercel API → /api/agent/tool (agent-only) runs the booking logic and talks to the database
//
// A phone has no browser, so the code that holds the call open must run on a server: this process.
// Least privilege: this process holds only a Gemini key and the agent secret, never DATABASE_URL.
//
// Run locally:  npm run agent        (connects to LiveKit Cloud and waits for calls)
import 'dotenv/config'; // load .env (LIVEKIT_*, GOOGLE_API_KEY, PITSTOP_API_URL, AGENT_SECRET) before anything else
import { fileURLToPath } from 'node:url';
import { type JobContext, ServerOptions, beta, cli, defineAgent, llm, voice } from '@livekit/agents';
import * as google from '@livekit/agents-plugin-google';
import { bookingInstructions } from '@/server/ai/instructions';
import { VOICE_MODEL } from '@/server/ai/model';
import type { AgentToolName } from '@/server/ai/agent-tools';
import { bookingToolSchemas, callerToolSchemas } from '@/server/ai/tool-schemas';

// The name the phone number's dispatch rule asks for (explicit dispatch): the agent joins ONLY
// rooms that request it by name, not every room in the project (LiveKit's advice for phone agents).
const AGENT_NAME = 'pitstop-booking';
// Where our Next.js app runs: localhost while testing, the Vercel URL once the agent is deployed
const API_URL = process.env.PITSTOP_API_URL ?? 'http://localhost:3000';
// Proves to /api/agent/tool that the request comes from THIS agent (that route trusts caller ID)
const AGENT_SECRET = process.env.AGENT_SECRET;
if (!AGENT_SECRET) throw new Error('AGENT_SECRET is not set (see .env.example)');

// Everything that needs the database goes through our own API (agent-only route).
// It validates the arguments again and returns business errors as values
// (slot_taken, phone_registered, invalid_input), which we hand back to Gemini unchanged.
async function callServer(name: AgentToolName, args: unknown, callerPhone?: string) {
  try {
    const response = await fetch(`${API_URL}/api/agent/tool`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${AGENT_SECRET}` },
      body: JSON.stringify({ name, args, callerPhone }),
      signal: AbortSignal.timeout(10_000), // never leave the caller in silence forever
    });
    return await response.json();
  } catch (error) {
    console.error('❌ agent request failed', name, error);
    return { ok: false, reason: 'server_error' }; // Gemini apologises instead of going quiet
  }
}

// The same two tools as the chat: same names, descriptions and schemas (tool-schemas.ts).
// LiveKit sends the schema to Gemini; when Gemini calls the tool, execute() runs here.
const bookingTools = [
  llm.tool({
    name: 'availableSlots',
    description: bookingToolSchemas.availableSlots.description,
    parameters: bookingToolSchemas.availableSlots.inputSchema,
    execute: (args) => callServer('availableSlots', args),
  }),
  llm.tool({
    name: 'requestAppointment',
    description: bookingToolSchemas.requestAppointment.description,
    parameters: bookingToolSchemas.requestAppointment.inputSchema,
    execute: (args) => callServer('requestAppointment', args),
  }),
];

// Phone only, registered callers only: book for the person who is calling.
// The model sends service/day/time; the NUMBER is added here from caller ID, never by the model.
const callerTool = (callerPhone: string) =>
  llm.tool({
    name: 'requestAppointmentForCaller',
    description: callerToolSchemas.requestAppointmentForCaller.description,
    parameters: callerToolSchemas.requestAppointmentForCaller.inputSchema,
    execute: (args) => callServer('requestAppointmentForCaller', args, callerPhone),
  });

// Hanging up: LiveKit's ready-made tool. It waits until the goodbye has been played,
// then closes the session and deletes the room, which disconnects the phone caller.
const endCallTool = beta.createEndCallTool({
  endInstructions: 'Only say goodbye if you have not said it yet.',
  // Second guard for the bug above: ending the call must never replace the booking itself
  extraDescription:
    'Never end the call while a booking the caller agreed to has not been sent with the booking tool and confirmed by its result.',
});

// Voice activity detection on Gemini's side, tuned for phone audio (8 kHz, background noise):
// HIGH start sensitivity so short answers like "yes" or "no, thanks" count as speech.
// The values are the enum strings of @google/genai; the plugin bundles its own copy of that package,
// so we type them through the plugin's options instead of importing the enum.
type RealtimeOptions = NonNullable<ConstructorParameters<typeof google.realtime.RealtimeModel>[0]>;
const PHONE_VAD = {
  automaticActivityDetection: {
    startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
    prefixPaddingMs: 100, // speech must last 100 ms before it counts: short, so "yes" is caught
  },
} as unknown as RealtimeOptions['realtimeInputConfig'];

type KnownCaller = { known: true; name: string; car: string | null } | { known: false };

// Who is calling? Asked once, before the greeting, so a known customer is greeted by name.
// Any problem (no caller ID, server down) → treat them as a new caller; the call still works.
async function lookupCaller(callerPhone: string | undefined): Promise<KnownCaller> {
  if (!callerPhone) return { known: false };
  const result = await callServer('lookupCaller', {}, callerPhone);
  return result?.known === true ? result : { known: false };
}

// Who is calling decides the extra instructions, the greeting and the tools
function callerSetup(callerPhone: string | undefined, caller: KnownCaller) {
  if (callerPhone && caller.known) {
    const firstName = caller.name.split(' ')[0];
    return {
      extraInstructions: [
        '# Caller',
        `A registered customer is calling: ${caller.name}${caller.car ? `, car: ${caller.car}` : ''}.`,
        'They call from their registered number, so you already know their name and phone number: never ask for them.',
        caller.car
          ? `In step 3 only ask once if the booking is for the ${caller.car}; if it is another car, ask which one and put it in the notes.`
          : 'In step 3 only ask for the car make and model, and put it in the notes.',
        'Book for them with requestAppointmentForCaller. In step 4 read back service, weekday, date, time and car only.',
        "Only if they want to book for a different person, collect that person's details and use requestAppointment.",
      ].join('\n'),
      greeting: `In German: greet ${firstName} by name, say that this number is registered under the name ${caller.name}, and ask what you can book for them.`,
      tools: [...bookingTools, callerTool(callerPhone), endCallTool],
    };
  }
  return {
    // A new number: caller ID still saves them from dictating it
    extraInstructions: callerPhone
      ? `# Caller\nA new caller. Caller ID: ${callerPhone} (use it in step 3 if they agree).`
      : '# Caller\nA new caller. The caller ID is unknown: ask for their phone number in step 3.',
    // German for Vienna + one English sentence, so non-German speakers know they can switch
    greeting:
      'In German: welcome the caller to Pitstop. Then say in one short English sentence that they can also speak English or their own language. Then ask, in German, how you can help.',
    tools: [...bookingTools, endCallTool],
  };
}

class BookingAgent extends voice.Agent {
  constructor(
    options: voice.AgentOptions<unknown>,
    private readonly greeting: string,
  ) {
    super(options);
  }

  // Runs once when the agent joins the call: on the phone the agent speaks first
  override async onEnter() {
    this.session.generateReply({ instructions: this.greeting });
  }
}

export default defineAgent({
  // LiveKit calls this once per call ("job"), in a fresh child process
  entry: async (ctx: JobContext) => {
    await ctx.connect(); // join the room the caller is in

    // On a phone call LiveKit tells us the caller's number (caller ID) from the phone network.
    // Owning the phone that calls is our identity check for registered customers.
    // It can be spoofed, so bookings stay PENDING and staff still confirm by phone.
    const participant = await ctx.waitForParticipant();
    const callerPhone = participant.attributes['sip.phoneNumber'];
    const setup = callerSetup(callerPhone, await lookupCaller(callerPhone));

    const session = new voice.AgentSession({
      // Gemini Live = the brain. The plugin reads GOOGLE_API_KEY from the environment.
      llm: new google.realtime.RealtimeModel({ model: VOICE_MODEL, voice: 'Puck', realtimeInputConfig: PHONE_VAD }),
      // After 8 s of silence on both sides the caller counts as "away" (default: 15 s)
      userAwayTimeout: 8,
    });

    // Silence on the line: ask again instead of waiting. In tests the phone VAD sometimes missed a
    // short "yes" or "no thanks", and both sides waited for each other.
    session.on(voice.AgentSessionEventTypes.UserStateChanged, (event) => {
      if (event.newState !== 'away') return;
      session.generateReply({
        instructions: 'The caller has been quiet. Briefly repeat your last question, or ask if they are still there.',
      });
    });

    await session.start({
      room: ctx.room,
      agent: new BookingAgent(
        { instructions: [bookingInstructions('phone'), setup.extraInstructions].join('\n'), tools: setup.tools },
        setup.greeting,
      ),
    });
  },
});

// Start the worker: register with LiveKit Cloud and wait for calls (dev / start from the command line)
cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: AGENT_NAME }));
