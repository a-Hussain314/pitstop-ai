import { z } from 'zod';
import { serviceEnum } from '@/db/schema';

// What the model READS about each tool: description + input schema. No database code here,
// so the LiveKit phone agent can import this file without getting database access (least privilege).
// What we RUN for each tool lives in tools.ts, on the Next.js server only.

// Staff in Vienna read names in Latin letters: "أحمد حسين" must arrive as "Ahmed Hussein".
// Every character is either not a letter (digits, spaces, punctuation) or a Latin letter (incl. ä, é, ß).
// In the schema, not only in the instructions: if the model forgets, the tool rejects the input
// with this message and the model retries with a transliteration. (Arabic clients: relax this rule.)
const latinText = (field: z.ZodString) =>
  field.regex(/^[\P{L}\p{Script=Latin}]*$/u, 'Use Latin letters only: transliterate, e.g. "Ahmed Hussein"');

export const availableSlotsInput = z.object({
  date: z.iso.date().describe('The day to check, as YYYY-MM-DD'),
});

// What is booked: the same fields for a new customer and for a known phone caller
const appointmentFields = {
  service: z.enum(serviceEnum.enumValues),
  date: z.iso.date().describe('YYYY-MM-DD'),
  time: z
    .string()
    .regex(/^\d{2}:00$/)
    .describe('Start time on the full hour, e.g. 09:00'),
  notes: latinText(z.string().trim().max(500))
    .optional()
    .describe("The problem in the customer's words, in Latin letters, if they described one"),
};

export const requestAppointmentForNewCustomerInput = z.object({
  name: latinText(z.string().trim().min(2).max(100)).describe("The customer's full name, in Latin letters"),
  phone: z.string().trim().min(6).max(30).describe("The customer's phone number, as they said or wrote it"),
  car: latinText(z.string().trim().min(2).max(100)).describe('Make and model, e.g. VW Golf'),
  ...appointmentFields,
});

// Phone only: no name and no phone number in the input, so the model can't book for anyone
// but the person who is calling (the server takes the number from caller ID).
export const requestAppointmentForRegisteredCallerInput = z.object(appointmentFields);

export const bookingToolSchemas = {
  availableSlots: {
    description:
      'Get the free 1-hour appointment slots of the workshop on one day. Call it before suggesting any time.',
    inputSchema: availableSlotsInput,
  },
  requestAppointmentForNewCustomer: {
    description:
      'Register a NEW customer (name, phone number, car) and send an appointment request for them. ' +
      'It is created as PENDING and a colleague confirms it. ' +
      'Only call it after the customer chose a free time from availableSlots and gave name, phone number and car.',
    inputSchema: requestAppointmentForNewCustomerInput,
  },
};

export type BookingToolName = keyof typeof bookingToolSchemas;

// Only offered on phone calls from a registered number (src/agent/phone-agent.mts)
export const callerToolSchemas = {
  requestAppointmentForRegisteredCaller: {
    description:
      'Send an appointment request for the registered customer who is calling (their number is known from caller ID). ' +
      'It is created as PENDING and a colleague confirms it. Only call it after the caller chose a free time from availableSlots.',
    inputSchema: requestAppointmentForRegisteredCallerInput,
  },
};
