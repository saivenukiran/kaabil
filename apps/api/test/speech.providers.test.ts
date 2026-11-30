import { describe, expect, it } from 'vitest';
import pino from 'pino';
import { readSpeech } from '../src/config';
import { transcribeWithFallback, MAX_TRANSCRIPT_CHARS } from '../src/speech/chain';
import { buildProviders } from '../src/speech/providers';

// Dummy keys made at run time: they protect nothing and exist only to prove they are never leaked.
const KEY_A = `dummy-${crypto.randomUUID()}`;
const KEY_B = `dummy-${crypto.randomUUID()}`;
const clip = { bytes: new Uint8Array(900).fill(3), contentType: 'audio/wav', lang: 'te' };

type Call = { url: string; headers: Record<string, string>; form?: FormData; body?: unknown };
function fakeFetch(handlers: Record<string, (c: Call) => Response | Promise<Response>>) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit = {}) => {
    const host = new URL(url).host;
    const call: Call = { url, headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>)), form: init.body instanceof FormData ? init.body : undefined, body: init.body };
    calls.push(call);
    const h = handlers[host];
    if (!h) throw new Error(`no handler for ${host}`);
    return h(call);
  }) as unknown as typeof fetch;
  return { f, calls };
}
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const lines: string[] = [];
const log = pino({ level: 'trace' }, { write: (s: string) => lines.push(s) });

describe('the speech settings', () => {
  it('defaults to Sarvam, then our own service, then OpenAI last, with cost limits', () => {
    const c = readSpeech({});
    expect(c.order).toEqual(['sarvam', 'custom', 'openai']);
    expect(c.maxCallsPerDevicePerDay).toBe(200);
    expect(c.maxCallsPerDay).toBe(2000);
    expect(c.timeoutMs).toBe(8000);
  });

  it('refuses an order that puts OpenAI anywhere but last', () => {
    expect(() => readSpeech({ SPEECH_ORDER: 'openai,sarvam' })).toThrow(/openai may only be the last/);
    expect(readSpeech({ SPEECH_ORDER: 'sarvam,openai' }).order).toEqual(['sarvam', 'openai']);
    expect(readSpeech({ SPEECH_ORDER: 'openai' }).order).toEqual(['openai']);
  });

  it('refuses an unknown provider, a repeated one and a bad address or number', () => {
    expect(() => readSpeech({ SPEECH_ORDER: 'sarvam,whisperx' })).toThrow(/unknown provider/);
    expect(() => readSpeech({ SPEECH_ORDER: 'sarvam,sarvam' })).toThrow(/twice/);
    expect(() => readSpeech({ SPEECH_CUSTOM_URL: 'not a url' })).toThrow(/SPEECH_CUSTOM_URL/);
    expect(() => readSpeech({ SPEECH_TIMEOUT_MS: 'fast' })).toThrow(/SPEECH_TIMEOUT_MS/);
  });

  it('keeps a person\'s voice off the open internet: plain http only for this machine or the compose network', () => {
    expect(() => readSpeech({ SPEECH_CUSTOM_URL: 'http://speech.example.com/hear' })).toThrow(/must use https/);
    expect(readSpeech({ SPEECH_CUSTOM_URL: 'https://speech.example.com/hear' }).customUrl).toBe('https://speech.example.com/hear');
    expect(readSpeech({ SPEECH_CUSTOM_URL: 'http://localhost:9000/hear' }).customUrl).toBe('http://localhost:9000/hear');
    expect(readSpeech({ SPEECH_CUSTOM_URL: 'http://127.0.0.1:9000/hear' }).customUrl).toBe('http://127.0.0.1:9000/hear');
    expect(readSpeech({ SPEECH_CUSTOM_URL: 'http://stt:9000/hear' }).customUrl).toBe('http://stt:9000/hear');
  });

  it('reads a key given directly or as a file', () => {
    expect(readSpeech({ SARVAM_API_KEY: KEY_A }).sarvamKey).toBe(KEY_A);
    expect(readSpeech({ OPENAI_API_KEY_FILE: '/run/secrets/o' }, () => `${KEY_B}\n`).openaiKey).toBe(KEY_B);
  });
});

describe('which providers take part', () => {
  it('skips a provider that has no key or address, and keeps the order', () => {
    const c = readSpeech({ SARVAM_API_KEY: KEY_A, OPENAI_API_KEY: KEY_B });
    expect(buildProviders(c).map((p) => p.name)).toEqual(['sarvam', 'openai']);
    expect(buildProviders(readSpeech({})).map((p) => p.name)).toEqual([]);
    expect(buildProviders(readSpeech({ SPEECH_CUSTOM_URL: 'https://speech.example/hear', OPENAI_API_KEY: KEY_B })).map((p) => p.name)).toEqual(['custom', 'openai']);
    expect(buildProviders(undefined)).toEqual([]);
  });
});

describe('the fallback chain', () => {
  const cfg = () => readSpeech({ SARVAM_API_KEY: KEY_A, SPEECH_CUSTOM_URL: 'https://speech.example/hear', SPEECH_CUSTOM_TOKEN: KEY_B, OPENAI_API_KEY: KEY_B });

  it('uses the first provider that answers and does not call the others', async () => {
    const { f, calls } = fakeFetch({ 'api.sarvam.ai': () => json({ transcript: ' అవును ' }) });
    const r = await transcribeWithFallback(buildProviders(cfg(), f), clip, 5000, log);
    expect(r).toEqual({ text: 'అవును', provider: 'sarvam' });
    expect(calls).toHaveLength(1);
    const c = calls[0]!;
    expect(c.url).toBe('https://api.sarvam.ai/speech-to-text');
    expect(c.headers['api-subscription-key']).toBe(KEY_A);
    expect(c.form?.get('language_code')).toBe('te-IN');
    expect(c.form?.get('model')).toBe('saaras:v4');
    expect((c.form?.get('file') as File).size).toBe(900);
  });

  it('falls to our own service, then to OpenAI last, when the earlier ones fail', async () => {
    const { f, calls } = fakeFetch({
      'api.sarvam.ai': () => json({ error: 'no' }, 500),
      'speech.example': () => json({}, 503),
      'api.openai.com': () => json({ text: 'yes', languages: [{ code: 'en' }] }),
    });
    const r = await transcribeWithFallback(buildProviders(cfg(), f), { ...clip, lang: 'en' }, 5000, log);
    expect(r).toEqual({ text: 'yes', provider: 'openai' });
    expect(calls.map((c) => new URL(c.url).host)).toEqual(['api.sarvam.ai', 'speech.example', 'api.openai.com']);
    expect(calls[2]!.headers.authorization).toBe(`Bearer ${KEY_B}`);
    expect(calls[2]!.form?.get('model')).toBe('gpt-transcribe');
    expect(calls[1]!.headers.authorization).toBe(`Bearer ${KEY_B}`);
    expect(calls[1]!.headers['x-speech-lang']).toBe('en');
  });

  it('moves on when a provider hangs and ignores the abort signal, and when the network fails', async () => {
    const { f } = fakeFetch({
      'api.sarvam.ai': () => new Promise(() => undefined), // never answers and never looks at the signal
      'speech.example': () => {
        throw new TypeError('fetch failed');
      },
      'api.openai.com': () => json({ text: 'వద్దు' }),
    });
    const t = Date.now();
    const r = await transcribeWithFallback(buildProviders(cfg(), f), clip, 50, log);
    expect(r).toEqual({ text: 'వద్దు', provider: 'openai' });
    expect(Date.now() - t).toBeLessThan(2000);
  });

  it('aborts a provider that is too slow (the abort signal reaches the request)', async () => {
    let aborted = false;
    const f = (async (url: string, init: RequestInit = {}) => {
      if (new URL(url).host === 'api.sarvam.ai') {
        return new Promise<Response>((_, no) => init.signal?.addEventListener('abort', () => ((aborted = true), no(new Error('aborted')))));
      }
      return json({ text: 'ok' });
    }) as unknown as typeof fetch;
    const r = await transcribeWithFallback(buildProviders(readSpeech({ SARVAM_API_KEY: KEY_A, OPENAI_API_KEY: KEY_B }), f), clip, 40, log);
    expect(aborted).toBe(true);
    expect(r).toEqual({ text: 'ok', provider: 'openai' });
  });

  it('says speech is unavailable, with no provider detail, when every provider fails', async () => {
    const { f } = fakeFetch({ 'api.sarvam.ai': () => json({}, 429), 'api.openai.com': () => json({}, 500) });
    await expect(transcribeWithFallback(buildProviders(readSpeech({ SARVAM_API_KEY: KEY_A, OPENAI_API_KEY: KEY_B }), f), clip, 5000, log)).rejects.toMatchObject({ status: 502, code: 'speech_unavailable' });
    await expect(transcribeWithFallback([], clip, 5000, log)).rejects.toMatchObject({ status: 502 });
  });

  it('cuts a long transcript so it can never be read as a speech', async () => {
    const { f } = fakeFetch({ 'api.sarvam.ai': () => json({ transcript: 'అ'.repeat(5000) }) });
    const r = await transcribeWithFallback(buildProviders(readSpeech({ SARVAM_API_KEY: KEY_A }), f), clip, 5000, log);
    expect(r.text).toHaveLength(MAX_TRANSCRIPT_CHARS);
  });

  it('treats an answer without text as an empty transcript, not a failure', async () => {
    const { f, calls } = fakeFetch({ 'api.sarvam.ai': () => json({ unexpected: true }), 'api.openai.com': () => json({ text: 'never asked' }) });
    const r = await transcribeWithFallback(buildProviders(readSpeech({ SARVAM_API_KEY: KEY_A, OPENAI_API_KEY: KEY_B }), f), clip, 5000, log);
    expect(r).toEqual({ text: '', provider: 'sarvam' });
    expect(calls).toHaveLength(1);
  });

  it('never writes a key, the audio or the words into the log', async () => {
    lines.length = 0;
    const { f } = fakeFetch({ 'api.sarvam.ai': () => json({ transcript: 'అవును' }), 'api.openai.com': () => json({ text: 'x' }) });
    await transcribeWithFallback(buildProviders(readSpeech({ SARVAM_API_KEY: KEY_A, OPENAI_API_KEY: KEY_B }), f), clip, 5000, log);
    const all = lines.join('\n');
    expect(all).toContain('speech recognised');
    expect(all).not.toContain(KEY_A);
    expect(all).not.toContain(KEY_B);
    expect(all).not.toContain('అవును');
  });
});
