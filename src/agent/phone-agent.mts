// The PHONE agent: a Node process that runs on LiveKit Cloud (not on Vercel, not part of Next.js).
//
// One phone call, step by step:
//   1. LiveKit answers our number and puts the caller in a "room"
//   2. LiveKit runs entry() at the bottom of this file for that call
//   3. We ask our API who is calling, then connect the caller's audio to Gemini Live (the brain)
//   4. When Gemini wants a tool, the tool's execute() below forwards it to our API
//   5. Our API (/api/agent/tool on Vercel) checks the rules and writes to the database
//
// This process has no DATABASE_URL: everything that needs the database goes through our API.
// Run locally: npm run agent
import 'dotenv/config'; // load .env into process.env before anything else (locally; on LiveKit: secrets)
import { fileURLToPath } from 'node:url';
import { type JobContext, ServerOptions, beta, cli, defineAgent, llm, voice } from '@livekit/agents';
import * as google from '@livekit/agents-plugin-google';
import { bookingInstructions } from '@/server/ai/instructions';
import { DEFAULT_PHONE_MODEL } from '@/server/ai/model';
import type { AgentToolName } from '@/server/ai/agent-tools'; // type only: loads no database code
import { bookingToolSchemas, callerToolSchemas } from '@/server/ai/tool-schemas';

// ─── Settings ────────────────────────────────────────────────────────────────

// Must match the dispatch rule on LiveKit: calls are sent to the agent with this name
const AGENT_NAME = 'pitstop-booking';

// Our Next.js app: localhost while testing, the Vercel URL in production
const API_URL = process.env.PITSTOP_API_URL ?? 'http://localhost:3000';

// Proves to our API that a request comes from this agent. Without it every tool would fail
// in the middle of a call, so stop right away instead (fail fast).
const AGENT_SECRET = process.env.AGENT_SECRET;
if (!AGENT_SECRET) throw new Error('AGENT_SECRET is not set (see .env.example)');

// Which Gemini model answers the phone. PHONE_MODEL in .env overrides the default (to try another one).
const PHONE_MODEL = process.env.PHONE_MODEL ?? DEFAULT_PHONE_MODEL;

// gemini-3.8-live and newer keep talking while a tool runs, unless told to wait ('BLOCKING').
// We want them to wait: no talk about free times or a booking before the result is back.
// (Older models always wait and don't know this setting, so we leave it out for them.)
// The cast: the plugin doesn't export Google's enum type, so we name the value as a string.
type RealtimeOptions = NonNullable<ConstructorParameters<typeof google.realtime.RealtimeModel>[0]>;
const TOOL_BEHAVIOR = /3\.8|gemini-4-live/.test(PHONE_MODEL)
  ? ('BLOCKING' as unknown as RealtimeOptions['toolBehavior'])
  : undefined;

// ─── Talking to our API ──────────────────────────────────────────────────────

// Every tool goes through here. `args` come from the model (untrusted: the server checks them).
// `callerPhone` comes from OUR code (caller ID), never from the model.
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
    return { ok: false, reason: 'server_error' }; // a normal result: Gemini apologises instead of going quiet
  }
}

// ─── Who is calling ──────────────────────────────────────────────────────────

type Caller = { known: true; name: string; car: string | null } | { known: false };

// Asked once, before the greeting. Hidden number or any problem → a new caller; the call still works.
async function lookupCaller(callerPhone: string | undefined): Promise<Caller> {
  if (!callerPhone) return { known: false };
  const result = await callAgentApi('lookupCaller', {}, callerPhone);
  return result?.known === true ? result : { known: false };
}

// Extra instructions + greeting for THIS caller (added under the general phone instructions)
function callerSetup(callerPhone: string | undefined, caller: Caller) {
  if (caller.known) {
    const firstName = caller.name.split(' ')[0];
    const carQuestion = caller.car
      ? `In step 3 only ask once if the booking is for the ${caller.car}; if it is another car, ask which one and put it in the notes.`
      : 'In step 3 only ask for the car make and model, and put it in the notes.';
    return {
      instructions: [
        '# Caller',
        `A registered customer is calling: ${caller.name}${caller.car ? `, car: ${caller.car}` : ''}.`,
        'They call from their registered number, so you already know their name and phone number: never ask for them.',
        carQuestion,
        'Book for them with requestAppointmentForRegisteredCaller. In step 4 read back service, weekday, date, time and car only.',
        "Only if they want to book for a different person, collect that person's details and use requestAppointmentForNewCustomer.",
      ].join('\n'),
      greeting: `In German: greet ${firstName} by name, say that this number is registered under the name ${caller.name}, and ask what you can book for them.`,
    };
  }

  return {
    // Caller ID saves a new caller from dictating their number
    instructions: callerPhone
      ? `# Caller\nA new caller. Caller ID: ${callerPhone} (use it in step 3 if they agree).`
      : '# Caller\nA new caller. The caller ID is unknown: ask for their phone number in step 3.',
    // German for Vienna + one English sentence, so non-German speakers know they can switch
    greeting:
      'In German: welcome the caller to Pitstop. Then say in one short English sentence that they can also speak English or their own language. Then ask, in German, how you can help.',
  };
}

// ─── Tools of one call ───────────────────────────────────────────────────────

// A notebook per call, written by CODE from real tool results (not from what the model says).
// The hang-up guard below reads it.
type CallNotes = { offeredTimes: boolean; requestSent: boolean; warnedBeforeHangUp: boolean };

// Each tool = what Gemini reads (name, description, schema: shared with the chat in tool-schemas.ts)
// + execute(), which runs here when Gemini calls the tool and forwards it to our API.
// `registeredCallerPhone` is set only when the caller is a registered customer.
function createCallTools(registeredCallerPhone: string | undefined, notes: CallNotes) {
  const availableSlots = llm.tool({
    name: 'availableSlots',
    description: bookingToolSchemas.availableSlots.description,
    parameters: bookingToolSchemas.availableSlots.inputSchema,
    execute: async (args) => {
      const result = await callAgentApi('availableSlots', args);
      if (result?.freeTimes?.length) notes.offeredTimes = true;
      return result;
    },
  });

  const requestAppointmentForNewCustomer = llm.tool({
    name: 'requestAppointmentForNewCustomer',
    description: bookingToolSchemas.requestAppointmentForNewCustomer.description,
    parameters: bookingToolSchemas.requestAppointmentForNewCustomer.inputSchema,
    execute: async (args) => {
      const result = await callAgentApi('requestAppointmentForNewCustomer', args);
      if (result?.ok === true) notes.requestSent = true;
      return result;
    },
  });

  // Books on the caller's own record. The model sends only service/day/time;
  // the NUMBER is added here from caller ID, so the model can't book for anyone else.
  const requestAppointmentForRegisteredCaller = llm.tool({
    name: 'requestAppointmentForRegisteredCaller',
    description: callerToolSchemas.requestAppointmentForRegisteredCaller.description,
    parameters: callerToolSchemas.requestAppointmentForRegisteredCaller.inputSchema,
    execute: async (args) => {
      const result = await callAgentApi('requestAppointmentForRegisteredCaller', args, registeredCallerPhone);
      if (result?.ok === true) notes.requestSent = true;
      return result;
    },
  });

  // LiveKit's ready-made hang-up tool: waits until the goodbye has been spoken, then deletes the
  // room, which ends the phone call. The goodbye is said in the same turn, before the tool
  // (endInstructions: null = don't ask the model to say anything after it).
  const hangUp = beta.createEndCallTool({ endInstructions: null }).tools[0] as llm.FunctionTool;

  // Hang-up GUARD. Seen twice in tests: the model said "booked" and hung up without calling the
  // booking tool. So if times were offered but no request was sent, refuse ONCE and tell the model.
  // The second time it goes through (the caller may really not want to book).
  const endCall = llm.tool({
    name: 'end_call',
    description: hangUp.description,
    execute: async (args, options) => {
      if (notes.offeredTimes && !notes.requestSent && !notes.warnedBeforeHangUp) {
        notes.warnedBeforeHangUp = true;
        return (
          'NOT HUNG UP: no appointment request was sent in this call. If the caller agreed to a time, ' +
          'call the booking tool now and tell them the result. If they really do not want to book, ' +
          'say goodbye and call end_call again.'
        );
      }
      return hangUp.execute(args, options);
    },
  });

  // Registered callers get one more tool. New callers don't have it at all.
  return registeredCallerPhone
    ? [availableSlots, requestAppointmentForNewCustomer, requestAppointmentForRegisteredCaller, endCall]
    : [availableSlots, requestAppointmentForNewCustomer, endCall];
}

// ─── One phone call ──────────────────────────────────────────────────────────

export default defineAgent({
  // LiveKit runs this once per call, in a fresh process
  entry: async (ctx: JobContext) => {
    // 1. Join the caller's room and read their number (caller ID from the phone network).
    //    Caller ID can be spoofed, so bookings stay PENDING and staff confirm by phone.
    await ctx.connect();
    const participant = await ctx.waitForParticipant();
    const callerPhone = participant.attributes['sip.phoneNumber'];

    // 2. Who is calling → their instructions, greeting and tools
    const caller = await lookupCaller(callerPhone);
    const setup = callerSetup(callerPhone, caller);
    const notes: CallNotes = { offeredTimes: false, requestSent: false, warnedBeforeHangUp: false };
    const tools = createCallTools(caller.known ? callerPhone : undefined, notes);

    // 3. The session: Gemini Live hears and speaks (the plugin reads GOOGLE_API_KEY by itself)
    const session = new voice.AgentSession({
      llm: new google.realtime.RealtimeModel({ model: PHONE_MODEL, voice: 'Puck', toolBehavior: TOOL_BEHAVIOR }),
      userAwayTimeout: 10, // 10 s of silence on both sides → the caller counts as "away"
    });

    // 4. Silence on the line → ask again instead of both sides waiting. On the phone Gemini sometimes
    //    misses a short "yes" or "no thanks". (Making it more sensitive was worse: line noise interrupted it.)
    session.on(voice.AgentSessionEventTypes.UserStateChanged, (event) => {
      if (event.newState !== 'away') return;
      session.generateReply({
        instructions:
          'The caller has been quiet. If the conversation is finished, call the tool that ends the call now. Otherwise briefly repeat your last question.',
      });
    });

    // 5. Transcript in the logs (`lk agent logs`): what each side said and which tools ran.
    //    A first step towards saving the transcript with the booking request (README: next steps).
    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, ({ item }) => {
      if (item.type === 'message' && item.textContent) console.log(`💬 ${item.role}: ${item.textContent}`);
    });
    session.on(voice.AgentSessionEventTypes.FunctionToolsExecuted, ({ functionCalls, functionCallOutputs }) => {
      functionCalls.forEach((call, i) => {
        console.log(`🔧 ${call.name}(${call.args}) → ${functionCallOutputs[i]?.output ?? ''}`);
      });
    });

    // 6. Start: connect the caller's audio to Gemini with our instructions and tools
    await session.start({
      room: ctx.room,
      agent: new voice.Agent({
        instructions: [bookingInstructions('phone'), setup.instructions].join('\n'),
        tools,
      }),
    });

    // 7. On the phone the agent speaks first (otherwise Gemini waits for the caller to say something)
    session.generateReply({ instructions: setup.greeting });
  },
});

// Start the worker: register with LiveKit as AGENT_NAME and wait for calls.
// LiveKit needs this file's path to start a new process from it for every call
// (import.meta.url only exists in ES modules: that's why the file ends in .mts).
cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: AGENT_NAME }));
