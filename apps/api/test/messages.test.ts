import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@kaabil/db';
import type { ServerEvent } from '@kaabil/contract';
import { Family, familyWithGroup, makeApp, pairPhone, phone, type TestApp } from './helpers';

type Msg = { id: string; from: 'family' | 'person'; by: string; text: string; at: number; read: boolean };
let t: TestApp;
afterEach(() => t?.close());

const list = async (r: Response) => ((await r.json()) as { messages: Msg[] }).messages;
const code = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;

describe('the conversation between the family and the person', () => {
  it('goes both ways: the family writes and the phone reads it, the phone writes and the family reads it', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'm1@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const sent = await f.call('POST', `/api/care/groups/${groupId}/messages`, { text: 'Did you take your tablet?' });
    expect(sent.status).toBe(201);
    const fromPhone = await list(await post('GET', '/api/device/messages'));
    expect(fromPhone).toHaveLength(1);
    expect(fromPhone[0]).toMatchObject({ from: 'family', text: 'Did you take your tablet?', read: false });

    expect((await post('POST', '/api/device/messages', { text: 'I took it' })).status).toBe(201);
    const fromFamily = await list(await f.call('GET', `/api/care/groups/${groupId}/messages`));
    expect(fromFamily.map((m) => `${m.from}: ${m.text}`)).toEqual(['family: Did you take your tablet?', 'person: I took it']);
    expect(fromFamily[1]?.by).toBe('Amma'); // the person's name, as the family set it up
  });

  it('marks what the other side wrote as read, and only that', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'm2@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    await f.call('POST', `/api/care/groups/${groupId}/messages`, { text: 'Good morning' });
    await post('POST', '/api/device/messages', { text: 'Good morning, son' });
    // the phone opens the thread: the FAMILY's message is now read, the person's own is not
    expect((await post('POST', '/api/device/messages/read', {})).status).toBe(200);
    let seen = await list(await f.call('GET', `/api/care/groups/${groupId}/messages`));
    expect(seen.find((m) => m.from === 'family')?.read).toBe(true);
    expect(seen.find((m) => m.from === 'person')?.read).toBe(false);
    // now the family opens it
    expect((await f.call('POST', `/api/care/groups/${groupId}/messages/read`, {})).status).toBe(200);
    seen = await list(await f.call('GET', `/api/care/groups/${groupId}/messages`));
    expect(seen.every((m) => m.read)).toBe(true);
  });

  it('refuses empty text, text over 300 characters and a NUL character, and trims what it keeps', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'm3@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    for (const text of ['', '   ', 'x'.repeat(301), 'a\u0000b']) {
      const r = await f.call('POST', `/api/care/groups/${groupId}/messages`, { text });
      expect(r.status, JSON.stringify(text.slice(0, 8))).toBe(400);
      expect(await code(r)).toBe('invalid_body');
      expect((await post('POST', '/api/device/messages', { text })).status).toBe(400);
    }
    const ok = await f.call('POST', `/api/care/groups/${groupId}/messages`, { text: '  hello  ' });
    expect(((await ok.json()) as Msg).text).toBe('hello');
    expect((await f.call('POST', `/api/care/groups/${groupId}/messages`, { text: 'x'.repeat(300) })).status).toBe(201);
  });

  it('shows text as text: markup in a message is stored and returned as it was written', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'm4@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const nasty = '<img src=x onerror=alert(1)> {{7*7}} ${process.env}';
    await post('POST', '/api/device/messages', { text: nasty });
    expect((await list(await f.call('GET', `/api/care/groups/${groupId}/messages`)))[0]?.text).toBe(nasty);
  });

  it('keeps each care group to itself', async () => {
    t = await makeApp();
    const a = await familyWithGroup(t, 'm5a@example.test');
    const b = await familyWithGroup(t, 'm5b@example.test');
    const phoneB = phone(t, await pairPhone(t, b.f, b.groupId));
    await a.f.call('POST', `/api/care/groups/${a.groupId}/messages`, { text: 'private to family A' });
    expect(await list(await phoneB('GET', '/api/device/messages'))).toEqual([]);
    expect((await b.f.call('GET', `/api/care/groups/${a.groupId}/messages`)).status).toBe(404);
    expect((await b.f.call('POST', `/api/care/groups/${a.groupId}/messages`, { text: 'hello' })).status).toBe(404);
    expect((await b.f.call('POST', `/api/care/groups/${a.groupId}/messages/read`, {})).status).toBe(404);
  });

  it('needs a session for the family and a paired phone for the person', async () => {
    t = await makeApp();
    const { groupId } = await familyWithGroup(t, 'm6@example.test');
    const nobody = new Family(t);
    expect((await nobody.call('GET', `/api/care/groups/${groupId}/messages`)).status).toBe(401);
    expect((await nobody.call('POST', `/api/care/groups/${groupId}/messages`, { text: 'hi' })).status).toBe(401);
    const bad = phone(t, 'not-a-real-token');
    expect((await bad('GET', '/api/device/messages')).status).toBe(401);
    expect((await bad('POST', '/api/device/messages', { text: 'hi' })).status).toBe(401);
    expect((await bad('POST', '/api/device/messages/read', {})).status).toBe(401);
  });

  it('lets a viewer read the conversation but not write to it', async () => {
    t = await makeApp();
    const { f: owner, groupId } = await familyWithGroup(t, 'm7@example.test');
    const inv = (await (await owner.call('POST', '/api/auth/organization/invite-member', { email: 'viewer7@example.test', role: 'viewer', organizationId: groupId })).json()) as { id: string };
    const viewer = await new Family(t).signUp('viewer7@example.test', 'Sita');
    expect((await viewer.call('POST', '/api/auth/organization/accept-invitation', { invitationId: inv.id })).status).toBe(200);
    await owner.call('POST', `/api/care/groups/${groupId}/messages`, { text: 'for everyone to see' });
    expect(await list(await viewer.call('GET', `/api/care/groups/${groupId}/messages`))).toHaveLength(1);
    const w = await viewer.call('POST', `/api/care/groups/${groupId}/messages`, { text: 'let me in' });
    expect(w.status).toBe(403);
    expect(await code(w)).toBe('read_only');
    expect(await list(await owner.call('GET', `/api/care/groups/${groupId}/messages`))).toHaveLength(1);
  });

  it('limits a phone to 10 a minute and a family member to 20, and both recover', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'm8@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const p: number[] = [];
    for (let i = 0; i < 12; i++) p.push((await post('POST', '/api/device/messages', { text: `m${i}` })).status);
    expect(p.slice(0, 10)).toEqual(Array(10).fill(201));
    expect(p.slice(10)).toEqual([429, 429]);
    const q: number[] = [];
    for (let i = 0; i < 22; i++) q.push((await f.call('POST', `/api/care/groups/${groupId}/messages`, { text: `f${i}` })).status);
    expect(q.slice(0, 20)).toEqual(Array(20).fill(201));
    expect(q.slice(20)).toEqual([429, 429]);
    t.clock.t += 61_000;
    expect((await post('POST', '/api/device/messages', { text: 'again' })).status).toBe(201);
    expect((await f.call('POST', `/api/care/groups/${groupId}/messages`, { text: 'again' })).status).toBe(201);
  });

  it('keeps a group to its latest 200 messages, and lists the latest 60 in order', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'm9@example.test');
    for (let i = 0; i < 215; i++) {
      if (i % 18 === 0) t.clock.t += 61_000; // stay inside the 20-a-minute limit
      t.clock.t += 1000; // each message has its own time
      expect((await f.call('POST', `/api/care/groups/${groupId}/messages`, { text: `n${i}` })).status).toBe(201);
    }
    const stored = await t.deps.db.select().from(schema.messages).where(eq(schema.messages.groupId, groupId));
    expect(stored.length).toBe(200);
    const shown = await list(await f.call('GET', `/api/care/groups/${groupId}/messages`));
    expect(shown).toHaveLength(60);
    expect(shown[0]?.text).toBe('n155');
    expect(shown.at(-1)?.text).toBe('n214');
  });

  it('tells both screens at once with a live message event', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'm10@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const toFamily: ServerEvent[] = [];
    const toPhone: ServerEvent[] = [];
    t.deps.bus.subscribe(groupId, 'family', (e) => toFamily.push(e));
    t.deps.bus.subscribe(groupId, 'device', (e) => toPhone.push(e));
    await post('POST', '/api/device/messages', { text: 'I am fine' });
    for (const got of [toFamily, toPhone]) {
      const e = got.find((x) => x.type === 'message');
      expect(e && e.type === 'message' ? e.message.text : undefined).toBe('I am fine');
    }
  });
});
