import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hasNul } from '../src/http';
import { addMetformin, familyWithGroup, HOUR, makeApp, pairPhone, phone, T0, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await makeApp();
});
afterAll(() => t.close());

const code = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;

// The file is not called nul.test.ts on purpose: NUL is a reserved device name on Windows and git cannot add such a file.
describe('a NUL character in text (found by trying to break the live build: it was a 500)', () => {
  it('is found anywhere in a value', () => {
    expect(hasNul('a\u0000b')).toBe(true);
    expect(hasNul({ a: { b: ['x', 'y\u0000'] } })).toBe(true);
    expect(hasNul({ ['k\u0000']: 1 })).toBe(true);
    expect(hasNul({ a: 'fine', b: [1, null, true], c: 'అమ్మ 👵' })).toBe(false);
  });

  it('is a 400, not a 500, in a group name, an address and a medicine', async () => {
    const { f, groupId } = await familyWithGroup(t, 'nul1@example.test');
    const name = await f.call('POST', '/api/care/groups', { personName: 'Amma\u0000Devi', address: 'అమ్మ', lang: 'te', consent: { missedDose: true, emergency: true } });
    expect(name.status).toBe(400);
    expect(await code(name)).toBe('invalid_body');
    const addr = await f.call('POST', '/api/care/groups', { personName: 'Amma', address: 'x\u0000y', lang: 'te', consent: { missedDose: true, emergency: true } });
    expect(addr.status).toBe(400);
    const med = await f.call('POST', `/api/care/groups/${groupId}/medicines`, { line: 'Metf\u0000ormin 500, 1-0-1' });
    expect(med.status).toBe(400);
    const patch = await f.call('PATCH', `/api/care/groups/${groupId}`, { personName: 'A\u0000B' });
    expect(patch.status).toBe(400);
  });

  it('is a 400 in a dose slot id from the phone', async () => {
    const { f, groupId } = await familyWithGroup(t, 'nul2@example.test');
    const med = await addMetformin(f, groupId);
    const token = await pairPhone(t, f, groupId);
    const r = await phone(t, token)('POST', '/api/device/doses', { slotId: `${med.id}|2026\u0000`, medicineId: med.id, atMs: T0 + 8 * HOUR, via: 'voice' });
    expect(r.status).toBe(400);
    expect(await code(r)).toBe('invalid_body');
  });

  it('leaves ordinary text, Telugu and emoji alone', async () => {
    const { f } = await familyWithGroup(t, 'nul3@example.test');
    const ok = await f.call('POST', '/api/care/groups', { personName: 'అమ్మ 👵', address: 'అమ్మ', lang: 'te', consent: { missedDose: true, emergency: true } });
    expect(ok.status).toBe(201);
  });
});
