// Limits of the public customer chat, shared by the browser (input maxLength)
// and the server (request validation in src/server/ai/chat-request.ts).
export const MAX_CHAT_MESSAGES = 30; // a whole booking conversation fits easily
export const MAX_CHAT_TEXT_LENGTH = 1000; // characters per message part

// What the customer sees in the chat while the assistant uses a tool (key = tool name on the server).
export const TOOL_LABELS: Record<string, string> = {
  availableSlots: 'Checking free times',
  requestAppointmentForNewCustomer: 'Sending your booking request',
};
