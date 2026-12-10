import { z } from 'zod';
import { safeEqual } from '@/server/session';
import { findCustomerByPhone } from '@/server/booking/customers';
import { requestAppointmentForCaller } from '@/server/booking/request-appointment';
import { callerToolSchemas } from './tool-schemas';
import { runVoiceTool } from './voice';

// Server side of the PHONE agent (src/agent/phone-agent.mts), behind POST /api/agent/tool.
// Unlike /api/voice/tool (public: any browser can call it), this route is for OUR agent only:
// it trusts `callerPhone`, the number from caller ID, so nobody else may send one.

export const phoneToolNames = [
  'lookupCaller',
  'availableSlots',
  'requestAppointment',
  'requestAppointmentForCaller',
] as const;
export type PhoneToolName = (typeof phoneToolNames)[number];

// The agent proves who it is with a shared secret (AGENT_SECRET) in the Authorization header.
// Only Vercel and the agent know it. Constant-time compare, like the staff login.
export function isPhoneAgent(req: Request): boolean {
  const secret = process.env.AGENT_SECRET;
  if (!secret) return false; // not configured → nobody gets in
  return safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`);
}

export async function runPhoneTool(name: PhoneToolName, args: unknown, callerPhone?: string) {
  switch (name) {
    // Not a model tool: the agent asks once when the call starts, to greet a known caller by name
    case 'lookupCaller': {
      const customer = callerPhone ? await findCustomerByPhone(callerPhone) : null;
      return customer ? { known: true, name: customer.name, car: customer.car } : { known: false };
    }
    // Same tools and same validation as the browser call
    case 'availableSlots':
    case 'requestAppointment':
      return runVoiceTool(name, args);
    // Book for the caller: the number comes from caller ID (callerPhone), never from the model
    case 'requestAppointmentForCaller': {
      if (!callerPhone) return { ok: false, reason: 'unknown_caller' };
      const input = callerToolSchemas.requestAppointmentForCaller.inputSchema.safeParse(args);
      if (!input.success) {
        return { ok: false, reason: 'invalid_input', details: z.flattenError(input.error).fieldErrors };
      }
      return requestAppointmentForCaller(callerPhone, input.data);
    }
  }
}
