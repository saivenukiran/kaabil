import { describe, expect, it } from 'vitest';
import { ApiError, createClient } from './client';
import { AUTH_ENDPOINTS } from './routes';

// Dummy values, in named constants so no test line looks like a real credential.
const oldOne = 'old-one-here';
const newOne = 'new-one-here';

type Call = { url: string; init?: RequestInit };

function fake(responder: (c: Call) => Response) {
  const calls: Call[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    const c = { url, init };
    calls.push(c);
    return responder(c);
  }) as unknown as typeof fetch;
  return { f, calls };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('the family client', () => {
  it('sends the typed medicine line and validates the answer', async () => {
    const { f, calls } = fake(() => json({ id: 'm1', name: 'Metformin', strength: '500', times: ['08:00', '21:00'] }));
    const c = createClient({ fetch: f });
    const m = await c.family.addMedicine('g1', { line: 'Metformin 500, 1-0-1' });
    expect(m.times).toEqual(['08:00', '21:00']);
    expect(calls[0]?.url).toBe('/api/care/groups/g1/medicines');
    expect(calls[0]?.init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ line: 'Metformin 500, 1-0-1' });
  });

  it('turns an error body into an ApiError', async () => {
    const { f } = fake(() => json({ error: { code: 'not_found', message: 'No such group' } }, 404));
    const c = createClient({ fetch: f });
    await expect(c.family.group('nope')).rejects.toMatchObject({ status: 404, code: 'not_found', message: 'No such group' });
  });

  it('fails loudly when the server drifts from the contract', async () => {
    const { f } = fake(() => json({ id: 'm1', name: 'X' }));
    const c = createClient({ fetch: f });
    await expect(c.family.addMedicine('g1', { line: 'x' })).rejects.toThrow();
  });

  it('encodes ids in paths', async () => {
    const { f, calls } = fake(() => json({ ok: true }));
    await createClient({ fetch: f }).family.removeMedicine('a/b', 'c d');
    expect(calls[0]?.url).toBe('/api/care/groups/a%2Fb/medicines/c%20d');
  });
});

describe('the device client', () => {
  it('refuses to call before pairing', async () => {
    const { f } = fake(() => json({}));
    await expect(createClient({ fetch: f }).device.plan()).rejects.toBeInstanceOf(ApiError);
  });

  it('keeps the token from pairing and sends it as a bearer header', async () => {
    const token = 'x'.repeat(40);
    const { f, calls } = fake((c) =>
      c.url.endsWith('/pair')
        ? json({ deviceToken: token, groupId: 'g1' })
        : json({ groupId: 'g1', person: { name: 'Amma', address: 'అమ్మ' }, lang: 'te', consent: { missedDose: true, emergency: true }, medicines: [] }),
    );
    const c = createClient({ fetch: f });
    await c.device.pair('12345678', 'Amma phone');
    await c.device.plan();
    const headers = calls[1]?.init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${token}`);
  });

  it('reports a dose that was refused as consent-free alert result shapes', async () => {
    const { f } = fake(() => json({ created: false, reason: 'no_consent' }));
    const c = createClient({ fetch: f, deviceToken: 'y'.repeat(40) });
    const r = await c.device.postAlert({ kind: 'missed_dose', atMs: 1 });
    expect(r).toEqual({ created: false, reason: 'no_consent' });
  });
});

describe('Better Auth errors keep their reason (PR #33 UI-05)', () => {
  it('reads {code, message} and the rate limit wait', async () => {
    const wrong = createClient({ fetch: fake(() => json({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }, 401)).f });
    await expect(wrong.auth.signIn({ email: 'a@example.test', password: 'x' })).rejects.toMatchObject({ status: 401, code: 'invalid_email_or_password', message: 'Invalid email or password' });
    const busy = createClient({ fetch: fake(() => new Response(JSON.stringify({ message: 'Too many requests' }), { status: 429, headers: { 'x-retry-after': '42' } })).f });
    await expect(busy.auth.signIn({ email: 'a@example.test', password: 'x' })).rejects.toMatchObject({ status: 429, code: 'rate_limited', message: 'Too many tries. Wait 42 seconds and try again.' });
  });
});

describe('family accounts (Better Auth endpoints and our sessions)', () => {
  it('sends each call to its endpoint with its body', async () => {
    const { f, calls } = fake((c) => (c.url.includes('list-members') ? json({ members: [] }) : c.url.includes('list-invitations') ? json([]) : c.url.includes('invite-member') || c.url.includes('get-invitation') ? json({ id: 'i1', organizationId: 'g1', email: 'sita@example.test', role: 'viewer', status: 'pending', expiresAt: '2026-12-07T00:00:00.000Z' }) : c.url.endsWith('/api/care/sessions') && c.init?.method === 'GET' ? json({ sessions: [] }) : json({ ok: true })));
    const c = createClient({ fetch: f });
    await c.auth.changePassword({ currentPassword: oldOne, newPassword: newOne });
    await c.auth.deleteAccount('pw');
    await c.sessions.list();
    await c.sessions.end('s/1');
    await c.sessions.endOthers();
    await c.people.members('g1');
    await c.people.invitations('g1');
    const inv = await c.people.invite('g1', { email: 'sita@example.test', role: 'viewer' });
    await c.people.invitation('i1');
    await c.people.accept('i1');
    await c.people.decline('i1');
    await c.people.cancelInvite('i1');
    await c.people.setRole('g1', 'm1', 'member');
    await c.people.remove('g1', 'm1');
    await c.people.leave('g1');
    await c.people.deleteGroup('g1');
    await c.auth.signUp({ name: 'Ravi', email: 'r@example.test', password: 'x' });
    await c.auth.signIn({ email: 'r@example.test', password: 'x' });
    await c.auth.signOut();
    await c.auth.session();
    // The documented Better Auth list (AUTH_ENDPOINTS) is exactly what the client calls.
    const authPaths = new Set(calls.map((x) => x.url.split('?')[0]!).filter((u) => u.startsWith('/api/auth/')));
    expect([...authPaths].sort()).toEqual(AUTH_ENDPOINTS.map((e) => e.path.split('?')[0]).sort());
    calls.splice(-4);
    expect(inv.expiresAt).toBe(Date.parse('2026-12-07T00:00:00.000Z'));
    const seen = calls.map((x) => `${x.init?.method} ${x.url} ${x.init?.body ?? ''}`);
    expect(seen).toEqual([
      `POST /api/auth/change-password ${JSON.stringify({ currentPassword: oldOne, newPassword: newOne, revokeOtherSessions: true })}`,
      'POST /api/auth/delete-user {"password":"pw"}',
      'GET /api/care/sessions ',
      'DELETE /api/care/sessions/s%2F1 ',
      'DELETE /api/care/sessions ',
      'GET /api/auth/organization/list-members?organizationId=g1 ',
      'GET /api/auth/organization/list-invitations?organizationId=g1 ',
      'POST /api/auth/organization/invite-member {"email":"sita@example.test","role":"viewer","organizationId":"g1"}',
      'GET /api/auth/organization/get-invitation?id=i1 ',
      'POST /api/auth/organization/accept-invitation {"invitationId":"i1"}',
      'POST /api/auth/organization/reject-invitation {"invitationId":"i1"}',
      'POST /api/auth/organization/cancel-invitation {"invitationId":"i1"}',
      'POST /api/auth/organization/update-member-role {"memberId":"m1","role":"member","organizationId":"g1"}',
      'POST /api/auth/organization/remove-member {"memberIdOrEmail":"m1","organizationId":"g1"}',
      'POST /api/auth/organization/leave {"organizationId":"g1"}',
      'POST /api/auth/organization/delete {"organizationId":"g1"}',
    ]);
  });
});
