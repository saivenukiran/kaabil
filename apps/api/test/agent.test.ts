import { afterEach, describe, expect, it } from 'vitest';
import { schema } from '@kaabil/db';
import { CALL_REF_TTL_MS, makeCallRef, readCallRef } from '../src/routes/agent';
import { addMetformin, familyWithGroup, makeApp, MIN, type TestApp } from './helpers';

const TOKEN = 'test-agent-tool-token-0123456789abcdef';
const AGENT = { toolToken: TOKEN, apiKey: 'k', orgId: 'org', workspaceId: 'ws', appId: 'app', appVersion: 3, connectionId: 'conn', agentNumber: '+910000000001' };
let t: TestApp;
afterEach(() => t?.close());

/** Start the app with the agent on, a fake Sarvam, and one family with Metformin. Returns the call reference Sarvam was given. */
async function setup() {
  t = await makeApp({ agent: AGENT });
  const sent: { url: string; body: { app_config: { agent_variables: Record<string, string> }; user_config: { user_phone_number: string } } }[] = [];
  t.deps.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ attempt_id: 'att-1' }), { status: 200 });
  }) as typeof fetch;
  const { f, groupId } = await familyWithGroup(t, 'agent@example.test');
  const med = await addMetformin(f, groupId);
  const r = await f.call('POST', `/api/care/groups/${groupId}/agent-call`, { medicineId: med.id, time: med.times[0], phoneNumber: '+910000000002' });
  expect(r.status).toBe(200);
  const vars = sent[0]!.body.app_config.agent_variables;
  const tool = (path: string, body: unknown = {}, ref = vars.callRef!) =>
    t.app.request(path, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'x-kaabil-call': ref, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { f, groupId, med, sent, vars, tool };
}

describe('the Sarvam voice agent', () => {
  it('places the call with what the agent says, and keeps the number out of the database', async () => {
    const { sent, vars } = await setup();
    expect(sent[0]!.url).toBe('https://apps.sarvam.ai/api/outbounds/v1/orgs/org/workspaces/ws/outbounds');
    expect(sent[0]!.body.user_config.user_phone_number).toBe('+910000000002');
    expect(vars).toMatchObject({ addressWord: 'అమ్మ', medicineName: 'Metformin', strength: '500', doseTime: '08:00' });
    const dump = JSON.stringify(await t.deps.db.select().from(schema.messages)) + JSON.stringify(await t.deps.db.select().from(schema.careGroups));
    expect(dump).not.toContain('910000000002');
  });

  it('records the dose of the call once, and the family sees it', async () => {
    const { f, groupId, tool } = await setup();
    expect(await (await tool('/api/agent/doses')).json()).toEqual({ status: 'recorded' });
    expect(await (await tool('/api/agent/doses')).json()).toEqual({ status: 'already_recorded' });
    const doses = (await (await f.call('GET', `/api/care/groups/${groupId}/doses`)).json()) as { doses: { via: string; slotId: string }[] };
    expect(doses.doses).toHaveLength(1);
    expect(doses.doses[0]).toMatchObject({ via: 'voice', slotId: expect.stringMatching(/\|08:00$/) });
  });

  it('tells the family: an emergency alert, and an unwell note in the conversation', async () => {
    const { f, groupId, tool } = await setup();
    expect((await tool('/api/agent/alerts', { reason: 'emergency', note: 'Says she fell' })).status).toBe(201);
    expect((await tool('/api/agent/alerts', { reason: 'unwell', note: 'Knee hurts' })).status).toBe(201);
    expect((await tool('/api/agent/messages', { text: 'Bring my spectacles' })).status).toBe(201);
    const alerts = (await (await f.call('GET', `/api/care/groups/${groupId}/alerts`)).json()) as { alerts: { kind: string }[] };
    expect(alerts.alerts.map((a) => a.kind)).toEqual(['emergency']);
    const msgs = (await (await f.call('GET', `/api/care/groups/${groupId}/messages`)).json()) as { messages: { by: string; text: string }[] };
    expect(msgs.messages.map((m) => `${m.by}: ${m.text}`)).toEqual(['Kaabil (phone call): Emergency: Says she fell', 'Kaabil (phone call): Not feeling well: Knee hurts', 'Amma, by phone call: Bring my spectacles']);
  });

  it("tells the agent about today, and hands over the family's unread messages once", async () => {
    const { f, groupId, med, tool, vars } = await setup();
    const today = async () => (await t.app.request('/api/agent/today', { headers: { authorization: `Bearer ${TOKEN}`, 'x-kaabil-call': vars.callRef! } })).json();
    expect(await today()).toMatchObject({ thisDoseTaken: false, medicines: [{ name: 'Metformin', times: med.times, takenAt: [] }] });
    await tool('/api/agent/doses');
    expect(await today()).toMatchObject({ thisDoseTaken: true, medicines: [{ takenAt: [med.times[0]] }] });
    await f.call('POST', `/api/care/groups/${groupId}/messages`, { text: 'Coming on Sunday' });
    expect(await (await tool('/api/agent/family-messages')).json()).toEqual({ messages: [{ by: 'Ravi', text: 'Coming on Sunday' }] });
    expect(await (await tool('/api/agent/family-messages')).json()).toEqual({ messages: [] });
  });

  it('snoozes once per call, and only for a call Kaabil placed', async () => {
    const { tool } = await setup();
    expect(await (await tool('/api/agent/snooze')).json()).toEqual({ status: 'snoozed', nextInMinutes: 10 });
    expect((await (await tool('/api/agent/snooze')).json()) as { status: string }).toMatchObject({ status: 'not_snoozed' });
  });

  it('refuses a wrong token, an altered reference and an old one', async () => {
    const { tool, vars, groupId } = await setup();
    const noToken = await t.app.request('/api/agent/doses', { method: 'POST', headers: { 'x-kaabil-call': vars.callRef! } });
    expect(noToken.status).toBe(401);
    const ref = readCallRef(TOKEN, vars.callRef, t.clock.t)!;
    const forged = makeCallRef('another-secret-that-is-long-enough-000', { ...ref, g: groupId });
    expect((await tool('/api/agent/doses', {}, forged)).status).toBe(403);
    t.clock.t += CALL_REF_TTL_MS + MIN;
    expect((await tool('/api/agent/doses')).status).toBe(403);
  });

  it('says it is not set up when the calling settings are missing', async () => {
    t = await makeApp({ agent: { toolToken: TOKEN, appId: 'app', appVersion: 3 } });
    const { f, groupId } = await familyWithGroup(t, 'agent2@example.test');
    const med = await addMetformin(f, groupId);
    const r = await f.call('POST', `/api/care/groups/${groupId}/agent-call`, { medicineId: med.id, time: med.times[0], phoneNumber: '+910000000002' });
    expect(r.status).toBe(503);
  });
});
