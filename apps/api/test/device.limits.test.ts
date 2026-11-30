import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addMetformin, familyWithGroup, HOUR, makeApp, pairPhone, phone, T0, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await makeApp();
});
afterAll(() => t.close());

const code = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;

describe('limits on what a phone may write', () => {
  it('stops a flood of alerts from one phone (an emergency alert is not unique per slot), and the family keeps what came before', async () => {
    const { f, groupId } = await familyWithGroup(t, 'limits1@example.test');
    const token = await pairPhone(t, f, groupId);
    const post = phone(t, token);
    const statuses: number[] = [];
    for (let i = 0; i < 14; i++) statuses.push((await post('POST', '/api/device/alerts', { kind: 'emergency', atMs: T0 + i })).status);
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(201));
    expect(statuses.slice(10)).toEqual([429, 429, 429, 429]);
    const over = await post('POST', '/api/device/alerts', { kind: 'emergency', atMs: T0 + 99 });
    expect(await code(over)).toBe('rate_limited');
    // the ten that got through are there
    const list = (await (await f.call('GET', `/api/care/groups/${groupId}/alerts`)).json()) as { alerts: unknown[] };
    expect(list.alerts).toHaveLength(10);
    // a minute later the phone can report again
    t.clock.t += 61_000;
    expect((await post('POST', '/api/device/alerts', { kind: 'emergency', atMs: T0 + 100 })).status).toBe(201);
  });

  it('limits dose logging per phone, and another phone is not affected', async () => {
    const a = await familyWithGroup(t, 'limits2@example.test');
    const med = await addMetformin(a.f, a.groupId);
    const tokenA = await pairPhone(t, a.f, a.groupId);
    const b = await familyWithGroup(t, 'limits3@example.test');
    const medB = await addMetformin(b.f, b.groupId);
    const tokenB = await pairPhone(t, b.f, b.groupId);
    let last = 0;
    for (let i = 0; i < 31; i++) {
      last = (await phone(t, tokenA)('POST', '/api/device/doses', { slotId: `${med.id}|2026-11-28|08:${String(i).padStart(2, '0')}`, medicineId: med.id, atMs: T0 + 8 * HOUR + i, via: 'button' })).status;
    }
    expect(last).toBe(429);
    const other = await phone(t, tokenB)('POST', '/api/device/doses', { slotId: `${medB.id}|2026-11-28|08:00`, medicineId: medB.id, atMs: T0 + 8 * HOUR, via: 'button' });
    expect(other.status).toBe(201);
  });
});
