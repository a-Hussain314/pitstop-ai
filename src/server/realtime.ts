import { EventEmitter } from 'node:events';
import postgres from 'postgres';

// Realtime = small signals that say "appointments changed", so open dashboards can update.
//
//   write (book / approve / ...) → notifyAppointmentsChanged() → Postgres NOTIFY
//   Postgres → every server that called startListening() → appointmentEvents → open tabs (step 2)

// ---- 1) The signal ----

// Postgres "channel" name. Sender and listener must use exactly the same string.
export const APPOINTMENTS_CHANNEL = 'appointments_changed';

// The signal only says WHAT changed, never the data itself.
// The browser asks the server for fresh data, so it can never show something wrong.
export type AppointmentChange = {
  type: 'created' | 'updated' | 'approved' | 'cancelled';
  id: number;
  source: 'staff' | 'ai';
  by: string | null; // tab that made the change (null = not a dashboard tab, e.g. the AI later)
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
    // Hands every signal to all listeners on this server (one per open tab, step 2).
    // 0 = no limit (Node warns after 10 listeners by default).
    events: new EventEmitter().setMaxListeners(0),
  };
}
const realtime = globalThis.realtime;

export const appointmentEvents = realtime.events;

// ---- 3) Send: called after every write ----

// Sends: NOTIFY appointments_changed, '{"type":"approved","id":42,"source":"ai"}'
export async function notifyAppointmentsChanged(change: AppointmentChange) {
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
export function startListening() {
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
