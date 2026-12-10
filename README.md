# Pitstop AI

AI booking assistant for a car workshop in Vienna.
A customer **calls** the workshop's number or **chats** on the website ("I need an oil change for my Golf on
Thursday"), the AI checks the free slots and sends a **pending** request; the staff dashboard shows it live
and a colleague approves it.

- **Phone:** +1 267 747 0170 — answered by a voice agent (LiveKit Agents + Gemini Live, `src/agent/`).
  Registered customers are recognised by caller ID and greeted by name.
- **Chat:** `/chat` — Vercel AI SDK + Gemini, same tools and booking rules as the phone agent.

Stack: Next.js (App Router) · TypeScript · tRPC · TanStack Query · Drizzle · Postgres (Neon) · Tailwind ·
Vercel AI SDK + Google Gemini · LiveKit Agents (Node) + Gemini Live.

> The full README (setup, architecture, demo video) is coming. Below: what is deliberately left out.

## Known limitations & next steps

### AI assistant
- **Phone verification (new and returning customers).** Today the AI only books for phone numbers we have
  never seen, and every request stays pending until a colleague calls that number to confirm — so a fake
  number costs at most one call. Next: verify the number in the chat itself: the assistant asks for the
  number, sends a one-time code by SMS (e.g. Twilio Verify), the customer types the code in the chat, and
  only then the request is sent ("Booked — a colleague will call you to confirm"). This also lets returning
  customers book on their existing record in the chat. Needs protection against SMS pumping fraud (rate limits per IP
  and per number, provider fraud guard). On phone calls, the caller ID already identifies the customer.
- **Rate limiting** on the public `/api/chat` endpoint (per IP), on top of the current request limits.
- **Chat persistence**: store conversations by id (the browser sends only the new message, the server loads
  the history), so the history can't be forged and staff can read what the customer said.
- **Fallback model** when Gemini answers 503 (high demand); prune old tool results from long conversations.
- **Phone agent:** hang up automatically after ~30 s of silence; save the call transcript with the booking so
  staff can read what was said; an Austrian number (SIP trunk import) instead of the free US number; caller
  consent for LiveKit session recordings (GDPR); compare a cascaded STT → LLM → TTS pipeline for Austrian
  German dialects.

### Booking & data
- Fixed 1-hour slots and a single bay (next: service durations, several bays, Postgres exclusion constraint).
- Opening hours are constants (next: `opening_hours` / closures tables).
- Phone numbers are normalized but not validated (next: libphonenumber-js).
- Serial ids (next: UUID v7).
- Last write wins on concurrent edits (next: optimistic locking with `updatedAt`).
- Past appointments are not closed automatically (next: `done` / `no_show`, nightly job).

### Dashboard
- One shared staff account (next: real accounts, roles, login rate limiting, audit log).
- Realtime signals can be missed during a reconnect gap (next: events table + resume by last event id).
- No pagination yet (`meta` is ready for it).
- The customer picker is not a full ARIA combobox yet (next: WAI-ARIA APG combobox pattern).
- Google Calendar sync for the workshop's own calendar (one-way, database = source of truth, outbox + retries).
