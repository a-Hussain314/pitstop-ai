import { z } from 'zod';
import { safeEqual } from '@/server/session';
import { findCustomerByPhone } from '@/server/booking/customers';
import { requestAppointmentForRegisteredCaller } from '@/server/booking/request-appointment';
import { callerToolSchemas } from './tool-schemas';
import { bookingToolDefinitions } from './tools';

// Server side of the PHONE agent (src/agent/phone-agent.mts), behind POST /api/agent/tool.
// The agent has no database access: every tool call comes here. This route trusts `callerPhone`
// (the number from caller ID), so only our agent may call it: see isPhoneAgent().

export const agentToolNames = [
  'lookupCaller',
  'availableSlots',
  'requestAppointmentForNewCustomer',
  'requestAppointmentForRegisteredCaller',
] as const;
export type AgentToolName = (typeof agentToolNames)[number];

// The agent proves who it is with a shared secret (AGENT_SECRET) in the Authorization header.
// Only Vercel and the agent know it. Constant-time compare, like the staff login.
export function isPhoneAgent(req: Request): boolean {
  const secret = process.env.AGENT_SECRET;
  if (!secret) return false; // not configured → nobody gets in
  return safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`);
}

export async function runAgentTool(name: AgentToolName, args: unknown, callerPhone?: string) {
  switch (name) {
    // Not a model tool: the agent asks once when the call starts, to greet a known caller by name
    case 'lookupCaller': {
      const customer = callerPhone ? await findCustomerByPhone(callerPhone) : null;
      return customer ? { known: true, name: customer.name, car: customer.car } : { known: false };
    }

    // The model's arguments are untrusted: validate them again with the same Zod schemas.
    // Problems go back to the MODEL as a normal result, so it can apologize or ask again.
    case 'availableSlots': {
      const input = bookingToolDefinitions.availableSlots.inputSchema.safeParse(args);
      return input.success ? bookingToolDefinitions.availableSlots.run(input.data) : invalidInput(input.error);
    }
    case 'requestAppointmentForNewCustomer': {
      const input = bookingToolDefinitions.requestAppointmentForNewCustomer.inputSchema.safeParse(args);
      return input.success
        ? bookingToolDefinitions.requestAppointmentForNewCustomer.run(input.data)
        : invalidInput(input.error);
    }

    // Book for the caller: the number comes from caller ID (callerPhone), never from the model
    case 'requestAppointmentForRegisteredCaller': {
      if (!callerPhone) return { ok: false, reason: 'unknown_caller' };
      const input = callerToolSchemas.requestAppointmentForRegisteredCaller.inputSchema.safeParse(args);
      return input.success ? requestAppointmentForRegisteredCaller(callerPhone, input.data) : invalidInput(input.error);
    }
  }
}

function invalidInput(error: z.ZodError) {
  return { ok: false, reason: 'invalid_input', details: z.flattenError(error).fieldErrors };
}
