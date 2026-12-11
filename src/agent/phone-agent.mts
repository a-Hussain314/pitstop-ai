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
import { DEFAULT_PHONE_MODEL } from '@/server/ai/model';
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
async function callAgentApi(name: AgentToolName, args: unknown, callerPhone?: string) {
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

// The phone model can be switched without a code change (PHONE_MODEL in .env), e.g. to compare
// gemini-3.8-live (the default, see model.ts) with gemini-3.1-flash-live-preview.
const PHONE_MODEL = process.env.PHONE_MODEL ?? DEFAULT_PHONE_MODEL;
type RealtimeOptions = NonNullable<ConstructorParameters<typeof google.realtime.RealtimeModel>[0]>;
// Newer Live models call tools NON_BLOCKING by default (they keep talking while a tool runs).
// We keep BLOCKING: the model must not talk about free times or a booking before it has the result.
// ('BLOCKING' is the enum string of @google/genai; the plugin bundles its own copy of that package.)
// Only set for those newer models: 3.1 knows synchronous tools only and needs no setting.
const isNewerLiveModel = /3\.8|gemini-4-live/.test(PHONE_MODEL);
const TOOL_BEHAVIOR = isNewerLiveModel ? ('BLOCKING' as unknown as RealtimeOptions['toolBehavior']) : undefined;

// What happened in THIS call, so code (not the model's memory) can check the booking was sent
type CallState = { offeredTimes: boolean; requestSent: boolean; warnedBeforeHangUp: boolean };

// All tools of one call. Created per call because they share that call's state and caller ID.
function createCallTools(callerPhone: string | undefined, state: CallState) {
  // Same names, descriptions and schemas as the chat (tool-schemas.ts).
  // LiveKit sends the schema to Gemini; when Gemini calls the tool, execute() runs here.
  const availableSlots = llm.tool({
    name: 'availableSlots',
    description: bookingToolSchemas.availableSlots.description,
    parameters: bookingToolSchemas.availableSlots.inputSchema,
    execute: async (args) => {
      const result = await callAgentApi('availableSlots', args);
      if (result?.freeTimes?.length) state.offeredTimes = true;
      return result;
    },
  });

  // Remember a successful request: the hang-up guard below checks it
  const sendRequest = async (name: AgentToolName, args: unknown, phone?: string) => {
    const result = await callAgentApi(name, args, phone);
    if (result?.ok === true) state.requestSent = true;
    return result;
  };

  const requestAppointmentForNewCustomer = llm.tool({
    name: 'requestAppointmentForNewCustomer',
    description: bookingToolSchemas.requestAppointmentForNewCustomer.description,
    parameters: bookingToolSchemas.requestAppointmentForNewCustomer.inputSchema,
    execute: (args) => sendRequest('requestAppointmentForNewCustomer', args),
  });

  // Phone only, registered callers only: book for the person who is calling.
  // The model sends service/day/time; the NUMBER is added here from caller ID, never by the model.
  const requestAppointmentForRegisteredCaller = callerPhone
    ? llm.tool({
        name: 'requestAppointmentForRegisteredCaller',
        description: callerToolSchemas.requestAppointmentForRegisteredCaller.description,
        parameters: callerToolSchemas.requestAppointmentForRegisteredCaller.inputSchema,
        execute: (args) => sendRequest('requestAppointmentForRegisteredCaller', args, callerPhone),
      })
    : undefined;

  // Hanging up: LiveKit's ready-made tool waits until the goodbye (spoken in the same turn) has
  // played, then closes the session and deletes the room, which disconnects the phone caller.
  // (Asking for the goodbye AFTER the tool failed with Gemini 3.1: empty reply, silent hang-up.)
  const builtInEndCall = beta.createEndCallTool({ endInstructions: null }).tools[0] as llm.FunctionTool;

  // Hang-up GUARD in code. Seen twice in tests: the caller confirmed, the model said "booked"
  // and hung up without ever calling the booking tool. Instructions alone did not prevent it.
  // So: times were offered but nothing was sent → refuse to hang up once and tell the model why.
  // A second end_call goes through (the caller may really not want to book).
  const endCall = llm.tool({
    name: 'end_call',
    description: builtInEndCall.description,
    execute: async (args, options) => {
      if (state.offeredTimes && !state.requestSent && !state.warnedBeforeHangUp) {
        state.warnedBeforeHangUp = true;
        return (
          'NOT HUNG UP: no appointment request was sent in this call. If the caller agreed to a time, ' +
          'call the booking tool now and tell them the result. If they really do not want to book, ' +
          'say goodbye and call end_call again.'
        );
      }
      return builtInEndCall.execute(args, options);
    },
  });

  const tools = [availableSlots, requestAppointmentForNewCustomer, endCall];
  return requestAppointmentForRegisteredCaller ? [...tools, requestAppointmentForRegisteredCaller] : tools;
}

type KnownCaller = { known: true; name: string; car: string | null } | { known: false };

// Who is calling? Asked once, before the greeting, so a known customer is greeted by name.
// Any problem (no caller ID, server down) → treat them as a new caller; the call still works.
async function lookupCaller(callerPhone: string | undefined): Promise<KnownCaller> {
  if (!callerPhone) return { known: false };
  const result = await callAgentApi('lookupCaller', {}, callerPhone);
  return result?.known === true ? result : { known: false };
}

// Who is calling decides the extra instructions and the greeting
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
        'Book for them with requestAppointmentForRegisteredCaller. In step 4 read back service, weekday, date, time and car only.',
        "Only if they want to book for a different person, collect that person's details and use requestAppointmentForNewCustomer.",
      ].join('\n'),
      greeting: `In German: greet ${firstName} by name, say that this number is registered under the name ${caller.name}, and ask what you can book for them.`,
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
    const caller = await lookupCaller(callerPhone);
    const setup = callerSetup(callerPhone, caller);
    const state: CallState = { offeredTimes: false, requestSent: false, warnedBeforeHangUp: false };
    // Only a registered caller gets requestAppointmentForRegisteredCaller (it books on THEIR record)
    const tools = createCallTools(caller.known ? callerPhone : undefined, state);

    const session = new voice.AgentSession({
      // Gemini Live = the brain. The plugin reads GOOGLE_API_KEY from the environment.
      llm: new google.realtime.RealtimeModel({ model: PHONE_MODEL, voice: 'Puck', toolBehavior: TOOL_BEHAVIOR }),
      // After 10 s of silence on both sides the caller counts as "away" (default: 15 s)
      userAwayTimeout: 10,
    });

    // Silence on the line: ask again instead of waiting. In tests Gemini's voice detection sometimes
    // missed a short "yes" or "no thanks" on the phone, and both sides waited for each other.
    // (Raising its sensitivity was worse: line noise interrupted the agent and cancelled tool calls.)
    session.on(voice.AgentSessionEventTypes.UserStateChanged, (event) => {
      if (event.newState !== 'away') return;
      session.generateReply({
        instructions:
          'The caller has been quiet. If the conversation is finished, call the tool that ends the call now. Otherwise briefly repeat your last question.',
      });
    });

    await session.start({
      room: ctx.room,
      agent: new BookingAgent(
        { instructions: [bookingInstructions('phone'), setup.extraInstructions].join('\n'), tools },
        setup.greeting,
      ),
    });
  },
});

// Start the worker: register with LiveKit Cloud and wait for calls (dev / start from the command line)
cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: AGENT_NAME }));
