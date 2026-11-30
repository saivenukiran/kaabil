import { useState } from 'react';
import { isValidTime, parseMedicineLine, saveMedicine, type ParsedMedicine } from '@kaabil/core';
import { update } from '../store';
import * as cloud from '../cloud';
import { DictateInput } from './Dictate';
import { StripSoon } from './StripSoon';

const EXAMPLES = ['Metformin 500, 1-0-1', 'Amlodipine 5, 0-0-1'];

/**
 * The person adds a medicine to their own list: say it, type it or tap an example, check the times, save. When this phone is paired the
 * server saves it and tells the family (they see it on their dashboard); otherwise it is saved on this browser only. The person
 * can add; removing a medicine and the alert switches stay with the family.
 */
export function PersonAddMedicine({ paired, startOpen = false }: { paired: boolean; startOpen?: boolean }) {
  const [line, setLine] = useState('');
  const [draft, setDraft] = useState<ParsedMedicine | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  // The panel's contents are only in the page while it is open: a closed panel holds no buttons for the accessibility audit to trip over.
  const [open, setOpen] = useState(startOpen);

  const read = () => {
    setSaved('');
    const r = parseMedicineLine(line);
    if (r.ok) {
      setDraft(r.value);
      setError('');
    } else {
      setDraft(null);
      setError(r.error);
    }
  };
  const save = async () => {
    if (!draft || !draft.times.every(isValidTime)) return;
    setBusy(true);
    try {
      if (paired) await cloud.phoneAddMedicine(draft);
      else update((s) => saveMedicine(s, draft));
      setSaved(paired ? `Added ${draft.name} ${draft.strength}. Your family can see it.` : `Added ${draft.name} ${draft.strength}.`);
      setDraft(null);
      setLine('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="add-med" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>Add a medicine</summary>
      {open && <div className="add-med-body">
        <label htmlFor="pm-line" className="small muted">Say it or type it, like “Metformin 500, 1-0-1”</label>
        <div className="med-line">
          <DictateInput id="pm-line" value={line} placeholder="Metformin 500, 1-0-1" maxLength={120} autoComplete="off" onChange={(e) => setLine(e.target.value)} onText={(v) => setLine(v)} onKeyDown={(e) => e.key === 'Enter' && read()} />
          <button type="button" onClick={read}>Read it</button>
        </div>
        <div className="chips" role="group" aria-label="Examples">
          {EXAMPLES.map((ex) => <button key={ex} type="button" className="chip" onClick={() => { setLine(ex); setDraft(null); setError(''); setSaved(''); }}>{ex}</button>)}
        </div>
        {error && <p className="notice" role="alert">{error}</p>}
        {draft && (
          <div className="draft">
            <p className="eyebrow">Kaabil understood</p>
            <p className="title" style={{ fontSize: 22 }}>{draft.name} {draft.strength} · {draft.times.length} a day</p>
            <p className="small muted">Check the times, then save.</p>
            <div className="row" style={{ margin: '8px 0' }}>
              {draft.times.map((t, i) => (
                <input key={i} type="time" aria-label={`Dose ${i + 1} time`} value={t} style={{ flex: '1 1 120px' }} onChange={(e) => setDraft({ ...draft, times: draft.times.map((x, j) => (j === i ? e.target.value : x)) })} />
              ))}
            </div>
            <button type="button" className="btn ink" disabled={busy || !draft.times.every(isValidTime)} onClick={() => void save()}><b>{busy ? 'Saving…' : 'Save'}</b><span>{paired ? 'Your family will see it' : 'Saved on this phone'}</span></button>
          </div>
        )}
        {saved && <p className="ok" role="status">{saved}</p>}
        <StripSoon />
      </div>}
    </details>
  );
}
