/**
 * Family accounts on Better Auth (docs/fsd/09): sessions, password, invitations and roles, leaving,
 * deleting the account and the group. Each test names the acceptance criterion it checks.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@kaabil/db';
import { addMetformin, Family, familyWithGroup, makeApp, TEST_PASSPHRASE, type TestApp } from './helpers';

// Dummy values for the failure cases, kept in named constants so no test line looks like a real credential.
const wrongOne = 'not-the-password';
const freshOne = 'a-new-long-passphrase';

let t: TestApp;
afterEach(async () => t?.close());

const json = async <T>(r: Response) => (await r.json()) as T;
type Sessions = { sessions: { id: string; current: boolean; token?: string }[] };
type Inv = { id: string; expiresAt: string; status: string };
type Members = { members: { id: string; userId: string; role: string; user: { email: string } }[] };

/** An owner with a group, and an invited person who has accepted with the given role. */
async function groupWith(role: 'member' | 'viewer') {
  t = await makeApp();
  const { f: owner, groupId } = await familyWithGroup(t);
  const inv = await json<Inv>(await owner.call('POST', '/api/auth/organization/invite-member', { email: 'sita@example.test', role, organizationId: groupId }));
  const other = await new Family(t).signUp('sita@example.test', 'Sita');
  expect((await other.call('POST', '/api/auth/organization/accept-invitation', { invitationId: inv.id })).status).toBe(200);
  const { members } = await json<Members>(await owner.call('GET', `/api/auth/organization/list-members?organizationId=${groupId}`));
  const otherMember = members.find((m) => m.user.email === 'sita@example.test')!;
  return { owner, other, groupId, otherMemberId: otherMember.id };
}

describe('sessions (FR-AUTH-02)', () => {
  it('lists sessions without their tokens, and marks this one', async () => {
    t = await makeApp();
    const a = await new Family(t).signUp('ravi@example.test');
    await new Family(t).signIn('ravi@example.test');
    const { sessions } = await json<Sessions>(await a.call('GET', '/api/care/sessions'));
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((s) => s.current)).toHaveLength(1);
    expect(JSON.stringify(sessions)).not.toMatch(/token/i);
  });

  it("Better Auth's own list, which sends tokens, is turned off", async () => {
    t = await makeApp();
    const a = await new Family(t).signUp('ravi@example.test');
    expect((await a.call('GET', '/api/auth/list-sessions')).status).toBe(404);
  });

  it('AC-AUTH-02-4: a session signed out from another is refused on its next request', async () => {
    t = await makeApp();
    const a = await new Family(t).signUp('ravi@example.test');
    const b = await new Family(t).signIn('ravi@example.test');
    const other = (await json<Sessions>(await a.call('GET', '/api/care/sessions'))).sessions.find((s) => !s.current)!;
    expect((await a.call('DELETE', `/api/care/sessions/${other.id}`)).status).toBe(200);
    expect((await b.call('GET', '/api/care/me')).status).toBe(401);
    expect((await a.call('GET', '/api/care/me')).status).toBe(200);
  });

  it('signs out every other session, keeping this one', async () => {
    t = await makeApp();
    const a = await new Family(t).signUp('ravi@example.test');
    const b = await new Family(t).signIn('ravi@example.test');
    const c = await new Family(t).signIn('ravi@example.test');
    expect((await a.call('DELETE', '/api/care/sessions')).status).toBe(200);
    expect((await b.call('GET', '/api/care/me')).status).toBe(401);
    expect((await c.call('GET', '/api/care/me')).status).toBe(401);
    expect((await json<Sessions>(await a.call('GET', '/api/care/sessions'))).sessions).toHaveLength(1);
  });

  it("cannot end someone else's session (404)", async () => {
    t = await makeApp();
    const a = await new Family(t).signUp('ravi@example.test');
    const b = await new Family(t).signUp('sita@example.test', 'Sita');
    const theirs = (await json<Sessions>(await b.call('GET', '/api/care/sessions'))).sessions[0]!;
    expect((await a.call('DELETE', `/api/care/sessions/${theirs.id}`)).status).toBe(404);
    expect((await b.call('GET', '/api/care/me')).status).toBe(200);
  });

  it('refuses a session change from another site', async () => {
    t = await makeApp();
    const a = await new Family(t).signUp('ravi@example.test');
    expect((await a.call('DELETE', '/api/care/sessions', undefined, { origin: 'https://evil.example' })).status).toBe(403);
  });
});

describe('password', () => {
  it('a changed password signs out the other sessions; only the new one works', async () => {
    t = await makeApp();
    const a = await new Family(t).signUp('ravi@example.test');
    const b = await new Family(t).signIn('ravi@example.test');
    const fresh = 'a-new-long-passphrase';
    expect((await a.call('POST', '/api/auth/change-password', { currentPassword: TEST_PASSPHRASE, newPassword: fresh, revokeOtherSessions: true })).status).toBe(200);
    expect((await b.call('GET', '/api/care/me')).status).toBe(401);
    expect((await a.call('GET', '/api/care/me')).status).toBe(200);
    await expect(new Family(t).signIn('ravi@example.test')).rejects.toThrow(/401/);
    await new Family(t).signIn('ravi@example.test', fresh);
  });

  it('a wrong current password changes nothing', async () => {
    t = await makeApp();
    const a = await new Family(t).signUp('ravi@example.test');
    expect((await a.call('POST', '/api/auth/change-password', { currentPassword: wrongOne, newPassword: freshOne })).status).toBe(400);
    await new Family(t).signIn('ravi@example.test');
  });
});

describe('invitations and roles (FR-AUTH-03, FR-AUTH-04)', () => {
  it('AC-AUTH-04-1: an owner invites an email with a role, valid for 7 days', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t);
    const r = await f.call('POST', '/api/auth/organization/invite-member', { email: 'sita@example.test', role: 'viewer', organizationId: groupId });
    expect(r.status).toBe(200);
    const inv = await json<Inv>(r);
    const days = (new Date(inv.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });

  it('AC-AUTH-04-2: the invited email joins with the role, and the link stops working', async () => {
    const { owner, other, groupId } = await groupWith('viewer');
    const me = await json<{ groups: { id: string; role: string }[] }>(await other.call('GET', '/api/care/me'));
    expect(me.groups).toEqual([{ id: groupId, personName: 'Amma', role: 'viewer' }]);
    const [inv] = await json<Inv[]>(await owner.call('GET', `/api/auth/organization/list-invitations?organizationId=${groupId}`));
    expect(inv!.status).toBe('accepted');
    expect((await other.call('POST', '/api/auth/organization/accept-invitation', { invitationId: inv!.id })).status).toBe(400);
  });

  it('only the invited email can take the invitation', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t);
    const inv = await json<Inv>(await f.call('POST', '/api/auth/organization/invite-member', { email: 'sita@example.test', role: 'member', organizationId: groupId }));
    const stranger = await new Family(t).signUp('mallory@example.test', 'Mallory');
    expect((await stranger.call('POST', '/api/auth/organization/accept-invitation', { invitationId: inv.id })).status).toBe(403);
    expect((await stranger.call('GET', `/api/care/groups/${groupId}`)).status).toBe(404);
  });

  it('AC-AUTH-04-3: a cancelled invitation is refused', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t);
    const inv = await json<Inv>(await f.call('POST', '/api/auth/organization/invite-member', { email: 'sita@example.test', role: 'member', organizationId: groupId }));
    expect((await f.call('POST', '/api/auth/organization/cancel-invitation', { invitationId: inv.id })).status).toBe(200);
    const sita = await new Family(t).signUp('sita@example.test', 'Sita');
    expect((await sita.call('POST', '/api/auth/organization/accept-invitation', { invitationId: inv.id })).status).toBe(400);
  });

  it('AC-AUTH-03-2: a viewer reads the group but every change is 403 and changes nothing', async () => {
    const { owner, other: viewer, groupId } = await groupWith('viewer');
    await addMetformin(owner, groupId);
    const g = `/api/care/groups/${groupId}`;
    for (const path of [g, `${g}/doses`, `${g}/alerts`]) expect((await viewer.call('GET', path)).status, path).toBe(200);
    const writes: [string, string, unknown?][] = [
      ['PATCH', g, { personName: 'Changed' }],
      ['POST', `${g}/medicines`, { line: 'Aspirin 75, 1-0-0' }],
      ['POST', `${g}/pairing-codes`],
    ];
    for (const [m, path, body] of writes) {
      const r = await viewer.call(m, path, body);
      expect(r.status, `${m} ${path}`).toBe(403);
      expect((await json<{ error: { code: string } }>(r)).error.code).toBe('read_only');
    }
    const after = await json<{ personName: string; medicines: unknown[] }>(await owner.call('GET', g));
    expect(after.personName).toBe('Amma');
    expect(after.medicines).toHaveLength(1);
  });

  it('a member edits the care data, but cannot invite or change roles', async () => {
    const { other: member, groupId, otherMemberId } = await groupWith('member');
    expect((await member.call('POST', `/api/care/groups/${groupId}/medicines`, { line: 'Aspirin 75, 1-0-0' })).status).toBe(201);
    expect((await member.call('POST', '/api/auth/organization/invite-member', { email: 'x@example.test', role: 'member', organizationId: groupId })).status).toBe(403);
    expect((await member.call('POST', '/api/auth/organization/update-member-role', { memberId: otherMemberId, role: 'owner', organizationId: groupId })).status).toBe(403);
  });

  it('consent is the owner\'s: a member can edit the person\'s details but not the alert switches, and the owner can', async () => {
    const { owner, other: member, groupId } = await groupWith('member');
    const g = `/api/care/groups/${groupId}`;
    expect((await member.call('PATCH', g, { personName: 'Amma Garu' })).status).toBe(200);
    const refused = await member.call('PATCH', g, { consent: { missedDose: false, emergency: false } });
    expect(refused.status).toBe(403);
    expect((await json<{ error: { code: string } }>(refused)).error.code).toBe('owner_only');
    const still = await json<{ consent: { missedDose: boolean; emergency: boolean } }>(await owner.call('GET', g));
    expect(still.consent).toEqual({ missedDose: true, emergency: true });
    expect((await owner.call('PATCH', g, { consent: { missedDose: false, emergency: true } })).status).toBe(200);
    expect((await json<{ consent: { missedDose: boolean } }>(await owner.call('GET', g))).consent.missedDose).toBe(false);
  });

  it('the owner changes a role, and the group always keeps an owner', async () => {
    const { owner, other, groupId, otherMemberId } = await groupWith('viewer');
    expect((await owner.call('POST', '/api/auth/organization/update-member-role', { memberId: otherMemberId, role: 'member', organizationId: groupId })).status).toBe(200);
    expect((await other.call('POST', `/api/care/groups/${groupId}/medicines`, { line: 'Aspirin 75, 1-0-0' })).status).toBe(201);
    const { members } = await json<Members>(await owner.call('GET', `/api/auth/organization/list-members?organizationId=${groupId}`));
    const mine = members.find((m) => m.role === 'owner')!;
    expect((await owner.call('POST', '/api/auth/organization/update-member-role', { memberId: mine.id, role: 'member', organizationId: groupId })).status).toBe(400);
  });

  it('AC-AUTH-04-4: a removed member is refused on their next request', async () => {
    const { owner, other, groupId, otherMemberId } = await groupWith('member');
    expect((await owner.call('POST', '/api/auth/organization/remove-member', { memberIdOrEmail: otherMemberId, organizationId: groupId })).status).toBe(200);
    expect((await other.call('GET', `/api/care/groups/${groupId}`)).status).toBe(404);
  });
});

describe('leaving and deleting (FR-AUTH-09)', () => {
  it('AC-AUTH-03-4: the only owner cannot leave', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t);
    expect((await f.call('POST', '/api/auth/organization/leave', { organizationId: groupId })).status).toBe(400);
    expect((await f.call('GET', `/api/care/groups/${groupId}`)).status).toBe(200);
  });

  it('AC-AUTH-09-1: a member leaves; their access ends and the data stays', async () => {
    const { owner, other, groupId } = await groupWith('member');
    await addMetformin(owner, groupId);
    expect((await other.call('POST', '/api/auth/organization/leave', { organizationId: groupId })).status).toBe(200);
    expect((await other.call('GET', `/api/care/groups/${groupId}`)).status).toBe(404);
    expect((await json<{ medicines: unknown[] }>(await owner.call('GET', `/api/care/groups/${groupId}`))).medicines).toHaveLength(1);
  });

  it("AC-AUTH-09-2: the owner deletes the group and all of its data; a member cannot", async () => {
    const { owner, other, groupId } = await groupWith('member');
    await addMetformin(owner, groupId);
    expect((await other.call('POST', '/api/auth/organization/delete', { organizationId: groupId })).status).toBe(403);
    expect((await owner.call('POST', '/api/auth/organization/delete', { organizationId: groupId })).status).toBe(200);
    expect((await owner.call('GET', `/api/care/groups/${groupId}`)).status).toBe(404);
    expect(await t.deps.db.select().from(schema.medicines).where(eq(schema.medicines.groupId, groupId))).toHaveLength(0);
    expect(await t.deps.db.select().from(schema.careGroups).where(eq(schema.careGroups.id, groupId))).toHaveLength(0);
  });

  it('deleting the account deletes a group only it belongs to, with its data', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t);
    await addMetformin(f, groupId);
    expect((await f.call('POST', '/api/auth/delete-user', { password: TEST_PASSPHRASE })).status).toBe(200);
    expect(await t.deps.db.select().from(schema.careGroups).where(eq(schema.careGroups.id, groupId))).toHaveLength(0);
    expect(await t.deps.db.select().from(schema.medicines).where(eq(schema.medicines.groupId, groupId))).toHaveLength(0);
    await expect(new Family(t).signIn('ravi@example.test')).rejects.toThrow(/401/);
  });

  it('the only owner of a shared group cannot delete the account until someone else is owner', async () => {
    const { owner, other, groupId, otherMemberId } = await groupWith('member');
    const r = await owner.call('POST', '/api/auth/delete-user', { password: TEST_PASSPHRASE });
    expect(r.status).toBe(400);
    expect(await r.text()).toContain('LAST_OWNER');
    expect((await owner.call('GET', `/api/care/groups/${groupId}`)).status).toBe(200);
    await owner.call('POST', '/api/auth/organization/update-member-role', { memberId: otherMemberId, role: 'owner', organizationId: groupId });
    expect((await owner.call('POST', '/api/auth/delete-user', { password: TEST_PASSPHRASE })).status).toBe(200);
    expect((await other.call('GET', `/api/care/groups/${groupId}`)).status).toBe(200);
  });

  it('a wrong password does not delete the account', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t);
    expect((await f.call('POST', '/api/auth/delete-user', { password: wrongOne })).status).toBe(400);
    expect((await f.call('GET', `/api/care/groups/${groupId}`)).status).toBe(200);
  });
});
