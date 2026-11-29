import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, databaseAnswers } from '../src/app';
import type { Deps } from '../src/types';
import { makeApp, type TestApp } from './helpers';

let t: TestApp;
afterEach(async () => {
  vi.useRealTimers();
  await t?.close();
});

/** The real app with the database replaced by one that behaves as the test says. */
function withDatabase(base: Deps, execute: () => Promise<unknown>) {
  const db = new Proxy(base.db, { get: (target, key) => (key === 'execute' ? execute : Reflect.get(target, key)) });
  return createApp({ ...base, db: db as Deps['db'] });
}

describe('the health check asks the database', () => {
  it('answers 200 when the database answers', async () => {
    t = await makeApp();
    const r = await t.app.request('/api/health');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, version: '0.1.0' });
  });

  it('answers 503 with the error body when the database fails', async () => {
    t = await makeApp();
    const app = withDatabase(t.deps, () => Promise.reject(new Error('connection refused')));
    const r = await app.request('/api/health');
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: { code: 'db_unavailable', message: 'The database is not answering' } });
  });

  it('answers 503 when the database hangs, after the wait and not before', async () => {
    t = await makeApp();
    vi.useFakeTimers();
    const app = withDatabase(t.deps, () => new Promise(() => {}));
    const pending = Promise.resolve(app.request('/api/health'));
    await vi.advanceTimersByTimeAsync(1_900);
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect((await pending).status).toBe(503);
  });

  it('leaves no timer behind after a good answer', async () => {
    t = await makeApp();
    vi.useFakeTimers();
    expect(await databaseAnswers(t.deps)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('still never says anything about the cause to the caller', async () => {
    t = await makeApp();
    const app = withDatabase(t.deps, () => Promise.reject(new Error('password authentication failed for user "kaabil"')));
    const text = await (await app.request('/api/health')).text();
    expect(text).not.toMatch(/password|kaabil"|authentication/);
  });
});
