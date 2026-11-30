/**
 * What the person sees beyond medicines (Doop M28 and M29): home tiles, the reminder that is due now, "My day", and "How I feel today".
 * Plain words, big buttons, one thing at a time. Nothing here is a dose: Done and Not today save an answer the family can see,
 * and neither raises an alert. "How I feel" only passes on what the person chooses to say; Kaabil gives no advice about it.
 */
import { useState } from 'react';
import { dueNow, nextSlot, todayPlan, type ReminderKind, type ReminderSlot } from '@kaabil/core';
import { telHref, useExtras } from '../extras';
import { useThread } from '../messages';
import { useReminders } from '../reminders';
import { useAppState } from '../store';
import { Btn } from './parts';

const ICON: Record<ReminderKind, string> = {
  walk: 'M13 4a1.5 1.5 0 1 0 0 .01M9 21l2-6-2-2 1-5 3 2 3 1M11 15l3 2v4M10 8L7 10',
  water: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  meal: 'M7 3v8a2 2 0 0 0 2 2v8M11 3v8M7 7h4M17 21V3c-2 1-3 4-3 8h3',
  appointment: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  other: 'M12 4a6 6 0 0 0-6 6c0 5-2 6-2 6h16s-2-1-2-6a6 6 0 0 0-6-6zM10 20a2 2 0 0 0 4 0',
};

/** A small drawing for each kind of reminder. Decoration only: the title says what it is. */
export function KindIcon({ kind }: { kind: ReminderKind }) {
  return (
    <span className="kind-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={ICON[kind]} />
      </svg>
    </span>
  );
}

const WORD: Record<ReminderSlot['status'], string> = { done: '✓ Done', skipped: '– Not today', due: '● Now', later: '○ Later', missed: '– Not done' };

/** Done and Not today for one slot. Nothing is sent to the family as an alert. */
function Answer({ slot, mark }: { slot: ReminderSlot; mark: (s: ReminderSlot, status: 'done' | 'skipped') => Promise<void> }) {
  return (
    <div className="btn-row" role="group" aria-label={`Answer: ${slot.title}`}>
      <Btn tone="ink" label="Done" sub="Family sees it" onClick={() => void mark(slot, 'done')} />
      <Btn tone="outline" label="Not today" sub="No alert is sent" onClick={() => void mark(slot, 'skipped')} />
    </div>
  );
}

/** The reminder whose time has come (Doop M29). Shown at the top of the person's home until it is answered; nothing when none is due. */
export function ReminderCard() {
  const b = useReminders('person');
  const due = dueNow(b.slots);
  if (!due) return null;
  return (
    <section className="reminder-card card" aria-label="Reminder" role="status">
      <p className="eyebrow">Reminder · {due.time}</p>
      <div className="reminder-main">
        <KindIcon kind={due.kind} />
        <div>
          <h2 className="title">{due.title}</h2>
          {due.note && <p className="muted">{due.note}</p>}
          <p className="small muted">From your family</p>
        </div>
      </div>
      <Answer slot={due} mark={b.mark} />
    </section>
  );
}

const dayLine = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
const clock = (ms: number) => new Date(ms).toTimeString().slice(0, 5);

/** The home tiles (Doop M28). On a phone only: a wide screen shows the same things on the page itself. */
export function PersonTiles() {
  const state = useAppState();
  const extras = useExtras();
  const b = useReminders('person');
  const first = extras.contacts[0];
  const unread = useThread('person').unread;
  // The next thing today, from the medicine plan and the everyday reminders together.
  const upcoming = [
    ...todayPlan(state).filter((p) => p.status === 'none' || p.status === 'upcoming').map((p) => ({ time: p.time, label: p.name })),
    ...b.slots.filter((s) => s.status === 'later').map((s) => ({ time: s.time, label: s.title })),
  ].sort((x, y) => x.time.localeCompare(y.time))[0];
  const dueCount = b.slots.filter((s) => s.status === 'due').length;
  const later = nextSlot(b.slots);
  return (
    <section className="home-tiles" aria-label="Everyday">
      <p className="home-greet"><b>{dayLine(b.nowMs)}</b><span>{clock(b.nowMs)}{upcoming ? ` · next: ${upcoming.label} at ${upcoming.time}` : ''}</span></p>
      <nav className="home-grid" aria-label="Everyday actions">
        {first ? (
          <a className="home-tile" href={telHref(first.phone)}>
            <Glyph d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
            <b>Call {first.name.split(' ')[0]}</b>
            <small>{first.relation ? `${first.relation} · ` : ''}opens the dialler</small>
          </a>
        ) : (
          <div className="home-tile off" aria-disabled="true">
            <Glyph d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
            <b>Call family</b>
            <small>No contact added yet</small>
          </div>
        )}
        <a className="home-tile" href="/person/messages">
          <Glyph d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <b>Tell the family{unread > 0 && <span className="tab-badge inline">{unread}</span>}</b>
          <small>Say it or type it</small>
        </a>
        <a className="home-tile" href="/person/feeling">
          <Glyph d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
          <b>How I feel today</b>
          <small>Tell your family</small>
        </a>
        <a className="home-tile" href="/person/day">
          <Glyph d="M3 4h18v18H3zM3 10h18M8 2v4M16 2v4" />
          <b>My day</b>
          <small>{dueCount > 0 ? `${dueCount} to answer now` : later ? `${later.title} at ${later.time}` : 'Doses and reminders'}</small>
        </a>
        <a className="home-tile wide" href="/person/medicines">
          <Glyph d="M10.5 20.5l-7-7a4.9 4.9 0 0 1 7-7l7 7a4.9 4.9 0 0 1-7 7zM8.5 8.5l7 7" />
          <b>My medicines</b>
          <small>See them, or add one</small>
        </a>
      </nav>
    </section>
  );
}

function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** "My day": today's doses and everyday reminders in one list, each with where it stands. */
export function PersonDay() {
  const state = useAppState();
  const b = useReminders('person');
  const plan = todayPlan(state);
  const DOSE: Record<string, string> = { taken: '✓ Taken', missed: '– Not taken', upcoming: '○ Later', none: '○ Due' };
  return (
    <section className="card person-day" aria-label="My day">
      <p className="eyebrow">{dayLine(b.nowMs)}</p>
      {plan.length > 0 && (
        <ul className="plan-list day-doses" aria-label="Today's doses">
          {plan.map((p) => (
            <li key={`${p.medicineId}${p.time}`} className={`plan-item ${p.status}`}>
              <b>{p.time}</b>
              <span>{p.name} {p.strength}</span>
              <span className="plan-state">{DOSE[p.status]}</span>
            </li>
          ))}
        </ul>
      )}
      <h3>Reminders</h3>
      {b.slots.length === 0 ? (
        <p className="muted">Nothing else planned today.</p>
      ) : (
        <ul className="day-list">
          {b.slots.map((s) => (
            <li key={`${s.reminderId}${s.time}`} className={`day-item ${s.status}`}>
              <div className="day-row">
                <KindIcon kind={s.kind} />
                <span><b>{s.time} · {s.title}</b>{s.note && <small>{s.note}</small>}</span>
                <span className="plan-state">{WORD[s.status]}</span>
              </div>
              {s.status === 'due' && <Answer slot={s} mark={b.mark} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const FEELINGS = [
  { id: 'fine', label: 'I feel fine', text: 'I feel fine today.' },
  { id: 'unwell', label: 'I am not feeling well', text: 'I am not feeling well today.' },
  { id: 'call', label: 'Please call me', text: 'Please call me.' },
];

/**
 * "How I feel today": pick one, then send it. The pick sends nothing by itself, so a slip of the finger never worries the family.
 * It goes to the family as a message, in the person's own words. Kaabil says nothing about what it means.
 */
export function PersonFeeling() {
  const t = useThread('person');
  const [pick, setPick] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const chosen = FEELINGS.find((f) => f.id === pick);
  const send = async () => {
    if (!chosen) return;
    setState('sending');
    const problem = await t.send(chosen.text);
    setError(problem ?? '');
    setState(problem ? 'idle' : 'sent');
    if (!problem) setPick('');
  };
  return (
    <section className="card person-feeling" aria-label="How I feel today">
      <h3>How do you feel today?</h3>
      <div className="feel-grid" role="radiogroup" aria-label="How I feel">
        {FEELINGS.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={pick === f.id} className={`feel-opt ${pick === f.id ? 'on' : ''}`} onClick={() => { setPick(f.id); setState('idle'); setError(''); }}>
            <span aria-hidden="true">{pick === f.id ? '●' : '○'}</span> {f.label}
          </button>
        ))}
      </div>
      {chosen && <Btn tone="ink" label={state === 'sending' ? 'Sending…' : 'Send to my family'} sub={`“${chosen.text}”`} disabled={state === 'sending'} onClick={() => void send()} />}
      {state === 'sent' && <p className="notice ok-note" role="status">✓ Sent to your family</p>}
      {error && <p className="notice" role="alert">{error}</p>}
    </section>
  );
}
