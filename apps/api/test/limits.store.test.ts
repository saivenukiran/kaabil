import { afterEach, describe, expect, it } from 'vitest';
import { MAX_GROUPS_PER_USER, MAX_MEDICINES_PER_GROUP, MAX_PHONES_PER_GROUP } from '../src/limits';
import { Family, familyWithGroup, GROUP, makeApp, ORIGIN, type TestApp } from './helpers';

let t: TestApp;
afterEach(async () => t?.close());

const errorCode = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;

describe('how much one family can store', () => {
  it('stops a person from creating more than the allowed number of care groups', async () => {
    t = await makeApp();
    const f = await new Family(t).signUp('many-groups@example.test');
    for (let i = 0; i < MAX_GROUPS_PER_USER; i++) expect((await f.call('POST', '/api/care/groups', GROUP)).status).toBe(201);
    const over = await f.call('POST', '/api/care/groups', GROUP);
    expect(over.status).toBe(409);
    expect(await errorCode(over)).toBe('too_many_groups');
    // Another person is not affected.
    const other = await new Family(t).signUp('someone-else@example.test');
    expect((await other.call('POST', '/api/care/groups', GROUP)).status).toBe(201);
  });

  it('stops a group from holding more than the allowed number of medicines, but always lets one be updated', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'many-meds@example.test');
    const add = (name: string, times = ['08:00']) => f.call('POST', `/api/care/groups/${groupId}/medicines`, { name, strength: '5 mg', times });
    for (let i = 0; i < MAX_MEDICINES_PER_GROUP; i++) expect((await add(`Med${i}`)).status).toBe(201);
    const over = await add('One too many');
    expect(over.status).toBe(409);
    expect(await errorCode(over)).toBe('too_many_medicines');
    // At the cap, changing an existing medicine (any letter case) still works, and removing one makes room.
    expect((await add('med0', ['09:00', '21:00'])).status).toBe(200);
    const list = (await (await f.call('GET', `/api/care/groups/${groupId}`)).json()) as { medicines: { id: string; name: string }[] };
    expect(list.medicines).toHaveLength(MAX_MEDICINES_PER_GROUP);
    const first = list.medicines[0]!;
    expect((await f.call('DELETE', `/api/care/groups/${groupId}/medicines/${first.id}`)).status).toBe(200);
    expect((await add('One too many')).status).toBe(201);
  });

  it('stops a group from pairing more phones than allowed, and does not use up the code when it is full', async () => {
    t = await makeApp();
    const { f, groupId } = await familyWithGroup(t, 'many-phones@example.test');
    const code = async () => ((await (await f.call('POST', `/api/care/groups/${groupId}/pairing-codes`)).json()) as { code: string }).code;
    let n = 0;
    const pair = (c: string) =>
      t.app.request('/api/device/pair', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-forwarded-for': `10.7.0.${++n}` }, body: JSON.stringify({ code: c, deviceName: `Phone ${n}` }) });
    for (let i = 0; i < MAX_PHONES_PER_GROUP; i++) expect((await pair(await code())).status).toBe(201);

    const full = await code();
    const r = await pair(full);
    expect(r.status).toBe(409);
    expect(await errorCode(r)).toBe('too_many_phones');

    // Remove one phone in the family app: the same code, not yet used up, now works.
    const group = (await (await f.call('GET', `/api/care/groups/${groupId}`)).json()) as { devices: { id: string }[] };
    expect((await f.call('DELETE', `/api/care/groups/${groupId}/devices/${group.devices[0]!.id}`)).status).toBe(200);
    expect((await pair(full)).status).toBe(201);
  });

  it('gives a wrong code the same answer whatever the state of any group', async () => {
    t = await makeApp();
    const r = await t.app.request('/api/device/pair', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.8.0.1' }, body: JSON.stringify({ code: '00000000', deviceName: 'x' }) });
    expect(r.status).toBe(400);
    expect(await errorCode(r)).toBe('invalid_code');
  });
});
