// Drizzle adapter for the "postgres" driver.
import { drizzle } from 'drizzle-orm/postgres-js';

// The actual driver that opens a connection to PostgreSQL and sends SQL to it.
import postgres from 'postgres';

// Import everything we exported from schema.ts (tables, enums, relations)
// into one object called `schema`.
import * as schema from './schema';

// Open a connection using the URL from the .env file.
// The `!` tells TypeScript: "I'm sure this value exists, don't complain that it might be undefined."
const client = postgres(process.env.DATABASE_URL!, { prepare: false });

// Wrap the connection with Drizzle.
// Passing { schema } is what enables the relational queries:
//   db.query.customers.findMany({ with: { appointments: true } })
// We export `db` and use it everywhere in the app to talk to the database.
export const db = drizzle(client, { schema });