import { tool } from 'ai';
import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { WORKSHOP_TZ, isWorkingDay, workshopTime } from '@/lib/time';
import { getAvailableSlots } from '@/server/booking/slots';
import { requestAppointmentForNewCustomer } from '@/server/booking/request-appointment';
import { availableSlotsInput, bookingToolSchemas, requestAppointmentForNewCustomerInput } from './tool-schemas';

// ONE definition per tool: what the model reads (description + input schema, from tool-schemas.ts)
// and what we run. The chat (AI SDK, below) and the phone agent (via /api/agent/tool, agent-tools.ts)
// both use these, so every channel offers exactly the same tools with the same rules.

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
      const slots = await getAvailableSlots(date);
      return {
        date,
        weekday,
        open: true,
        freeTimes: slots.map((slot) => formatInTimeZone(slot, WORKSHOP_TZ, 'HH:mm')),
      };
    },
  },

  requestAppointmentForNewCustomer: {
    ...bookingToolSchemas.requestAppointmentForNewCustomer,
    run: (request: z.infer<typeof requestAppointmentForNewCustomerInput>) => requestAppointmentForNewCustomer(request),
  },
};

export type { BookingToolName } from './tool-schemas';

// Chat: the AI SDK runs execute() on our server when the model asks for a tool
const { availableSlots, requestAppointmentForNewCustomer: request } = bookingToolDefinitions;
export const chatTools = {
  availableSlots: tool({ ...availableSlots, execute: availableSlots.run }),
  requestAppointmentForNewCustomer: tool({ ...request, execute: request.run }),
};
