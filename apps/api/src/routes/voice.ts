/**
 * Cloud speech to text. `GET /api/voice/status` says which providers are set up. `POST /api/device/stt` turns one
 * short answer into TEXT for the person's phone: the providers are tried in the configured order (OpenAI only
 * last), the audio is never stored or logged, and Kaabil's word rules decide what the text means. Cloud voice
 * (text to speech) is not wired.
 */
import { Hono } from 'hono';
import { LangSchema, VOICE_CONTENT_TYPES, type VoiceStatus } from '@kaabil/contract';
import { HttpError, unauthorized } from '../http';
import { RateLimiter } from '../security';
import { transcribeWithFallback } from '../speech/chain';
import { buildProviders } from '../speech/providers';
import type { Deps } from '../types';
import { baseType, looksLikeAudio, MIN_CLIP_BYTES } from '../voiceClips';

/** A counter that starts again each day (UTC), for the cost guard. */
class DayCounter {
  private day = '';
  private counts = new Map<string, number>();
  constructor(private readonly today: () => string) {}
  /** True when the call is within `max` for `key` today. */
  take(key: string, max: number): boolean {
    const d = this.today();
    if (d !== this.day) {
      this.day = d;
      this.counts = new Map();
    }
    const n = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, n);
    return n <= max;
  }
}

export function createSpeech(d: Deps) {
  const speech = d.config.speech;
  const providers = buildProviders(speech, d.fetch);
  const perMinute = new RateLimiter(12, 60_000, d.now);
  const perDay = new DayCounter(() => new Date(d.now()).toISOString().slice(0, 10));

  /** `GET /api/voice/status`: no login, never a key. */
  const status = new Hono();
  status.get('/status', (c) => {
    const body: VoiceStatus = { stt: providers.length > 0 ? 'ready' : 'key not set', tts: 'key not set', providers: providers.map((p) => p.name) };
    return c.json(body);
  });

  /**
   * `POST /api/device/stt`. Mounted after the device routes, whose middleware has already checked the phone's token
   * (and refused a revoked one) and set `device`.
   */
  const stt = new Hono<{ Variables: { device?: { id: string; groupId: string } } }>();
  stt.post('/stt', async (c) => {
    const dev = c.get('device');
    if (!dev) throw unauthorized('This phone is not paired');
    if (providers.length === 0 || !speech) throw new HttpError(503, 'speech_not_configured', 'Cloud speech is not set up on this server');
    // The audio goes to another company: the app must have asked first.
    if (c.req.header('x-speech-consent') !== 'yes') throw new HttpError(400, 'consent_required', 'Ask the person before sending their voice to a speech service');
    const lang = LangSchema.safeParse(c.req.query('lang'));
    if (!lang.success) throw new HttpError(400, 'invalid_lang', 'lang must be one of te, en, hi, ta, kn, ml, bn');
    const contentType = baseType(c.req.header('content-type'));
    if (!(VOICE_CONTENT_TYPES as readonly string[]).includes(contentType)) throw new HttpError(415, 'unsupported_audio', 'That kind of audio is not accepted');

    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.length < MIN_CLIP_BYTES) throw new HttpError(400, 'too_short', 'That recording is empty or too short');
    // Never send a paid provider something that is not the audio it says it is.
    if (!looksLikeAudio(bytes, contentType)) throw new HttpError(400, 'not_audio', 'That is not the audio it says it is');

    // Cost guard, counted only for calls that are real: a minute limit, a daily cap per phone, a daily cap for the server.
    if (!perMinute.take(dev.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    if (!perDay.take(`device:${dev.id}`, speech.maxCallsPerDevicePerDay) || !perDay.take('all', speech.maxCallsPerDay)) {
      throw new HttpError(429, 'speech_limit', 'The speech limit for today is used up. Use the buttons or type.');
    }

    const result = await transcribeWithFallback(providers, { bytes, contentType, lang: lang.data }, speech.timeoutMs, d.log);
    return c.json({ text: result.text, provider: result.provider });
  });

  return { status, stt };
}
