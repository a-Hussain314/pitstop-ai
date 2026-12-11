import { EventEmitter, on } from 'node:events';
import postgres from 'postgres';

// Realtime = small signals that say "appointments changed", so open dashboards can update.
//
//   write (book / approve / ...) → notifyAppointmentsChanged() → Postgres NOTIFY
//   Postgres → every server that called startListeningForChanges() → realtime.events → appointmentChanges() → open tabs

// ---- 1) The signal ----

// Postgres "channel" name. Sender and listener must use exactly the same string.
export const APPOINTMENTS_CHANNEL = 'appointments_changed';

// The signal only says WHAT changed, never the data itself.
// The browser asks the server for fresh data, so it can never show something wrong.
export type AppointmentChange = {
  type: 'created' | 'updated' | 'approved' | 'cancelled';
  id: number;
  source: 'staff' | 'ai'; // who booked the appointment → the browser shows a toast for new AI bookings
  byTab: string | null; // the browser tab that made the change (null = not a dashboard tab, e.g. the AI)
};

// ---- 2) One connection + one EventEmitter, created only once ----

// A type that describes an object. On the right of each ":" is a TYPE, not a value:
type Realtime = {
  sql: postgres.Sql; // type from the postgres library = "an open connection"
  events: EventEmitter; // a class used as a type = "an EventEmitter instance"
  listening?: Promise<unknown>; // "?" = may be missing (set once we start listening)
};

// Tell TypeScript that globalThis can hold our object.
// Without this, `globalThis.realtime` is an error: TypeScript doesn't know that property.
declare global {
  // `var` (not let/const) is required here: only `var` adds a property to globalThis
  var realtime: Realtime | undefined;
}

// Why globalThis? In dev, Next.js re-runs this file on every save (hot reload).
// A normal variable would be created again → a new connection each time → every signal
// would arrive twice, three times, ... globalThis survives the re-run, so we create it once.
if (globalThis.realtime == null) {
  globalThis.realtime = {
    // A separate connection only for realtime. On Vercel it must be the DIRECT url:
    // LISTEN doesn't work through Neon's pooler. Locally there is just DATABASE_URL.
    sql: postgres(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!, { max: 1 }),
    // Hands every signal to all listeners on this server (one per open tab, see appointmentChanges).
    // 0 = no limit (Node warns after 10 listeners by default).
    events: new EventEmitter().setMaxListeners(0),
  };
}
const realtime = globalThis.realtime;

// ---- 3) Send: called after every write ----

// Called after every write, e.g.  notifyAppointmentsChanged('approved', appointment, ctx.tabId)
// Sends: NOTIFY appointments_changed, '{"type":"approved","id":42,"source":"ai","byTab":"lq3x-8f2k"}'
export async function notifyAppointmentsChanged(
  type: AppointmentChange['type'],
  appointment: { id: number; source: AppointmentChange['source'] },
  byTab: string | null,
) {
  const change: AppointmentChange = { type, id: appointment.id, source: appointment.source, byTab };
  try {
    await realtime.sql.notify(APPOINTMENTS_CHANNEL, JSON.stringify(change));
  } catch (err) {
    // The write is already saved. A failed signal must never turn it into an error for the user.
    console.error('❌ realtime notify failed', err);
  }
}

// ---- 4) Receive: once per server ----

// The first call opens the LISTEN; later calls get the same promise back.
// postgres.js keeps the LISTEN on its own connection and reconnects by itself if it drops.
export function startListeningForChanges() {
  if (realtime.listening == null) {
    realtime.listening = realtime.sql
      .listen(APPOINTMENTS_CHANNEL, (payload) => {
        // A malformed signal (e.g. a manual NOTIFY) must not break the connection → log and ignore
        try {
          // payload is a plain string → JSON.parse gives `any` → `as` tells TypeScript its shape
          const change = JSON.parse(payload) as AppointmentChange;
          realtime.events.emit('change', change);
        } catch (err) {
          console.error('❌ realtime: ignored a malformed signal', payload, err);
        }
      })
      .catch((err: unknown) => {
        // The first connect failed (e.g. the database was waking up).
        // Forget the failed promise, so the next tab tries again instead of failing forever.
        realtime.listening = undefined;
        throw err;
      });
  }
  return realtime.listening;
}

// ---- 5) One open tab: hand every change to tRPC, until the tab disconnects ----

/**
 * Every appointment change, one after another, for as long as the tab stays connected.
 * tRPC calls this when a tab opens the realtime line, and writes each `yield` on that line.
 *
 * How to read it: it's a loop that WAITS.
 *   - `on(...)` turns the EventEmitter into an endless list: each item = one 'change' event.
 *   - `for await` waits for the next item (no CPU is used while waiting).
 *   - `yield` hands the change to tRPC, which writes it on this tab's SSE line.
 *   - When the tab disconnects, tRPC fires `signal` → `on` ends the loop AND removes its listener.
 */
export async function* appointmentChanges(signal?: AbortSignal): AsyncGenerator<AppointmentChange> {
  await startListeningForChanges(); // make sure this server instance hears Postgres

  const changes = on(realtime.events, 'change', { signal }); // the endless list of events

  for await (const eventArgs of changes) {
    // emit('change', change) → eventArgs = [change] → the first item is our change
    const change = eventArgs[0] as AppointmentChange;
    yield change; // → tRPC → "data: {...}" on the line
  }
}
