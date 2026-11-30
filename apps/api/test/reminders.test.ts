import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@kaabil/db';
import type { ReminderDto, ReminderMarkDto, ServerEvent } from '@kaabil/contract';
import { Family, familyWithGroup, makeApp, pairPhone, phone, type TestApp } from './helpers';

let t: TestApp;
afterEach(() => t?.close());

type List = { reminders: ReminderDto[]; marks: ReminderMarkDto[] };
const lists = async (r: Response) => (await r.json()) as List;
const code = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;
// The test clock starts on 27 Nov 2026 (18:30 UTC), so this is "today" for the server.
const TODAY = '2026-11-27';
const walk = { title: 'Evening walk', kind: 'walk', times: ['17:00'], note: '15 minutes' };

describe('everyday reminders', () => {
  it('goes both ways: the family adds one, the phone sees it, the phone answers, the family sees the answer', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'r1@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const made = await f.call('POST', `/api/care/groups/${groupId}/reminders`, walk);
    expect(made.status).toBe(201);
    const r = (await made.json()) as ReminderDto;
    expect(r).toMatchObject({ title: 'Evening walk', kind: 'walk', times: ['17:00'], date: null, note: '15 minutes' });

    const onPhone = await lists(await post('GET', '/api/device/reminders'));
    expect(onPhone.reminders.map((x) => x.id)).toEqual([r.id]);
    expect(onPhone.marks).toEqual([]);

    const answered = await post('POST', `/api/device/reminders/${r.id}/mark`, { day: TODAY, time: '17:00', status: 'done' });
    expect(answered.status).toBe(201);
    expect(await answered.json()).toMatchObject({ reminderId: r.id, day: TODAY, time: '17:00', status: 'done' });

    const seen = await lists(await f.call('GET', `/api/care/groups/${groupId}/reminders`));
    expect(seen.marks).toHaveLength(1);
    expect(seen.marks[0]).toMatchObject({ reminderId: r.id, status: 'done' });
  });

  it('keeps the first answer for a reminder, day and time, and a retry is harmless', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'r2@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const r = (await (await f.call('POST', `/api/care/groups/${groupId}/reminders`, walk)).json()) as ReminderDto;
    const url = `/api/device/reminders/${r.id}/mark`;
    expect((await post('POST', url, { day: TODAY, time: '17:00', status: 'skipped' })).status).toBe(201);
    // A second tap says "done", but the family already saw "not today": the first answer stays.
    const again = await post('POST', url, { day: TODAY, time: '17:00', status: 'done' });
    expect(again.status).toBe(200);
    expect(((await again.json()) as ReminderMarkDto).status).toBe('skipped');
    const rows = await t.deps.db.select().from(schema.reminderMarks).where(eq(schema.reminderMarks.reminderId, r.id));
    expect(rows).toHaveLength(1);
  });

  it('answers each time of one reminder on its own', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'r3@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const r = (await (await f.call('POST', `/api/care/groups/${groupId}/reminders`, { title: 'Drink water', kind: 'water', times: ['15:00', '11:00', '11:00'] })).json()) as ReminderDto;
    expect(r.times).toEqual(['11:00', '15:00']); // sorted, and a repeated time is kept once
    expect((await post('POST', `/api/device/reminders/${r.id}/mark`, { day: TODAY, time: '11:00', status: 'done' })).status).toBe(201);
    expect((await post('POST', `/api/device/reminders/${r.id}/mark`, { day: TODAY, time: '15:00', status: 'skipped' })).status).toBe(201);
    const { marks } = await lists(await post('GET', '/api/device/reminders'));
    expect(marks.map((m) => `${m.time} ${m.status}`).sort()).toEqual(['11:00 done', '15:00 skipped']);
  });

  it('refuses an answer for a time the reminder does not have, a wrong day, or a day far from today', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'r4@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const once = (await (await f.call('POST', `/api/care/groups/${groupId}/reminders`, { title: 'Doctor', kind: 'appointment', times: ['10:30'], date: TODAY })).json()) as ReminderDto;
    const url = `/api/device/reminders/${once.id}/mark`;
    for (const body of [
      { day: TODAY, time: '10:31', status: 'done' }, // not one of its times
      { day: '2026-11-28', time: '10:30', status: 'done' }, // not the one-off's own day
    ]) {
      const r = await post('POST', url, body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(await code(r)).toBe('invalid_mark');
    }
    const daily = (await (await f.call('POST', `/api/care/groups/${groupId}/reminders`, walk)).json()) as ReminderDto;
    const far = await post('POST', `/api/device/reminders/${daily.id}/mark`, { day: '2026-12-25', time: '17:00', status: 'done' });
    expect(far.status).toBe(400);
    expect(await code(far)).toBe('invalid_mark');
    for (const body of [{ day: 'today', time: '17:00', status: 'done' }, { day: TODAY, time: '5pm', status: 'done' }, { day: TODAY, time: '17:00', status: 'missed' }, { day: TODAY, time: '17:00', status: 'done', extra: 1 }]) {
      expect((await post('POST', `/api/device/reminders/${daily.id}/mark`, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await post('POST', '/api/device/reminders/nope/mark', { day: TODAY, time: '17:00', status: 'done' })).status).toBe(404);
    expect((await lists(await post('GET', '/api/device/reminders'))).marks).toEqual([]);
  });

  it('refuses a bad reminder: empty or long title, an unknown kind, no times, a bad time or date, and unknown fields', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'r5@example.test');
    const url = `/api/care/groups/${groupId}/reminders`;
    for (const bad of [
      { ...walk, title: '' },
      { ...walk, title: '   ' },
      { ...walk, title: 'x'.repeat(61) },
      { ...walk, kind: 'party' },
      { ...walk, times: [] },
      { ...walk, times: ['25:00'] },
      { ...walk, times: ['1','2','3','4','5','6','7'].map((n) => `0${n}:00`) },
      { ...walk, date: '30 Nov' },
      { ...walk, note: 'n'.repeat(121) },
      { ...walk, extra: true },
      { ...walk, title: 'a\u0000b' },
    ]) {
      const r = await f.call('POST', url, bad);
      expect(r.status, JSON.stringify(bad).slice(0, 60)).toBe(400);
    }
    expect(((await (await f.call('POST', url, { ...walk, title: '  Walk  ' })).json()) as ReminderDto).title).toBe('Walk');
  });

  it('removes a reminder with its answers, and tells the phone', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'r6@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const r = (await (await f.call('POST', `/api/care/groups/${groupId}/reminders`, walk)).json()) as ReminderDto;
    await post('POST', `/api/device/reminders/${r.id}/mark`, { day: TODAY, time: '17:00', status: 'done' });
    const toPhone: ServerEvent[] = [];
    t.deps.bus.subscribe(groupId, 'device', (e) => toPhone.push(e));
    expect((await f.call('DELETE', `/api/care/groups/${groupId}/reminders/${r.id}`)).status).toBe(200);
    expect(toPhone.some((e) => e.type === 'reminder')).toBe(true);
    expect(await lists(await post('GET', '/api/device/reminders'))).toEqual({ reminders: [], marks: [] });
    expect(await t.deps.db.select().from(schema.reminderMarks)).toHaveLength(0);
    expect((await f.call('DELETE', `/api/care/groups/${groupId}/reminders/${r.id}`)).status).toBe(404);
  });

  it('tells both screens at once with a live reminder event, and raises no alert', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'r7@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const r = (await (await f.call('POST', `/api/care/groups/${groupId}/reminders`, walk)).json()) as ReminderDto;
    const toFamily: ServerEvent[] = [];
    const toPhone: ServerEvent[] = [];
    t.deps.bus.subscribe(groupId, 'family', (e) => toFamily.push(e));
    t.deps.bus.subscribe(groupId, 'device', (e) => toPhone.push(e));
    await post('POST', `/api/device/reminders/${r.id}/mark`, { day: TODAY, time: '17:00', status: 'skipped' });
    for (const got of [toFamily, toPhone]) expect(got.some((e) => e.type === 'reminder')).toBe(true);
    expect(toFamily.some((e) => e.type === 'alert')).toBe(false);
    expect(await t.deps.db.select().from(schema.alerts)).toHaveLength(0);
  });

  it('keeps each care group to itself, and needs a session for the family and a paired phone for the person', async () => {
    t = await makeApp();
    const a = await familyWithGroup(t, 'r8a@example.test');
    const b = await familyWithGroup(t, 'r8b@example.test');
    const phoneB = phone(t, await pairPhone(t, b.f, b.groupId));
    const r = (await (await a.f.call('POST', `/api/care/groups/${a.groupId}/reminders`, walk)).json()) as ReminderDto;
    expect((await lists(await phoneB('GET', '/api/device/reminders'))).reminders).toEqual([]);
    expect((await phoneB('POST', `/api/device/reminders/${r.id}/mark`, { day: TODAY, time: '17:00', status: 'done' })).status).toBe(404);
    expect((await b.f.call('GET', `/api/care/groups/${a.groupId}/reminders`)).status).toBe(404);
    expect((await b.f.call('POST', `/api/care/groups/${a.groupId}/reminders`, walk)).status).toBe(404);
    expect((await b.f.call('DELETE', `/api/care/groups/${a.groupId}/reminders/${r.id}`)).status).toBe(404);
    const nobody = new Family(t);
    expect((await nobody.call('GET', `/api/care/groups/${a.groupId}/reminders`)).status).toBe(401);
    expect((await nobody.call('POST', `/api/care/groups/${a.groupId}/reminders`, walk)).status).toBe(401);
    const bad = phone(t, 'not-a-real-token');
    expect((await bad('GET', '/api/device/reminders')).status).toBe(401);
    expect((await bad('POST', `/api/device/reminders/${r.id}/mark`, { day: TODAY, time: '17:00', status: 'done' })).status).toBe(401);
  });

  it('lets a viewer read the reminders but not change them', async () => {
    t = await makeApp();
    const { f: owner, groupId } = await familyWithGroup(t, 'r9@example.test');
    const inv = (await (await owner.call('POST', '/api/auth/organization/invite-member', { email: 'viewer9@example.test', role: 'viewer', organizationId: groupId })).json()) as { id: string };
    const viewer = await new Family(t).signUp('viewer9@example.test', 'Sita');
    expect((await viewer.call('POST', '/api/auth/organization/accept-invitation', { invitationId: inv.id })).status).toBe(200);
    const r = (await (await owner.call('POST', `/api/care/groups/${groupId}/reminders`, walk)).json()) as ReminderDto;
    expect((await lists(await viewer.call('GET', `/api/care/groups/${groupId}/reminders`))).reminders).toHaveLength(1);
    const add = await viewer.call('POST', `/api/care/groups/${groupId}/reminders`, walk);
    expect(add.status).toBe(403);
    expect(await code(add)).toBe('read_only');
    expect((await viewer.call('DELETE', `/api/care/groups/${groupId}/reminders/${r.id}`)).status).toBe(403);
    expect((await lists(await owner.call('GET', `/api/care/groups/${groupId}/reminders`))).reminders).toHaveLength(1);
  });

  it('keeps a group to 30 reminders, and a phone to 30 answers a minute', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'r10@example.test');
    const post = phone(t, await pairPhone(t, f, groupId));
    const ids: string[] = [];
    for (let i = 0; i < 30; i++) {
      if (i % 18 === 0) t.clock.t += 61_000; // stay inside the 20-a-minute limit
      const r = await f.call('POST', `/api/care/groups/${groupId}/reminders`, { ...walk, title: `Walk ${i}` });
      expect(r.status).toBe(201);
      ids.push(((await r.json()) as ReminderDto).id);
    }
    t.clock.t += 61_000;
    const over = await f.call('POST', `/api/care/groups/${groupId}/reminders`, walk);
    expect(over.status).toBe(409);
    expect(await code(over)).toBe('too_many_reminders');
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await post('POST', `/api/device/reminders/${ids[i % 30]}/mark`, { day: TODAY, time: '17:00', status: 'done' })).status);
    expect(statuses.slice(0, 30)).toEqual(Array(30).fill(201));
    expect(statuses[30]).toBe(429);
  });
});
