import { afterEach, describe, expect, it } from 'vitest';
import { makeApp, ORIGIN, type TestApp } from './helpers';

let t: TestApp;
afterEach(async () => t?.close());

const post = (path: string, body: string, headers: Record<string, string> = {}) =>
  t.app.request(path, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers }, body });

describe('request size limits', () => {
  it('refuses a huge sign-up body before it reaches the password code', async () => {
    t = await makeApp();
    const huge = JSON.stringify({ name: 'x'.repeat(200_000), email: 'big@example.test', password: 'y'.repeat(20) });
    const r = await post('/api/auth/sign-up/email', huge);
    expect(r.status).toBe(413);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe('too_large');
  });

  it('still takes a normal sign-up', async () => {
    t = await makeApp();
    const r = await post('/api/auth/sign-up/email', JSON.stringify({ name: 'Ravi', email: 'ok@example.test', password: `dummy-${crypto.randomUUID()}` }));
    expect(r.status).toBe(200);
  });

  it('keeps the limit on the phone routes', async () => {
    t = await makeApp();
    const r = await post('/api/device/pair', JSON.stringify({ code: '1'.repeat(200_000), deviceName: 'x' }));
    expect(r.status).toBe(413);
  });
});
