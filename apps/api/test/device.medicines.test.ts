import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { familyWithGroup, makeApp, pairPhone, phone, T0, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await makeApp();
});
afterAll(() => t.close());

const code = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;
type Alert = { id: string; kind: string; medicineId?: string };
type Med = { id: string; name: string; strength: string; times: string[] };

describe('the person adds a medicine on their own phone', () => {
  it('saves it like the family does, and the family sees the medicine and a notification', async () => {
    const { f, groupId } = await familyWithGroup(t, 'pm1@example.test');
    const token = await pairPhone(t, f, groupId);
    const post = phone(t, token);
    const r = await post('POST', '/api/device/medicines', { line: 'Aspirin 75, OD' });
    expect(r.status).toBe(201);
    const med = (await r.json()) as Med;
    expect(med.name).toBe('Aspirin');
    expect(med.strength).toBe('75');
    // the family's own view of the group lists it
    const group = (await (await f.call('GET', `/api/care/groups/${groupId}`)).json()) as { medicines: Med[] };
    expect(group.medicines.map((m) => m.name)).toContain('Aspirin');
    // the phone's plan has it too
    const plan = (await (await post('GET', '/api/device/plan')).json()) as { medicines: Med[] };
    expect(plan.medicines.map((m) => m.name)).toContain('Aspirin');
    // and the family is told
    const alerts = ((await (await f.call('GET', `/api/care/groups/${groupId}/alerts`)).json()) as { alerts: Alert[] }).alerts;
    const note = alerts.find((a) => a.kind === 'medicine_added');
    expect(note?.medicineId).toBe(med.id);
  });

  it('takes the fields as well as the line, and a second change to the same medicine is a new notification, not a duplicate', async () => {
    const { f, groupId } = await familyWithGroup(t, 'pm2@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    expect((await post('POST', '/api/device/medicines', { name: 'Amlodipine', strength: '5', times: ['21:00'] })).status).toBe(201);
    t.clock.t += 1000;
    const again = await post('POST', '/api/device/medicines', { name: 'amlodipine', strength: '10', times: ['21:00'] });
    expect(again.status).toBe(200);
    expect(((await again.json()) as Med).strength).toBe('10');
    const alerts = ((await (await f.call('GET', `/api/care/groups/${groupId}/alerts`)).json()) as { alerts: Alert[] }).alerts;
    expect(alerts.filter((a) => a.kind === 'medicine_added')).toHaveLength(2);
  });

  it('refuses what it cannot read with the same plain message, and refuses a phone that is not paired', async () => {
    const { f, groupId } = await familyWithGroup(t, 'pm3@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const bad = await post('POST', '/api/device/medicines', { line: 'hello there' });
    expect(bad.status).toBe(400);
    expect(await code(bad)).toBe('invalid_medicine');
    const none = await phone(t, 'not-a-real-token')('POST', '/api/device/medicines', { line: 'Aspirin 75, OD' });
    expect(none.status).toBe(401);
  });

  it('is limited per phone, and the family keeps what came before', async () => {
    const { f, groupId } = await familyWithGroup(t, 'pm4@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) statuses.push((await post('POST', '/api/device/medicines', { name: `Med${i}`, strength: '5', times: ['08:00'] })).status);
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(201));
    expect(statuses.slice(10)).toEqual([429, 429]);
    t.clock.t += 61_000;
    expect((await post('POST', '/api/device/medicines', { name: 'Med99', strength: '5', times: ['08:00'] })).status).toBe(201);
  });

  it('cannot be used to forge the notification: a phone may not raise a medicine_added alert itself', async () => {
    const { f, groupId } = await familyWithGroup(t, 'pm5@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const forged = await post('POST', '/api/device/alerts', { kind: 'medicine_added', atMs: T0 });
    expect(forged.status).toBe(400);
    expect(await code(forged)).toBe('invalid_body');
  });

  it('cannot remove a medicine: only the family can', async () => {
    const { f, groupId } = await familyWithGroup(t, 'pm6@example.test');
    const token = await pairPhone(t, f, groupId);
    const med = (await (await phone(t, token)('POST', '/api/device/medicines', { line: 'Aspirin 75, OD' })).json()) as Med;
    const del = await phone(t, token)('DELETE', `/api/care/groups/${groupId}/medicines/${med.id}`);
    expect([401, 403, 404]).toContain(del.status);
    const group = (await (await f.call('GET', `/api/care/groups/${groupId}`)).json()) as { medicines: Med[] };
    expect(group.medicines.map((m) => m.name)).toContain('Aspirin');
  });
});
