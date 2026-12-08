// A random id for this browser tab (a new one on every page load).
// Every normal request sends it in the "x-tab-id" header (see client.tsx), the server copies it
// into the realtime signal as `byTab`, and this tab then ignores signals about its own actions.
//
// Not crypto.randomUUID(): browsers only allow it on HTTPS or localhost, so it crashes on
// http://192.168.x.x (a phone on the same WiFi). This id only needs to be unique, not secret.
// (This file also runs once on the server while rendering, where there is no tab.)
export const TAB_ID =
  typeof window === 'undefined' ? 'server' : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
