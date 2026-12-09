// Limits of the public customer chat, shared by the browser (input maxLength)
// and the server (request validation in src/server/ai/chat-request.ts).
export const MAX_CHAT_MESSAGES = 30; // a whole booking conversation fits easily
export const MAX_CHAT_TEXT_LENGTH = 1000; // characters per message part
