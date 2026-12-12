import { beforeAll, describe, expect, it } from 'vitest';
import { POST } from './route';

const SECRET = 'test-agent-secret';

function callRoute(body: unknown, secret?: string) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (secret) headers.authorization = `Bearer ${secret}`;
  return POST(new Request('http://localhost/api/agent/tool', { method: 'POST', headers, body: JSON.stringify(body) }));
}

// The phone agent's only door. It trusts the caller ID, so it must only open for our agent.
describe('POST /api/agent/tool', () => {
  beforeAll(() => {
    process.env.AGENT_SECRET = SECRET;
  });

  it('rejects requests without the right agent secret', async () => {
    expect((await callRoute({ name: 'availableSlots', args: {} })).status).toBe(401);
    expect((await callRoute({ name: 'availableSlots', args: {} }, 'wrong-secret')).status).toBe(401);
  });

  it('rejects unknown tool names', async () => {
    expect((await callRoute({ name: 'dropAllTables' }, SECRET)).status).toBe(400);
  });

  it('returns invalid model input to the model as a normal result', async () => {
    const response = await callRoute(
      {
        name: 'requestAppointmentForNewCustomer',
        args: {
          name: 'أحمد حسين',
          phone: '0660 1234567',
          car: 'VW Golf',
          service: 'oil_change',
          date: '2026-12-15',
          time: '10:00',
        },
      },
      SECRET,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: false, reason: 'invalid_input' }); // Latin letters only
  });
});
