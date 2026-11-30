import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { createPort, type SpeechPort } from '../voice/speechPort';
import { useAppState } from '../store';

/** One port for every field, so two fields never listen at once. */
let port: SpeechPort | null = null;
const getPort = (): SpeechPort => (port ??= createPort());

const WHY: Record<string, string> = {
  timeout: 'I did not hear anything. Tap the microphone and try again.',
  denied: 'The microphone is blocked. Allow it in the browser, or type.',
  unsupported: 'Speaking is not available in this browser. Type instead.',
  cancelled: '',
  error: 'That did not work. Try again, or type.',
};

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

type Props = InputHTMLAttributes<HTMLInputElement> & {
  value: string;
  /** Gets the whole new value of the field after something was spoken. */
  onText: (next: string) => void;
  /** Add what was heard after what is already there (a list of allergies), instead of replacing it (a name). */
  append?: boolean;
};

/**
 * A text field with a microphone: tap it and say the words instead of typing them. What the speech engine hears is only
 * text put in the box; the family can read and fix it before anything is saved. Never use it for a password, an email
 * or a pairing code.
 */
export function DictateInput({ onText, append = false, ...input }: Props) {
  const { lang } = useAppState();
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState('');
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; getPort().cancel(); }, []);

  const toggle = async () => {
    if (listening) {
      getPort().cancel();
      return;
    }
    setNote('');
    setListening(true);
    const r = await getPort().listen({ lang, timeoutMs: 9000 });
    if (!alive.current) return;
    setListening(false);
    if (r.ok) {
      const heard = r.text.trim();
      if (!heard) { setNote(WHY.timeout ?? ''); return; }
      onText(append && input.value.trim() ? `${input.value.trim()} ${heard}` : heard);
      setNote(`Heard: “${heard}”`);
    } else {
      setNote(WHY[r.reason] ?? '');
    }
  };

  return (
    <>
      <span className="mic-wrap">
        <input {...input} />
        <button type="button" className="mic" data-state={listening ? 'listening' : 'idle'} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Speak instead of typing'} title={listening ? 'Listening… tap to stop' : 'Speak instead of typing'} disabled={input.disabled} onClick={() => void toggle()}>
          <MicIcon />
        </button>
      </span>
      {(listening || note) && <span className="mic-note" role="status">{listening ? 'Listening… say it now.' : note}</span>}
    </>
  );
}
