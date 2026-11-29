import pino from 'pino';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@kaabil/db';
import { startSweep, sweepMissedDoses } from '../src/sweep';
import { addMetformin, familyWithGroup, HOUR, makeApp, MIN, pairPhone, T0, type TestApp } from './helpers';

let t: TestApp | undefined;
afterEach(async () => {
  vi.useRealTimers();
  await t?.close();
  t = undefined;
});

describe('one group with bad data does not stop the others', () => {
  it('skips the broken group, logs it, and still raises the alert for the healthy one', async () => {
    const app = (t = await makeApp());
    app.clock.t = T0 + 6 * HOUR;
    // The broken group comes first: it has a medicine whose time is not a time (the API would refuse it, but a database row can be wrong).
    const bad = await familyWithGroup(app, 'bad@example.test');
    await pairPhone(app, bad.f, bad.groupId);
    await app.deps.db.insert(schema.medicines).values({ id: 'bad-med', groupId: bad.groupId, name: 'Broken', strength: '1', times: ['zz:zz'], createdAt: new Date(T0) });
    const good = await familyWithGroup(app, 'good@example.test');
    const med = await addMetformin(good.f, good.groupId);
    await pairPhone(app, good.f, good.groupId);

    const errors: Array<Record<string, unknown>> = [];
    const log = pino({ level: 'error' }, { write: (s: string) => errors.push(JSON.parse(s) as Record<string, unknown>) });
    app.clock.t = T0 + 8 * HOUR + 30 * MIN;
    const raised = await sweepMissedDoses({ ...app.deps, log });

    expect(raised).toBe(1);
    const alerts = ((await (await good.f.call('GET', `/api/care/groups/${good.groupId}/alerts`)).json()) as { alerts: { slotId: string }[] }).alerts;
    expect(alerts.map((a) => a.slotId)).toContain(`${med.id}|2026-11-28|08:00`);
    expect(errors.some((e) => e.msg === 'sweep skipped a group' && e.groupId === bad.groupId)).toBe(true);
  });
});

describe('the periodic check never overlaps itself', () => {
  const deps = () => ({ config: { sweepEveryMs: 1000 }, log: pino({ level: 'silent' }) }) as unknown as Parameters<typeof startSweep>[0];

  it('waits for a slow round to finish before starting the next', async () => {
    vi.useFakeTimers();
    let release: (n: number) => void = () => {};
    const run = vi.fn(() => new Promise<number>((r) => (release = r)));
    const stop = startSweep(deps(), run);
    await vi.advanceTimersByTimeAsync(3500); // three ticks while the first round is still running
    expect(run).toHaveBeenCalledTimes(1);
    release(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
  });

  it('keeps going after a round fails', async () => {
    vi.useFakeTimers();
    const run = vi.fn().mockRejectedValueOnce(new Error('database is down')).mockResolvedValue(0);
    const stop = startSweep(deps(), run);
    await vi.advanceTimersByTimeAsync(2500);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
  });

  it('stops when told to', async () => {
    vi.useFakeTimers();
    const run = vi.fn().mockResolvedValue(0);
    startSweep(deps(), run)();
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).not.toHaveBeenCalled();
  });
});
