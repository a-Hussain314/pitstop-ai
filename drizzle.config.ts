// Load variables from .env into process.env.
// drizzle-kit runs outside Next.js, so it doesn't read .env by itself.
import 'dotenv/config';

import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  // Where our table definitions live.
  schema: './src/db/schema.ts',

  // Where drizzle-kit should save the generated migration (.sql) files.
  out: './drizzle',

  // Which database we use.
  dialect: 'postgresql',

  // How to connect when running migrations.
  dbCredentials: { url: process.env.DATABASE_URL! },
});