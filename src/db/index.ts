// Drizzle adapter for the "postgres" driver.
import { drizzle } from 'drizzle-orm/postgres-js';

// The actual driver that opens a connection to PostgreSQL and sends SQL to it.
import postgres from 'postgres';

// Import everything we exported from schema.ts (tables, enums, relations)
// into one object called `schema`.
import * as schema from './schema';

// Open a connection using the URL from the .env file.
// The `!` tells TypeScript: "I'm sure this value exists, don't complain that it might be undefined."
// prepare: false → on Vercel we connect through Neon's pooler (PgBouncer in transaction mode),
// where one request may land on a different database connection than the last one.
// Not caching prepared statements avoids "prepared statement does not exist" surprises there.
const client = postgres(process.env.DATABASE_URL!, { prepare: false });

// Wrap the connection with Drizzle.
// Passing { schema } is what enables the relational queries:
//   db.query.customers.findMany({ with: { appointments: true } })
// We export `db` and use it everywhere in the app to talk to the database.
export const db = drizzle(client, { schema });

// Either `db` itself or a transaction (`tx` inside db.transaction(async (tx) => …)).
// Both can run queries, so shared write helpers accept either one:
// alone they use `db`, inside a transaction they use `tx` (all-or-nothing).
export type DbExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
