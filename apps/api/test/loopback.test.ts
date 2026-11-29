import { afterEach, describe, expect, it } from 'vitest';
import { allowedOrigins, loadConfig, loopbackAliases } from '../src/config';
import { GROUP, makeApp, TEST_PASSPHRASE, type TestApp } from './helpers';

const base = { AUTH_SECRET: 'x', DATABASE_URL: 'postgres://x' };

describe('the same machine under its other names', () => {
  it('adds the other two loopback names, with the same scheme and port', () => {
    expect(loopbackAliases('http://localhost:8080')).toEqual(['http://127.0.0.1:8080', 'http://[::1]:8080']);
    expect(loopbackAliases('http://127.0.0.1:3000')).toEqual(['http://localhost:3000', 'http://[::1]:3000']);
    expect(loopbackAliases('http://localhost')).toEqual(['http://127.0.0.1', 'http://[::1]']);
  });

  it('adds nothing when the app is on a real address, so nothing outside this machine becomes trusted', () => {
    expect(loopbackAliases('https://kaabil.saivenukiran.workers.dev')).toEqual([]);
    expect(loopbackAliases('http://192.168.1.5:8080')).toEqual([]);
    expect(loopbackAliases('https://localhost.evil.example')).toEqual([]);
  });

  it('puts the aliases in the trusted origins by default, without repeating one the owner listed', () => {
    const c = loadConfig({ ...base });
    expect(allowedOrigins(c)).toEqual(['http://localhost:8080', 'http://127.0.0.1:8080', 'http://[::1]:8080']);
    const d = loadConfig({ ...base, TRUSTED_ORIGINS: 'http://127.0.0.1:8080, http://192.168.1.5:8080' });
    expect(allowedOrigins(d)).toEqual(['http://localhost:8080', 'http://127.0.0.1:8080', 'http://192.168.1.5:8080', 'http://[::1]:8080']);
    expect(loadConfig({ ...base, BASE_URL: 'https://kaabil.example' }).trustedOrigins).toEqual([]);
  });
});

let t: TestApp;
afterEach(async () => t?.close());

describe('the first steps when the page is opened as 127.0.0.1 and the server was started with the default address', () => {
  const origin = 'http://127.0.0.1:8080';
  const json = { 'content-type': 'application/json' };

  async function firstSteps(from: string, trusted: string[]) {
    t = await makeApp({ trustedOrigins: trusted });
    const su = await t.app.request('/api/auth/sign-up/email', { method: 'POST', headers: { origin: from, ...json }, body: JSON.stringify({ name: 'R', email: 'loop@example.test', password: TEST_PASSPHRASE }) });
    const cookie = (su.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
    return t.app.request('/api/care/groups', { method: 'POST', headers: { origin: from, cookie, ...json }, body: JSON.stringify(GROUP) });
  }

  it('creates the care group (this was a 403 bad_origin before)', async () => {
    const r = await firstSteps(origin, loadConfig({ ...base }).trustedOrigins);
    expect(r.status).toBe(201);
  });

  it('still refuses another site, and a different port on this machine', async () => {
    expect((await firstSteps('http://evil.example', loadConfig({ ...base }).trustedOrigins)).status).toBe(403);
    await t.close();
    expect((await firstSteps('http://127.0.0.1:9999', loadConfig({ ...base }).trustedOrigins)).status).toBe(403);
  });
});
