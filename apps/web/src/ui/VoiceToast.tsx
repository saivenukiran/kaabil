import { useEffect, useState } from 'react';
import type { LangCode } from '@kaabil/core';

type Platform = 'android' | 'ios' | 'computer';

/** Which kind of device this is, only to choose the steps to show. A wrong guess just shows the computer steps. */
function platform(): Platform {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return 'computer';
}

const steps = (name: string): Record<Platform, string> => ({
  android: `Open Settings and find the text-to-speech output setting (under System, Languages and input). Choose Google, install the voice data for ${name}, then reload this page.`,
  ios: `Open Settings, then Accessibility, Spoken Content, Voices. Choose ${name} and download a voice, then reload this page.`,
  computer: `Add a ${name} voice in your system's speech settings if it offers one (Windows often does not). English works with the default voice.`,
});

/**
 * A small dismissible notice for when this device has no voice for the person's language: what still works, and how to add a voice.
 * It sits in the page, not over the controls, so it never blocks a tap. Voices load a moment after the page does, so it waits before
 * judging (a false alarm that flashes and goes would be worse than none). "Got it" hides it for this visit.
 */
export function VoiceToast({ lang, nativeName, kind, hasVoice }: { lang: LangCode; nativeName: string; kind: string; hasVoice: (lang: LangCode) => boolean }) {
  const key = `kaabil.voice-toast.${lang}`;
  const [settled, setSettled] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try { return window.sessionStorage.getItem(key) === '1'; } catch { return false; }
  });
  const [, again] = useState(0);

  useEffect(() => {
    setSettled(false);
    const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
    const onVoices = () => again((n) => n + 1); // the list of voices arrived: look again
    synth?.addEventListener?.('voiceschanged', onVoices);
    const wait = setTimeout(() => setSettled(true), 2500);
    return () => {
      clearTimeout(wait);
      synth?.removeEventListener?.('voiceschanged', onVoices);
    };
  }, [lang]);

  if (kind !== 'web-speech' || !settled || dismissed || hasVoice(lang)) return null;

  const dismiss = () => {
    setDismissed(true);
    try { window.sessionStorage.setItem(key, '1'); } catch { /* private mode: it stays hidden until the page reloads */ }
  };

  return (
    <aside className="voice-toast" role="status" aria-live="polite" aria-label="No voice on this device">
      <div className="voice-toast-head">
        <p><b>No {nativeName} voice on this device</b></p>
        <button type="button" className="voice-toast-close" onClick={dismiss}>Got it</button>
      </div>
      <p className="small">The words stay on the screen, and the buttons and typing still work. To hear Kaabil in {nativeName}:</p>
      <p className="small voice-steps">{steps(nativeName)[platform()]}</p>
      <p className="small muted">Menu names differ between phones and system versions. <a href="/voice-check">See what this device can speak</a></p>
    </aside>
  );
}
