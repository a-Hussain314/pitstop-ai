import { tool } from 'ai';
import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { WORKSHOP_TZ, workshopTime } from '@/lib/time';
import { serviceEnum } from '@/db/schema';
import { getFreeSlots } from '@/server/booking/slots';
import { requestAppointment } from '@/server/booking/request-appointment';

// ONE definition per tool: what the model reads (description + input schema) and what we run.
// The chat (AI SDK, below) and the voice agent (Gemini Live, voice.ts) are built from these,
// so both channels always offer exactly the same tools with the same rules.

// Staff in Vienna read names in Latin letters: "أحمد حسين" must arrive as "Ahmed Hussein".
// Every character is either not a letter (digits, spaces, punctuation) or a Latin letter (incl. ä, é, ß).
// In the schema, not only in the instructions: if the model forgets, the tool rejects the input
// with this message and the model retries with a transliteration. (Arabic clients: relax this rule.)
const latinText = (field: z.ZodString) =>
  field.regex(/^[\P{L}\p{Script=Latin}]*$/u, 'Use Latin letters only: transliterate, e.g. "Ahmed Hussein"');

const availableSlotsInput = z.object({
  date: z.iso.date().describe('The day to check, as YYYY-MM-DD'),
});

const requestAppointmentInput = z.object({
  name: latinText(z.string().trim().min(2).max(100)).describe("The customer's full name, in Latin letters"),
  phone: z.string().trim().min(6).max(30).describe("The customer's phone number, as they said or wrote it"),
  car: latinText(z.string().trim().min(2).max(100)).describe('Make and model, e.g. VW Golf'),
  service: z.enum(serviceEnum.enumValues),
  date: z.iso.date().describe('YYYY-MM-DD'),
  time: z
    .string()
    .regex(/^\d{2}:00$/)
    .describe('Start time on the full hour, e.g. 09:00'),
  notes: latinText(z.string().trim().max(500))
    .optional()
    .describe("The problem in the customer's words, in Latin letters, if they described one"),
});

export const bookingToolDefinitions = {
  availableSlots: {
    description:
      'Get the free 1-hour appointment slots of the workshop on one day. Call it before suggesting any time.',
    inputSchema: availableSlotsInput,
    run: async ({ date }: z.infer<typeof availableSlotsInput>) => {
      const slots = await getFreeSlots(date);
      // Model-friendly output: plain strings in Vienna time + the weekday, so it never mixes up days
      return {
        date,
        weekday: formatInTimeZone(workshopTime(date, 12), WORKSHOP_TZ, 'EEEE'),
        freeTimes: slots.map((slot) => formatInTimeZone(slot, WORKSHOP_TZ, 'HH:mm')),
      };
    },
  },

  requestAppointment: {
    description:
      'Send an appointment request for the customer. It is created as PENDING and a colleague confirms it. ' +
      'Only call it after the customer chose a free time from availableSlots and gave name, phone number and car.',
    inputSchema: requestAppointmentInput,
    run: (request: z.infer<typeof requestAppointmentInput>) => requestAppointment(request),
  },
};

export type BookingToolName = keyof typeof bookingToolDefinitions;

// Chat: the AI SDK runs execute() on our server when the model asks for a tool
const { availableSlots, requestAppointment: request } = bookingToolDefinitions;
export const bookingTools = {
  availableSlots: tool({ ...availableSlots, execute: availableSlots.run }),
  requestAppointment: tool({ ...request, execute: request.run }),
};
