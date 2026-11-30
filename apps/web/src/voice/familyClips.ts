/**
 * Keeps a ClipSpeechPort loaded with the family's own recordings, for a phone that is paired.
 * The family records a fixed sentence in their own voice; the phone plays it when Kaabil is about
 * to say exactly that sentence. That is the voice for a phone that has no Telugu voice installed.
 *
 * Nothing here can break the conversation: a failed request keeps whatever was loaded before, and
 * a sentence with no recording (or one that cannot play) is spoken by the browser voice as usual.
 */
import type { ClipSpeechPort } from '@kaabil/voice';
import { client } from '../cloud';

export interface ClipLoader {
  /** Fetch the list and any new or changed audio, then hand it to the port. Safe to call often. */
  load(): Promise<void>;
  /** Forget every recording (the phone was unpaired) and free the audio. */
  clear(): void;
}

export function createClipLoader(port: ClipSpeechPort): ClipLoader {
  /** `textHash:size` -> object URL. A replaced recording has a new size, so it is fetched again. */
  const urls = new Map<string, string>();
  let running = false;
  /** Bumped by `clear`. A load that started before it must not put recordings back after the phone was unpaired. */
  let generation = 0;

  const forget = (key: string) => {
    const url = urls.get(key);
    if (url) URL.revokeObjectURL(url);
    urls.delete(key);
  };

  return {
    async load() {
      if (running) return;
      running = true;
      const mine = generation;
      try {
        const { clips } = await client.device.voiceClips();
        if (mine !== generation) return;
        const keys = new Set(clips.map((c) => `${c.textHash}:${c.size}`));
        for (const key of [...urls.keys()]) if (!keys.has(key)) forget(key);
        for (const c of clips) {
          const key = `${c.textHash}:${c.size}`;
          if (urls.has(key)) continue;
          const audio = await client.device.clipAudio(c.textHash);
          if (mine !== generation) return;
          urls.set(key, URL.createObjectURL(audio));
        }
        if (mine !== generation) return;
        port.setClips(clips.map((c) => ({ lang: c.lang, text: c.text, url: urls.get(`${c.textHash}:${c.size}`)! })));
      } catch {
        /* keep what was loaded; the browser voice covers the rest */
      } finally {
        if (mine === generation) running = false;
      }
    },
    clear() {
      generation += 1;
      running = false; // a load that was in flight ends by itself at its next check
      for (const key of [...urls.keys()]) forget(key);
      port.setClips([]);
    },
  };
}
