import { useState } from 'react';
import { appliesOn, describeWhen, KIND_LABEL, REMINDER_KINDS, todayWord, type ReminderKind } from '@kaabil/core';
import { MAX_REMINDERS, useReminders } from '../reminders';
import { DictateInput } from './Dictate';
import { KindIcon } from './PersonEveryday';

/** Today's answer in one word, and how to draw it: green for Done, plain for the rest. "Not done" is a fact, not an alarm. */
const tone = (word: string) => (word === 'Done today' ? 'ok' : '');

/**
 * Everyday reminders (Doop M30): the small things beyond medicines. The family adds a walk, water, a meal, an appointment or a bill,
 * and sees what the person answered today. Shared with the person's phone when signed in; on this browser alone in the demo.
 * No alert comes from these: "Not today" is the person's choice.
 */
export function EverydayPanel({ name }: { name: string }) {
  const b = useReminders('family');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ReminderKind>('walk');
  const [times, setTimes] = useState(['17:00']);
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const problem = await b.add({ title, kind, times, date: date || null, note });
    setBusy(false);
    setError(problem ?? '');
    if (!problem) {
      setTitle('');
      setNote('');
      setDate('');
      setTimes(['17:00']);
    }
  };

  return (
    <section className="card everyday" aria-label="Everyday reminders">
      <div className="section-head">
        <h3>Everyday reminders</h3>
        <span className="small muted">{b.shared ? `Shared with ${name}'s phone` : 'This browser only (demo)'}</span>
      </div>
      <p className="small muted">A walk, water, a meal, an appointment, a bill. {name} answers Done or Not today, and you see it here. No alert is sent.</p>

      <ul className="ev-list" aria-label="Reminders">
        {b.reminders.length === 0 && <li className="muted ev-empty">No reminders yet. Add the first one below.</li>}
        {b.reminders.map((r) => {
          const word = appliesOn(r, b.nowMs) ? todayWord(b.slots.filter((s) => s.reminderId === r.id)) : 'Not today';
          return (
            <li key={r.id} className="ev-row">
              <KindIcon kind={r.kind} />
              <span className="ev-text">
                <b>{r.title}</b>
                <small>{describeWhen(r)}{r.note ? ` · ${r.note}` : ''}</small>
              </span>
              <span className="ev-side">
                <span className={`chip ${tone(word)}`}>{word}</span>
                {b.canEdit && <button type="button" className="mini danger" aria-label={`Remove ${r.title}`} onClick={() => void b.remove(r.id)}>Remove</button>}
              </span>
            </li>
          );
        })}
      </ul>

      {b.canEdit ? (
        b.reminders.length >= MAX_REMINDERS ? (
          <p className="notice">Up to {MAX_REMINDERS} reminders. Remove one to add another.</p>
        ) : (
          <form className="ev-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <h4>Add a reminder</h4>
            <label htmlFor="ev-title" className="small muted">What is it for?</label>
            <DictateInput id="ev-title" value={title} maxLength={60} autoComplete="off" placeholder="Evening walk" append onChange={(e) => setTitle(e.target.value)} onText={setTitle} />

            <label htmlFor="ev-kind" className="small muted">Kind</label>
            <select id="ev-kind" value={kind} onChange={(e) => setKind(e.target.value as ReminderKind)}>
              {REMINDER_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>

            <span className="small muted" id="ev-times-label">Time{times.length > 1 ? 's' : ''}</span>
            <div className="ev-times" role="group" aria-labelledby="ev-times-label">
              {times.map((t, i) => (
                <span key={i} className="ev-time">
                  <input type="time" value={t} aria-label={`Time ${i + 1}`} onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))} />
                  {times.length > 1 && <button type="button" className="mini" aria-label={`Remove time ${i + 1}`} onClick={() => setTimes(times.filter((_, j) => j !== i))}>✕</button>}
                </span>
              ))}
              {times.length < 6 && <button type="button" className="mini" onClick={() => setTimes([...times, '12:00'])}>+ Add a time</button>}
            </div>

            <label htmlFor="ev-date" className="small muted">Only on one day (optional, for an appointment)</label>
            <input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />

            <label htmlFor="ev-note" className="small muted">A short note they will see (optional)</label>
            <input id="ev-note" type="text" value={note} maxLength={120} autoComplete="off" placeholder="15 minutes, in the colony" onChange={(e) => setNote(e.target.value)} />

            {error && <p className="notice" role="alert">{error}</p>}
            <button type="submit" className="btn ink" disabled={busy}><b>{busy ? 'Saving…' : 'Add reminder'}</b></button>
          </form>
        )
      ) : (
        <p className="small muted">You can read the reminders. A viewer cannot change them.</p>
      )}
    </section>
  );
}
