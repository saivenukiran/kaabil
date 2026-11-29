import { afterEach, describe, expect, it } from 'vitest';
import { Bus } from '../src/bus';
import { MAX_STREAMS_PER_GROUP } from '../src/limits';
import { familyWithGroup, makeApp, pairPhone, phone, type TestApp } from './helpers';

describe('reserving a place for a live stream', () => {
  it('gives out places up to the limit and no more', () => {
    const bus = new Bus();
    const places = [bus.reserveStream('g', 'device', 2), bus.reserveStream('g', 'device', 2)];
    expect(places.every(Boolean)).toBe(true);
    expect(bus.reserveStream('g', 'device', 2)).toBeUndefined();
    // Another group, and the other audience, have their own places.
    expect(bus.reserveStream('h', 'device', 2)).toBeDefined();
    expect(bus.reserveStream('g', 'family', 2)).toBeDefined();
  });

  it('takes a place back when it is released, and releasing twice frees only one', () => {
    const bus = new Bus();
    const a = bus.reserveStream('g', 'family', 2)!;
    bus.reserveStream('g', 'family', 2);
    expect(bus.reserveStream('g', 'family', 2)).toBeUndefined();
    a();
    a();
    expect(bus.reserveStream('g', 'family', 2)).toBeDefined();
    expect(bus.reserveStream('g', 'family', 2)).toBeUndefined();
  });
});

let t: TestApp;
afterEach(async () => t?.close());

async function until(check: () => Promise<boolean>, ms = 3000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

describe('live streams on the real routes', () => {
  it('refuses the stream over the limit for a phone, and lets a new one in when one closes', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'streams-phone@example.test');
    const call = phone(t, await pairPhone(t, f, groupId));
    const open: Response[] = [];
    for (let i = 0; i < MAX_STREAMS_PER_GROUP; i++) {
      const r = await call('GET', '/api/device/events');
      expect(r.status).toBe(200);
      open.push(r);
    }
    const over = await call('GET', '/api/device/events');
    expect(over.status).toBe(429);
    expect(((await over.json()) as { error: { code: string } }).error.code).toBe('too_many_streams');

    // Polling is a different path and is not blocked by open streams.
    expect((await call('GET', '/api/device/poll')).status).toBe(200);

    await open[0]!.body!.cancel();
    expect(await until(async () => (await call('GET', '/api/device/events')).status === 200)).toBe(true);
    await Promise.all(open.slice(1).map((r) => r.body!.cancel()));
  });

  it('does the same for the family screens, per group', async () => {
    t = await makeApp();
    const a = await familyWithGroup(t, 'streams-a@example.test');
    const b = await familyWithGroup(t, 'streams-b@example.test');
    const open: Response[] = [];
    for (let i = 0; i < MAX_STREAMS_PER_GROUP; i++) {
      const r = await a.f.call('GET', `/api/care/groups/${a.groupId}/events`);
      expect(r.status).toBe(200);
      open.push(r);
    }
    const over = await a.f.call('GET', `/api/care/groups/${a.groupId}/events`);
    expect(over.status).toBe(429);
    // Another family is not affected.
    const other = await b.f.call('GET', `/api/care/groups/${b.groupId}/events`);
    expect(other.status).toBe(200);
    await other.body!.cancel();
    await Promise.all(open.map((r) => r.body!.cancel()));
  });
});
