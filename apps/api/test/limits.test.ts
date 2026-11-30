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

describe('sign-in rate limit behind proxies (PR #33 INFRA-01)', () => {
  it('counts each visitor apart when X-Forwarded-For carries the proxy too', async () => {
    t = await makeApp({}, { rateLimit: true });
    const signIn = (ip: string) => post('/api/auth/sign-in/email', JSON.stringify({ email: 'nobody@example.test', password: 'wrong-password-1' }), { 'x-forwarded-for': `${ip}, 10.0.0.1` });
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await signIn('198.51.100.1')).status;
    expect(last).toBe(429);
    expect((await signIn('198.51.100.2')).status).not.toBe(429);
  });
});
