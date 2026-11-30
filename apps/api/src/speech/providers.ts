/**
 * Cloud speech to text. Each provider turns one short clip into TEXT and nothing else: the word rules in
 * `@kaabil/core` decide what the text means, so a provider can never log a dose. No provider call keeps the
 * audio, and nothing here logs audio, text or a key: a failure carries the HTTP status only.
 */
import type { SpeechConfig, SpeechProvider } from '../config';

export interface SttInput {
  bytes: Uint8Array<ArrayBuffer>;
  /** The audio's type without parameters, for example `audio/wav`. */
  contentType: string;
  /** One of Kaabil's language codes: te, en, hi, ta, kn, ml, bn. */
  lang: string;
}

export interface SttProvider {
  name: SpeechProvider;
  transcribe(input: SttInput, signal: AbortSignal): Promise<string>;
}

/** A provider answered with an error. Only the status is kept: a body could hold the person's words. */
export class ProviderError extends Error {
  constructor(
    readonly provider: SpeechProvider,
    readonly status: number,
  ) {
    super(`${provider} answered ${status}`);
  }
}

type Fetch = typeof fetch;

const EXTENSION: Record<string, string> = { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4', 'audio/mpeg': 'mp3' };

function audioForm(input: SttInput): FormData {
  const form = new FormData();
  form.append('file', new Blob([input.bytes], { type: input.contentType }), `clip.${EXTENSION[input.contentType] ?? 'wav'}`);
  return form;
}

/** Sarvam's language codes (https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe). */
const SARVAM_LANG: Record<string, string> = { te: 'te-IN', en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN', ml: 'ml-IN', bn: 'bn-IN' };

export function sarvamProvider(key: string, f: Fetch): SttProvider {
  return {
    name: 'sarvam',
    async transcribe(input, signal) {
      const form = audioForm(input);
      form.append('model', 'saaras:v4');
      form.append('language_code', SARVAM_LANG[input.lang] ?? 'unknown');
      const res = await f('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': key }, body: form, signal });
      if (!res.ok) throw new ProviderError('sarvam', res.status);
      const j = (await res.json()) as { transcript?: unknown };
      return typeof j.transcript === 'string' ? j.transcript : '';
    },
  };
}

export function openaiProvider(key: string, f: Fetch): SttProvider {
  return {
    name: 'openai',
    async transcribe(input, signal) {
      const form = audioForm(input);
      form.append('model', 'gpt-transcribe');
      const res = await f('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: form, signal });
      if (!res.ok) throw new ProviderError('openai', res.status);
      const j = (await res.json()) as { text?: unknown };
      return typeof j.text === 'string' ? j.text : '';
    },
  };
}

/** A speech service of our own, behind one address. The audio goes in the body, the answer is `{ "text": "…" }`. */
export function customProvider(url: string, token: string | undefined, f: Fetch): SttProvider {
  return {
    name: 'custom',
    async transcribe(input, signal) {
      const res = await f(url, {
        method: 'POST',
        headers: { 'content-type': input.contentType, 'x-speech-lang': input.lang, ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: input.bytes,
        signal,
      });
      if (!res.ok) throw new ProviderError('custom', res.status);
      const j = (await res.json()) as { text?: unknown };
      return typeof j.text === 'string' ? j.text : '';
    },
  };
}

/** The providers that are configured (have a key or an address), in the configured order. */
export function buildProviders(cfg: SpeechConfig | undefined, f: Fetch = fetch): SttProvider[] {
  if (!cfg) return [];
  const make: Record<SpeechProvider, () => SttProvider | undefined> = {
    sarvam: () => (cfg.sarvamKey ? sarvamProvider(cfg.sarvamKey, f) : undefined),
    custom: () => (cfg.customUrl ? customProvider(cfg.customUrl, cfg.customToken, f) : undefined),
    openai: () => (cfg.openaiKey ? openaiProvider(cfg.openaiKey, f) : undefined),
  };
  return cfg.order.map((name) => make[name]()).filter((p): p is SttProvider => p !== undefined);
}
