/** Tries the providers in order. The first answer wins; a provider that fails or is too slow hands over to the next. */
import type { Logger } from 'pino';
import { HttpError } from '../http';
import type { SpeechProvider } from '../config';
import { ProviderError, type SttInput, type SttProvider } from './providers';

/** A transcript longer than this is not one short answer; cut it so the word rules never read a speech. */
export const MAX_TRANSCRIPT_CHARS = 300;

export interface SttResult {
  text: string;
  provider: SpeechProvider;
}

export async function transcribeWithFallback(providers: SttProvider[], input: SttInput, timeoutMs: number, log: Logger): Promise<SttResult> {
  for (const p of providers) {
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The timer both aborts the request and ends the wait, so a provider that ignores the abort signal cannot hang the call.
    const tooSlow = new Promise<never>((_, no) => {
      timer = setTimeout(() => {
        ctl.abort();
        no(new Error('timed out'));
      }, timeoutMs);
    });
    const t = Date.now();
    try {
      const text = (await Promise.race([p.transcribe(input, ctl.signal), tooSlow])).trim().slice(0, MAX_TRANSCRIPT_CHARS);
      // Provider, size and time only: never the audio, the text or a key.
      log.info({ provider: p.name, bytes: input.bytes.length, ms: Date.now() - t }, 'speech recognised');
      return { text, provider: p.name };
    } catch (e) {
      const why = e instanceof ProviderError ? `status ${e.status}` : ctl.signal.aborted ? 'timed out' : 'network error';
      log.warn({ provider: p.name, why, ms: Date.now() - t }, 'speech provider failed, trying the next');
    } finally {
      clearTimeout(timer);
    }
  }
  throw new HttpError(502, 'speech_unavailable', 'Speech recognition is not available right now. Use the buttons or type.');
}
