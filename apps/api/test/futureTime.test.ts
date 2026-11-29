import { afterEach, describe, expect, it } from 'vitest';
import { MAX_CLOCK_AHEAD_MS } from '../src/limits';
import { addMetformin, familyWithGroup, HOUR, makeApp, pairPhone, phone, T0, type TestApp } from './helpers';

let t: TestApp;
afterEach(async () => t?.close());

const code = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;

async function setup() {
  t = await makeApp();
  t.clock.t = T0 + 8 * HOUR;
  const { f, groupId } = await familyWithGroup(t, `future-${Math.random().toString(36).slice(2)}@example.test`);
  const med = await addMetformin(f, groupId);
  const call = phone(t, await pairPhone(t, f, groupId));
  return { f, groupId, med, call };
}

describe('a time far in the future is a mistake, not a record', () => {
  it('refuses a dose dated years ahead, which would hide a real missed dose from the sweep', async () => {
    const { med, call } = await setup();
    const r = await call('POST', '/api/device/doses', { slotId: `${med.id}|2026-11-28|08:00`, medicineId: med.id, atMs: T0 + 8 * HOUR + 400 * 24 * HOUR, via: 'voice' });
    expect(r.status).toBe(400);
    expect(await code(r)).toBe('invalid_time');
  });

  it('refuses an alert dated years ahead', async () => {
    const { med, call } = await setup();
    const r = await call('POST', '/api/device/alerts', { kind: 'missed_dose', slotId: `${med.id}|2026-11-28|08:00`, medicineId: med.id, atMs: 9_000_000_000_000 });
    expect(r.status).toBe(400);
    expect(await code(r)).toBe('invalid_time');
  });

  it('accepts a phone clock a little ahead, a dose from the past, and the exact limit', async () => {
    const { med, call } = await setup();
    const now = T0 + 8 * HOUR;
    const dose = (slot: string, atMs: number) => call('POST', '/api/device/doses', { slotId: `${med.id}|${slot}`, medicineId: med.id, atMs, via: 'button' });
    expect((await dose('2026-11-28|08:00', now + 5 * 60_000)).status).toBe(201); // five minutes ahead
    expect((await dose('2026-11-27|21:00', now - 3 * 24 * HOUR)).status).toBe(201); // an offline phone catching up days later
    expect((await dose('2026-11-29|08:00', now + MAX_CLOCK_AHEAD_MS)).status).toBe(201); // exactly at the limit
    expect((await dose('2026-11-30|08:00', now + MAX_CLOCK_AHEAD_MS + 1)).status).toBe(400); // one millisecond over
  });

  it('does not use up the slot when it refuses: the right time can be sent afterwards', async () => {
    const { med, call } = await setup();
    const slot = `${med.id}|2026-11-28|08:00`;
    expect((await call('POST', '/api/device/doses', { slotId: slot, medicineId: med.id, atMs: T0 + 900 * 24 * HOUR, via: 'voice' })).status).toBe(400);
    expect((await call('POST', '/api/device/doses', { slotId: slot, medicineId: med.id, atMs: T0 + 8 * HOUR, via: 'voice' })).status).toBe(201);
  });
});
