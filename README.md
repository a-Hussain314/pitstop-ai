# Pitstop AI

**An AI receptionist for a car workshop.** Customers call the workshop's phone number or chat on the website,
the AI finds a free slot and sends a booking request, and the staff dashboard shows it live, while the call is
still going. A person always confirms: the AI only requests.

**Live demo:** [pitstop-ai-mauve.vercel.app](https://pitstop-ai-mauve.vercel.app)

<p>
  <a href="https://nextjs.org"><img src="https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&amp;logoColor=white" alt="Next.js" /></a>
  <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript" /></a>
  <a href="https://trpc.io"><img src="https://img.shields.io/badge/tRPC-2596BE?logo=trpc&amp;logoColor=white" alt="tRPC" /></a>
  <a href="https://tanstack.com/query"><img src="https://img.shields.io/badge/TanStack_Query-FF4154?logo=reactquery&amp;logoColor=white" alt="TanStack Query" /></a>
  <a href="https://tailwindcss.com"><img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&amp;logoColor=white" alt="Tailwind CSS" /></a>
  <a href="https://orm.drizzle.team"><img src="https://img.shields.io/badge/Drizzle-C5F74F?logo=drizzle&amp;logoColor=black" alt="Drizzle" /></a>
  <a href="https://www.postgresql.org"><img src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&amp;logoColor=white" alt="PostgreSQL" /></a>
  <a href="https://ai-sdk.dev"><img src="https://img.shields.io/badge/AI_SDK-000000?logo=vercel&amp;logoColor=white" alt="Vercel AI SDK" /></a>
  <a href="https://docs.livekit.io/agents/"><img src="https://img.shields.io/badge/LiveKit_Agents-1F1F1F?logo=livekit&amp;logoColor=white" alt="LiveKit Agents" /></a>
  <a href="https://ai.google.dev/gemini-api/docs/live"><img src="https://img.shields.io/badge/Gemini_Live-8E75B2?logo=googlegemini&amp;logoColor=white" alt="Gemini Live" /></a>
  <a href="https://vitest.dev"><img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&amp;logoColor=white" alt="Vitest" /></a>
</p>

[![The staff dashboard while a customer is still on the phone: a new booking request from the AI arrives live](docs/dashboard-toast.png)](https://pitstop-ai-mauve.vercel.app/dashboard)

## Try it in a minute

> [!TIP]
> Keep the dashboard open while you call: the request shows up before you hang up.

1. **Open the staff dashboard:** [/dashboard](https://pitstop-ai-mauve.vercel.app/dashboard)
   (user `pitstop`, password `pitstop2026`) and keep it open.
2. **Call +1 267 747 0170**, or **chat** at [/chat](https://pitstop-ai-mauve.vercel.app/chat).
   Ask for an oil change on a weekday. The agent starts in German and switches to English (or your language)
   as soon as you speak it.
3. **Watch the dashboard:** the request pops up as _pending_ with a "Review" toast. Approve it.

The number is a free US number from LiveKit, so calling from Europe is an international call. The dashboard
is a shared demo account, so the data is reset from time to time.

## A real call

Copied from the deployed agent's logs (`lk agent logs`), 12 Dec 2026. Only the phone number is masked. From
greeting to hang-up: about 85 seconds.

```text
Agent   Willkommen bei Pitstop. You are welcome to speak English or your own language. Wie kann ich Ihnen helfen?
Caller  I want to make an appointment. For oil change on next Tuesday.
Agent   One moment, I will check the available times.
          🔧 availableSlots({ date: "2026-12-15" })
             → Tuesday, open, free: 08:00 09:00 11:00 12:00 15:00 16:00
Agent   For Tuesday, December fifteenth, I have eight o'clock, eleven o'clock, or three o'clock available.
Caller  3:00 would be nice.
Agent   Perfect. May I please have your full name?
Caller  My name is Ahmed Hussein.
Agent   Thank you. What is the make and model of your car?
Caller  BMW X5
Agent   Thank you. Shall I use the number you are calling from?
Caller  Yes.
Agent   To confirm, an oil change on Tuesday, December fifteenth, at three o'clock for Ahmed Hussein in a
        BMW X5, using the number plus four three •••. Is that correct?
Caller  Yes.
Agent   One moment.
          🔧 requestAppointmentForNewCustomer({ service: "oil_change", date: "2026-12-15", time: "15:00",
                                                name: "Ahmed Hussein", car: "BMW X5", phone: "+43 •••" })
             → { ok: true, weekday: "Tuesday", status: "pending" }      ← the dashboard shows it now
Agent   Your request has been sent, and a colleague will call you to confirm the appointment.
        Is there anything else I can help you with?
Caller  Thank you.
Agent   Thank you for calling Pitstop, and have a nice day. Goodbye.
          🔧 end_call → hangs up after the goodbye has played
```

Worth noticing:

- German first with one English sentence, then it follows the caller's language.
- One question per turn, and at most three times offered at once.
- The caller ID is offered instead of dictating a number digit by digit.
- A full read-back before anything is written.
- The weekday comes from the server's result, not from the model's own date math.

## How it works

```mermaid
flowchart LR
  caller(["Caller's phone"]) -->|SIP| livekit["LiveKit Cloud"]
  livekit <--> agent["Phone agent<br/>Node worker on LiveKit"]
  agent <-->|"audio + tool calls"| gemini["Gemini Live"]
  visitor(["Website visitor"]) --> chat

  subgraph vercel["Next.js on Vercel"]
    chat["/api/chat<br/>AI SDK + Gemini"] --> booking["Booking layer<br/>one set of rules"]
    door["/api/agent/tool<br/>agent only"] --> booking
    trpc["tRPC + SSE"] --> booking
  end

  agent -->|"HTTPS + shared secret"| door
  booking --> db[("Postgres on Neon")]
  db -.->|NOTIFY| trpc
  trpc <--> staff(["Staff dashboard"])

  classDef livekitSide fill:#EEEDFE,stroke:#534AB7,color:#26215C
  classDef vercelSide fill:#E1F5EE,stroke:#0F6E56,color:#04342C
  classDef outside fill:#F1EFE8,stroke:#888780,color:#2C2C2A
  class livekit,agent livekitSide
  class chat,door,trpc,booking vercelSide
  class caller,visitor,gemini,db,staff outside
```

- **Gemini is the brain, our code is the authority.** The model only asks for tools; every tool runs on our
  server and goes through the same booking rules the staff dashboard uses.
- **The phone agent is a separate process** (`src/agent/phone-agent.mts`) hosted on LiveKit Cloud: a phone call
  is a long audio stream, which a serverless function can't hold open.
- **The agent has no database access.** It holds a Gemini key and a shared secret, nothing else. Everything
  that touches data goes through one API route on Vercel.

### One phone call, step by step

This one shows a registered customer: they are recognised by caller ID, so the agent skips name and number.

```mermaid
sequenceDiagram
  participant C as Caller
  participant L as LiveKit
  participant A as Phone agent
  participant G as Gemini Live
  participant V as Vercel API
  participant D as Dashboard

  C->>L: dials the number
  L->>A: new room + job for "pitstop-booking"
  A->>V: lookupCaller (caller ID)
  V-->>A: registered? name and car
  A->>G: instructions, tools, greeting
  Note over C,G: audio streams both ways through the agent
  G->>A: availableSlots(Thursday)
  A->>V: POST /api/agent/tool
  V-->>A: 09:00, 11:00, 14:00
  A-->>G: result
  G->>A: requestAppointmentForRegisteredCaller(oil change, 11:00)
  A->>V: same request + caller ID from the phone network
  V->>D: saved as PENDING → live via Postgres NOTIFY + SSE
  G->>A: goodbye + end_call
  A->>L: delete the room (hangs up)
  D->>V: staff click Approve → CONFIRMED
```

## Three decisions worth explaining

**1. The model decides, the code is in charge.**
Every AI booking is stored as _pending_, and the rules (no past times, no weekends, opening hours, full hours)
live in one function that the chat, the phone agent and the staff dashboard all share. Rules that would cause
real damage if broken are enforced in code, not only in the prompt: in a test call the model said "booked" and
hung up without ever calling the booking tool, so the hang-up tool now refuses once when times were offered but
no request was sent.

```ts
// src/agent/phone-agent.mts — wraps LiveKit's ready-made hang-up tool
const endCall = llm.tool({
  name: 'end_call',
  description: hangUp.description,
  execute: async (args, options) => {
    // `notes` is written by code from real tool results, not from what the model says
    if (notes.offeredTimes && !notes.requestSent && !notes.warnedBeforeHangUp) {
      notes.warnedBeforeHangUp = true;
      return (
        'NOT HUNG UP: no appointment request was sent in this call. If the caller agreed to a time, ' +
        'call the booking tool now and tell them the result. If they really do not want to book, ' +
        'say goodbye and call end_call again.'
      );
    }
    return hangUp.execute(args, options); // the real hang-up
  },
});
```

**2. The phone agent gets capabilities, not access.**
The agent can ask for four things (look up the caller, free slots, two kinds of booking request) through one
route protected by a shared secret and a constant-time compare. Registered customers are identified by caller
ID, and the tool that books for them has no name or phone field: the number is added by code, so the model
can't book for someone else. A leaked secret would allow looking up a customer's name by number and creating
pending requests, but never confirming, changing or deleting anything.

**3. Double bookings are stopped by the database.**
Two people can see the same free hour at the same moment. Instead of check-then-insert, a partial unique index
(`starts_at` where status is not cancelled) lets exactly one of them win; the other gets `slot_taken`, which the
AI turns into "sorry, that hour just went, how about 14:00?". Free slots on screen are a hint; the write is the
truth.

## What broke in real calls, and what fixed it

| Seen in testing                                                      | Fix                                                                                                             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| The model said "booked" and hung up without calling the booking tool | Hang-up guard in code: `end_call` is refused once if times were offered but no request was sent                 |
| A caller asked about Saturday and the model played along             | Closed in four layers: prompt, `availableSlots` says CLOSED, results name the weekday, the booking rule rejects |
| A short "yes" got lost on the phone line and both sides waited       | Re-prompt after 10 s of silence (a more sensitive voice detector was worse: line noise interrupted the agent)   |
| Goodbye without hanging up, or hanging up without a goodbye          | Goodbye and `end_call` in the same turn; LiveKit hangs up after the audio has played                            |
| One misheard phrase switched the language                            | Switch only when the caller clearly speaks or asks for another language                                         |
| The model "helpfully" picked a different hour                        | Only request the exact time the customer chose; otherwise offer options and wait                                |
| The preview voice model skipped tools now and then                   | `gemini-3.8-live` with blocking tool calls: no talking about a booking before the result is back                |

## Code tour in 60 seconds

| File                                                                                     | Why look at it                                                                                      |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [`src/agent/phone-agent.mts`](src/agent/phone-agent.mts)                                 | The whole phone call in numbered steps, the tools and the hang-up guard                             |
| [`src/app/api/agent/tool/route.ts`](src/app/api/agent/tool/route.ts)                     | The agent's only door: shared secret, envelope check, errors the model can read                     |
| [`src/server/ai/tool-schemas.ts`](src/server/ai/tool-schemas.ts)                         | What the model reads about each tool, shared by chat and phone, no database code                    |
| [`src/server/booking/request-appointment.ts`](src/server/booking/request-appointment.ts) | The AI's two booking paths: always pending, one transaction for a new customer, notify after commit |
| [`src/server/ai/instructions.ts`](src/server/ai/instructions.ts)                         | The prompt in sections; every rule is commented with the test that made it necessary                |
| [`src/db/schema.ts`](src/db/schema.ts)                                                   | The partial unique index that stops double bookings                                                 |

## Also in the project

<p>
  <img src="docs/dashboard-pending.png" width="49%" alt="Pending AI requests, newest first, with Approve and Decline" />
  <img src="docs/dashboard-details.png" width="49%" alt="Details of a request booked by the AI" />
</p>

- **Realtime dashboard** without moving rows under the cursor: tRPC subscriptions over SSE, Postgres
  LISTEN/NOTIFY between serverless instances, an "N updates" button, and a toast only for new AI requests.
- **Time zones done explicitly:** the server runs in UTC, slots and "today" are computed in Europe/Vienna,
  including summer time.
- **Website chat** with the Vercel AI SDK and the same tools as the phone agent (descriptions and schemas
  are shared, see `src/server/ai/tool-schemas.ts`).
- **Caller ID for returning customers:** greeted by name, no need to spell their phone number.
- **Staff login** with a signed cookie; the proxy only redirects pages, the real checks sit in tRPC next to
  the data.

## Stack

Next.js (App Router) · TypeScript · tRPC · TanStack Query · Tailwind · Drizzle + Postgres (Neon) · Zod ·
Vercel AI SDK + Gemini (chat) · LiveKit Agents for Node + Gemini Live (phone) · Vitest

## Project structure

```
src/
├── agent/phone-agent.mts     the phone agent (runs on LiveKit Cloud)
├── app/                      pages + API routes (runs on Vercel)
│   ├── page.tsx                landing page for customers
│   ├── chat/                   website chat
│   ├── (dashboard)/            staff dashboard
│   └── api/                    /api/chat, /api/agent/tool, /api/trpc
├── server/
│   ├── ai/                     prompt, tool schemas, tool code, model choice
│   ├── booking/                the shared booking rules and writes
│   ├── routers/                tRPC procedures for the dashboard
│   └── realtime.ts             Postgres NOTIFY → SSE
├── db/                       Drizzle schema, connection, seed
└── lib/                      Vienna time, phone numbers, shared helpers
```

## Tests

`npm test` runs unit tests for the rules that would hurt most if they broke (Vienna time incl. summer time,
the booking rule, phone number normalisation) and route-level tests for the phone agent's API door (wrong
secret, unknown tool, invalid model input). No database needed.

Next: integration tests against a test database, one Playwright end-to-end test for the main flow, and evals
for the agent: scripted conversations that check which tools the model calls.

<details>
<summary><strong>Run it locally</strong></summary>

```bash
npm install
cp .env.example .env          # fill in DATABASE_URL, admin login, Gemini key
npm run db:migrate
npm run db:seed               # 300 customers, 75 appointments around today
npm run dev                   # http://localhost:3000
```

The phone agent needs a LiveKit Cloud project (and a phone number with a dispatch rule to the agent name
`pitstop-booking`, or the LiveKit Agent Console for testing in the browser):

```bash
npm run agent                 # registers with LiveKit and waits for calls
```

Deploying the agent: `lk agent deploy` (builds the `Dockerfile` on LiveKit Cloud). Secrets for the agent:
`GOOGLE_API_KEY`, `AGENT_SECRET`, `PITSTOP_API_URL`.

</details>

<details>
<summary><strong>Known limitations and next steps</strong></summary>

**AI assistant**

- Phone verification in the chat: today the chat only books for numbers we have never seen, and staff confirm
  every request by phone. Next: a one-time SMS code (with protection against SMS pumping), so returning
  customers can book in the chat too.
- Rate limiting on the public chat endpoint, on top of the current request limits.
- Store chat conversations on the server, so the history can't be forged and staff can read it.
- Fallback model when Gemini is busy.
- Phone: save the call transcript with the request (today it is only in the logs); an Austrian number instead of the free US one; caller
  consent for session recordings (GDPR); compare a cascaded speech-to-text → LLM → text-to-speech pipeline for
  Austrian dialects; evals on recorded calls.
- More channels and systems: email, and a sync with the workshop's DMS/CRM.

**Booking and data**

- Fixed 1-hour slots and a single bay (next: service durations, several bays, a Postgres exclusion constraint).
- Opening hours are constants (next: opening hours and closures in the database, per workshop).
- Phone numbers are normalised but not validated (next: libphonenumber-js).
- One workshop only (next: multi-tenancy).
- Last write wins on concurrent edits (next: optimistic locking).

**Dashboard**

- One shared staff account (next: real accounts, roles, login rate limiting, audit log).
- A realtime signal can be missed during a reconnect gap (next: events table + resume from the last event).
- No pagination yet.

</details>
