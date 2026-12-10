import { tool } from 'ai';
import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { WORKSHOP_TZ, isWorkingDay, workshopTime } from '@/lib/time';
import { getFreeSlots } from '@/server/booking/slots';
import { requestAppointment } from '@/server/booking/request-appointment';
import { availableSlotsInput, bookingToolSchemas, requestAppointmentInput } from './tool-schemas';

// ONE definition per tool: what the model reads (description + input schema, from tool-schemas.ts)
// and what we run. The chat (AI SDK, below) and the browser voice agent (Gemini Live, voice.ts) are
// built from these, so every channel offers exactly the same tools with the same rules.
// The phone agent (LiveKit) imports only tool-schemas.ts and runs the tools through /api/voice/tool.

export const bookingToolDefinitions = {
  availableSlots: {
    ...bookingToolSchemas.availableSlots,
    run: async ({ date }: z.infer<typeof availableSlotsInput>) => {
      // Model-friendly output: plain strings in Vienna time + the weekday, so it never mixes up days
      const weekday = formatInTimeZone(workshopTime(date, 12), WORKSHOP_TZ, 'EEEE');
      // A closed day says so explicitly: an empty list alone let the model "book" a Saturday
      if (!isWorkingDay(date)) {
        return { date, weekday, open: false, freeTimes: [], note: 'CLOSED: the workshop is closed on weekends.' };
      }
      const slots = await getFreeSlots(date);
      return {
        date,
        weekday,
        open: true,
        freeTimes: slots.map((slot) => formatInTimeZone(slot, WORKSHOP_TZ, 'HH:mm')),
      };
    },
  },

  requestAppointment: {
    ...bookingToolSchemas.requestAppointment,
    run: (request: z.infer<typeof requestAppointmentInput>) => requestAppointment(request),
  },
};

export type { BookingToolName } from './tool-schemas';

// Chat: the AI SDK runs execute() on our server when the model asks for a tool
const { availableSlots, requestAppointment: request } = bookingToolDefinitions;
export const bookingTools = {
  availableSlots: tool({ ...availableSlots, execute: availableSlots.run }),
  requestAppointment: tool({ ...request, execute: request.run }),
};
