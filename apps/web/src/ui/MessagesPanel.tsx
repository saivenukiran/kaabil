import { useEffect, useRef, useState } from 'react';
import { fmtTime } from '@kaabil/core';
import { MAX_MESSAGE, useThread, type Side } from '../messages';
import { DictateInput } from './Dictate';

/** A tap sends nothing by itself: it fills the box, and the person or the family reads it and presses Send. */
const QUICK: Record<Side, string[]> = {
  person: ['I am fine', 'I took my tablet', 'Please call me', 'Come and see me'],
  family: ['Did you take your tablet?', 'I will call you soon', 'Good morning', 'Have you eaten?'],
};

const when = (at: number): string => {
  const d = new Date(at);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? fmtTime(at) : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${fmtTime(at)}`;
};

/**
 * The messages between the family and the person. Say it, type it or tap a quick reply. Shared with the other side when signed in
 * or paired; on this browser alone in the demo. `side` is who is looking.
 */
export function MessagesPanel({ side, other }: { side: Side; other: string }) {
  const t = useThread(side);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLLIElement | null>(null);
  const root = useRef<HTMLElement | null>(null);
  const shown = t.messages.slice(-8);

  // Looking at the panel is reading it: the other side sees "seen". A panel that is on the page but not shown (a phone shows one page
  // at a time) has not been looked at, so it is checked after every render, not only when the count changes.
  useEffect(() => {
    if (t.unread > 0 && document.visibilityState === 'visible' && root.current?.offsetParent !== null) t.markRead();
  });
  // Keep the newest message in view inside the list itself. scrollIntoView would move the whole page too, so opening a screen that
  // holds this panel landed halfway down it.
  useEffect(() => {
    const list = end.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
  }, [t.messages.length]);

  const send = async () => {
    setBusy(true);
    const problem = await t.send(draft);
    setBusy(false);
    setError(problem ?? '');
    if (!problem) setDraft('');
  };

  return (
    <section className="messages card" aria-label="Messages" ref={root}>
      <div className="section-head">
        <h3>Messages {t.unread > 0 && <span className="badge">{t.unread} new</span>}</h3>
        <span className="small muted">{t.shared ? `Shared with ${other}` : 'This browser only (demo)'}</span>
      </div>
      <ul className="thread" tabIndex={0} role="log" aria-live="polite" aria-label={`Messages with ${other}`}>
        {shown.length === 0 && <li className="thread-empty muted">{side === 'person' ? 'No messages yet. Say hello to your family.' : `No messages yet. Say good morning to ${other}.`}</li>}
        {shown.map((m) => (
          <li key={m.id} className={`msg ${m.from === side ? 'mine' : 'theirs'}`}>
            <span className="msg-by">{m.from === side ? 'You' : m.by}</span>
            <span className="msg-text">{m.text}</span>
            <span className="msg-meta">{when(m.at)}{m.from === side && m.read ? ' · seen' : ''}</span>
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ul>
      {t.canSend ? (
        <>
          <div className="chips" role="group" aria-label="Quick messages">
            {QUICK[side].map((q) => <button key={q} type="button" className="chip" onClick={() => { setDraft(q); setError(''); }}>{q}</button>)}
          </div>
          <label htmlFor={`msg-${side}`} className="small muted">Say it or type it</label>
          <div className="med-line">
            <DictateInput id={`msg-${side}`} value={draft} maxLength={MAX_MESSAGE} autoComplete="off" placeholder={side === 'person' ? 'A message to your family' : `A message to ${other}`} append onChange={(e) => setDraft(e.target.value)} onText={(v) => setDraft(v)} onKeyDown={(e) => e.key === 'Enter' && !busy && void send()} />
            <button type="button" disabled={busy} onClick={() => void send()}>{busy ? 'Sending…' : 'Send'}</button>
          </div>
          {error && <p className="notice" role="alert">{error}</p>}
        </>
      ) : (
        <p className="small muted">You can read the messages. A viewer cannot send one.</p>
      )}
    </section>
  );
}
