import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests for the rules that would hurt most if they broke (time zone, booking rule,
// phone numbers) + the phone agent's API door. No database needed: run with `npm test`.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } }, // same "@/…" imports as tsconfig
  test: { environment: 'node' },
});
