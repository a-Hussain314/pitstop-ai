import { tool } from 'ai';
import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { WORKSHOP_TZ, workshopTime } from '@/lib/time';
import { serviceEnum } from '@/db/schema';
import { getFreeSlots } from '@/server/booking/slots';
import { requestAppointment } from '@/server/booking/request-appointment';

export const bookingTools = {
  availableSlots: tool({
    description:
      'Get the free 1-hour appointment slots of the workshop on one day. Call it before suggesting any time.',
    inputSchema: z.object({
      date: z.iso.date().describe('The day to check, as YYYY-MM-DD'),
    }),
    execute: async ({ date }) => {
      const slots = await getFreeSlots(date);
      return {
        date,
        weekday: formatInTimeZone(workshopTime(date, 12), WORKSHOP_TZ, 'EEEE'),
        freeTimes: slots.map((slot) => formatInTimeZone(slot, WORKSHOP_TZ, 'HH:mm')),
      };
    },
  }),

  requestAppointment: tool({
    description:
      'Send an appointment request for the customer. It is created as PENDING and a colleague confirms it. ' +
      'Only call it after the customer chose a free time from availableSlots and gave name, phone number and car.',
    inputSchema: z.object({
      name: z.string().trim().min(2).max(100).describe("The customer's full name"),
      phone: z.string().trim().min(6).max(30).describe("The customer's phone number, as they wrote it"),
      car: z.string().trim().min(2).max(100).describe('Make and model, e.g. VW Golf'),
      service: z.enum(serviceEnum.enumValues),
      date: z.iso.date().describe('YYYY-MM-DD'),
      time: z
        .string()
        .regex(/^\d{2}:00$/)
        .describe('Start time on the full hour, e.g. 09:00'),
      notes: z
        .string()
        .trim()
        .max(500)
        .optional()
        .describe("The problem in the customer's words, if they described one"),
    }),
    execute: (request) => requestAppointment(request),
  }),
};
