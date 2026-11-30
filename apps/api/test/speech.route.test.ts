import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SttResultSchema, VoiceStatusSchema, VOICE_MAX_BYTES } from '@kaabil/contract';
import { readSpeech } from '../src/config';
import { familyWithGroup, HOUR, makeApp, pairPhone, type TestApp } from './helpers';

// Dummy keys made at run time: they protect nothing and exist only to prove they are never shown.
const KEY_SARVAM = `dummy-${crypto.randomUUID()}`;
const KEY_OPENAI = `dummy-${crypto.randomUUID()}`;

type Seen = { host: string; auth?: string };
const seen: Seen[] = [];
let sarvamStatus = 200;
let openaiStatus = 200;
const fakeFetch = (async (url: string, init: RequestInit = {}) => {
  const host = new URL(url).host;
  const h = (init.headers ?? {}) as Record<string, string>;
  seen.push({ host, auth: h['api-subscription-key'] ?? h.authorization });
  if (host === 'api.sarvam.ai') return new Response(JSON.stringify({ transcript: 'అవును' }), { status: sarvamStatus });
  if (host === 'api.openai.com') return new Response(JSON.stringify({ text: 'yes' }), { status: openaiStatus });
  throw new Error(`unexpected host ${host}`);
}) as unknown as typeof fetch;

const wav = (size = 4000) => {
  const b = new Uint8Array(size).fill(5);
  b.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0);
  b.set([...'WAVE'].map((c) => c.charCodeAt(0)), 8);
  return b;
};

let t: TestApp;
let token: string;
beforeAll(async () => {
  // The providers take the global fetch when the app is built, so stubbing it first keeps the shared test helper untouched.
  vi.stubGlobal('fetch', fakeFetch);
  t = await makeApp({ speech: readSpeech({ SARVAM_API_KEY: KEY_SARVAM, OPENAI_API_KEY: KEY_OPENAI, SPEECH_MAX_CALLS_PER_DEVICE_PER_DAY: '5', SPEECH_MAX_CALLS_PER_DAY: '8' }) });
  const { f, groupId } = await familyWithGroup(t, 'speech1@example.test');
  token = await pairPhone(t, f, groupId);
});
afterAll(() => {
  vi.unstubAllGlobals();
  t.close();
});

const stt = (body: Uint8Array | undefined, headers: Record<string, string> = {}, query = 'lang=te', tok: string | null = token) =>
  t.app.request(`/api/device/stt?${query}`, {
    method: 'POST',
    headers: { 'content-type': 'audio/wav', 'x-speech-consent': 'yes', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...headers },
    body,
  });
const errCode = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;

describe('GET /api/voice/status', () => {
  it('says stt is ready and lists the providers in order, never a key', async () => {
    const r = await t.app.request('/api/voice/status');
    const text = await r.text();
    const s = VoiceStatusSchema.parse(JSON.parse(text));
    expect(s).toEqual({ stt: 'ready', tts: 'key not set', providers: ['sarvam', 'openai'] });
    expect(text).not.toContain(KEY_SARVAM);
    expect(text).not.toContain(KEY_OPENAI);
  });

  it('says key not set when no provider is configured', async () => {
    const bare = await makeApp({ speech: readSpeech({}) });
    const s = VoiceStatusSchema.parse(await (await bare.app.request('/api/voice/status')).json());
    expect(s).toEqual({ stt: 'key not set', tts: 'key not set', providers: [] });
    bare.close();
  });
});

describe('POST /api/device/stt', () => {
  it('needs a paired phone', async () => {
    expect((await stt(wav(), {}, 'lang=te', null)).status).toBe(401);
    expect((await stt(wav(), {}, 'lang=te', 'not-a-token')).status).toBe(401);
  });

  it('needs the consent header, a known language and an accepted audio type', async () => {
    const noConsent = await stt(wav(), { 'x-speech-consent': 'no' });
    expect(noConsent.status).toBe(400);
    expect(await errCode(noConsent)).toBe('consent_required');
    expect(await errCode(await stt(wav(), {}, 'lang=xx'))).toBe('invalid_lang');
    const bad = await stt(wav(), { 'content-type': 'text/plain' });
    expect(bad.status).toBe(415);
    expect(await errCode(bad)).toBe('unsupported_audio');
    expect(await errCode(await stt(new Uint8Array(50)))).toBe('too_short');
    // bytes that are not the audio they say they are never reach a paid provider
    const junk = await stt(new Uint8Array(4000).fill(65));
    expect(junk.status).toBe(400);
    expect(await errCode(junk)).toBe('not_audio');
    const html = await stt(new TextEncoder().encode('<html>'.padEnd(2000, ' ')), { 'content-type': 'audio/webm' });
    expect(await errCode(html)).toBe('not_audio');
    // none of these reached a provider
    expect(seen).toHaveLength(0);
  });

  it('refuses a body larger than a recording is allowed to be', async () => {
    const r = await stt(new Uint8Array(VOICE_MAX_BYTES + 1000));
    expect(r.status).toBe(413);
    expect(seen).toHaveLength(0);
  });

  it('returns text and the provider that gave it, and only the first provider is called', async () => {
    const r = await stt(wav(), { 'content-type': 'audio/wav; codecs=pcm' });
    expect(r.status).toBe(200);
    const j = SttResultSchema.parse(await r.json());
    expect(j).toEqual({ text: 'అవును', provider: 'sarvam' });
    expect(seen).toEqual([{ host: 'api.sarvam.ai', auth: KEY_SARVAM }]);
  });

  it('falls back to OpenAI, last, when Sarvam fails', async () => {
    seen.length = 0;
    sarvamStatus = 500;
    const j = SttResultSchema.parse(await (await stt(wav())).json());
    expect(j).toEqual({ text: 'yes', provider: 'openai' });
    expect(seen.map((s) => s.host)).toEqual(['api.sarvam.ai', 'api.openai.com']);
    expect(seen[1]!.auth).toBe(`Bearer ${KEY_OPENAI}`);
    sarvamStatus = 200;
  });

  it('answers 502 with no provider detail when every provider fails', async () => {
    seen.length = 0;
    sarvamStatus = 500;
    openaiStatus = 500;
    const r = await stt(wav());
    expect(r.status).toBe(502);
    const text = await r.text();
    expect(text).toContain('speech_unavailable');
    expect(text).not.toContain('sarvam');
    expect(text).not.toContain(KEY_SARVAM);
    sarvamStatus = 200;
    openaiStatus = 200;
  });

  it('stops at the daily cap per phone and starts again the next day', async () => {
    // 4 calls were counted above (success, fallback, failure, ...): use the rest of today's 5, then hit the cap.
    const results: number[] = [];
    for (let i = 0; i < 4; i++) results.push((await stt(wav())).status);
    expect(results).toContain(429);
    const over = await stt(wav());
    expect(over.status).toBe(429);
    expect(await errCode(over)).toBe('speech_limit');
    t.clock.t += 24 * HOUR;
    expect((await stt(wav())).status).toBe(200);
  });
});

describe('without a provider', () => {
  it('answers 503 and keeps the phone working with buttons and typing', async () => {
    const bare = await makeApp({ speech: readSpeech({}) });
    const { f, groupId } = await familyWithGroup(bare, 'speech2@example.test');
    const tok = await pairPhone(bare, f, groupId);
    const r = await bare.app.request('/api/device/stt?lang=te', { method: 'POST', headers: { 'content-type': 'audio/wav', 'x-speech-consent': 'yes', authorization: `Bearer ${tok}` }, body: wav() });
    expect(r.status).toBe(503);
    expect(await errCode(r)).toBe('speech_not_configured');
    bare.close();
  });
});
