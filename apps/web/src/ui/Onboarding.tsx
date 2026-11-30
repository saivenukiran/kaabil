import { useState } from 'react';
import { isValidTime, LANGUAGES, type LangCode, type ParsedMedicine, parseMedicineLine, removeMedicine, saveMedicine, setConsent, setLang, setPerson } from '@kaabil/core';
import { update, useAppState } from '../store';
import { NEED_TEXT, NEEDS, toggleNeed, updateExtras, useExtras } from '../extras';
import { Btn, Mascot, Switch } from './parts';
import { DictateInput } from './Dictate';
import { StripSoon } from './StripSoon';

const STEPS = ['Who is setting up', 'About the person', 'What is hard', 'Medicines'];
/** Tap one to fill the box: a real medicine line is never pre-filled for someone who has no such medicine. */
const EXAMPLES = ['Metformin 500, 1-0-1', 'Amlodipine 5, 0-0-1', 'Aspirin 75, OD'];

/** First run, for the family member: four short steps, then the person's screen. */
export function Onboarding({ done, openAccount }: { done: () => void; openAccount: () => void }) {
  const state = useAppState();
  const extras = useExtras();
  const [step, setStep] = useState(0);
  const [helping, setHelping] = useState(true);
  const [line, setLine] = useState('');
  const [draft, setDraft] = useState<ParsedMedicine | null>(null);
  const [error, setError] = useState('');
  const name = state.person.name || 'the person';
  const named = state.person.name.trim().length > 0;

  const read = () => {
    const r = parseMedicineLine(line);
    if (r.ok) {
      setDraft(r.value);
      setError('');
    } else {
      setDraft(null);
      setError(r.error);
    }
  };
  /** Save the medicine that was just read and clear the box, so another one can be added. */
  const addAnother = () => {
    if (!draft || !draft.times.every(isValidTime)) return;
    update((s) => saveMedicine(s, draft));
    setDraft(null);
    setLine('');
    setError('');
  };
  const finish = (next: () => void = done) => {
    if (draft && draft.times.every(isValidTime)) update((s) => saveMedicine(s, draft));
    updateExtras((e) => ({ ...e, onboarded: true, role: helping ? 'caregiver' : 'self' }));
    next();
  };

  return (
    <section className="onboard" aria-label="Setup">
      <div>
        <p className="eyebrow">Step {step + 1} of 4 · {STEPS[step]}</p>
        <div className="stepper" aria-hidden="true">{STEPS.map((s, i) => <i key={s} className={i <= step ? 'on' : ''} />)}</div>
      </div>

      <div key={step} className="step-in">
      {step === 0 && (
        <>
          <div className="bubble"><Mascot size={88} /><p>Hello, I'm Kaabil. Let's set things up together. It takes about 5 minutes.</p></div>
          <h2 className="title">Who is setting up Kaabil?</h2>
          <button type="button" className="choice" aria-pressed={helping} onClick={() => setHelping(true)}>
            <span><b>I'm helping someone</b><span>A family member, friend or caregiver can help</span></span><span className="mark" aria-hidden="true">{helping ? '✓' : ''}</span>
          </button>
          <button type="button" className="choice" aria-pressed={!helping} onClick={() => setHelping(false)}>
            <span><b>I'm setting it up for myself</b><span>Kaabil reads every step aloud and you can answer by voice</span></span><span className="mark" aria-hidden="true">{!helping ? '✓' : ''}</span>
          </button>
          {helping && <div className="card soft"><p className="eyebrow">Best done together</p><p><b>Set up together.</b> Include the person in decisions about their care. You can stop and finish later.</p></div>}
        </>
      )}

      {step === 1 && (
        <>
          <h2 className="title">Who is Kaabil for?</h2>
          <label>Name <span className="muted">(shown to the family, required)</span><DictateInput value={state.person.name} onChange={(e) => update((s) => setPerson(s, { name: e.target.value }))} onText={(v) => update((s) => setPerson(s, { name: v }))} autoComplete="off" aria-required="true" /></label>
          {!named && <p className="small muted" role="status">Add a name to go on. Kaabil needs it to make the care group and to speak to the person.</p>}
          <label>How Kaabil should address the person <span className="muted">(used in every spoken sentence)</span><DictateInput lang={state.lang} value={state.person.address} onChange={(e) => update((s) => setPerson(s, { address: e.target.value }))} onText={(v) => update((s) => setPerson(s, { address: v }))} autoComplete="off" /></label>
          <label htmlFor="ob-lang">Language</label>
          <select id="ob-lang" value={state.lang} onChange={(e) => update((s) => setLang(s, e.target.value as LangCode))}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.nativeName} · {l.name}{l.review === 'draft' ? ' (draft)' : ''}</option>)}
          </select>
        </>
      )}

      {step === 2 && (
        <>
          <h2 className="title">What is hard for {name}?</h2>
          <p className="muted small">Pick any. Only the family sees this. The person's screen adapts to these choices.</p>
          {NEEDS.map((n) => {
            const on = extras.needs.includes(n);
            return (
              <button key={n} type="button" className="choice" role="checkbox" aria-checked={on} onClick={() => updateExtras((e) => toggleNeed(e, n))}>
                <span><b>{NEED_TEXT[n].title}</b><span>{NEED_TEXT[n].hint}</span></span><span className="mark" aria-hidden="true">{on ? '✓' : ''}</span>
              </button>
            );
          })}
        </>
      )}

      {step === 3 && (
        <>
          <h2 className="title">{name}'s medicines</h2>
          <p className="muted small">Add each medicine the way the doctor wrote it. You can add more any time, and {name} can add one from their own screen too.</p>
          <label htmlFor="ob-med">Type it, or tap the microphone and say it</label>
          <div className="typed"><DictateInput id="ob-med" value={line} placeholder="Metformin 500, 1-0-1" onChange={(e) => setLine(e.target.value)} onText={(v) => setLine(v)} onKeyDown={(e) => e.key === 'Enter' && read()} autoComplete="off" /><button type="button" onClick={read}>Read it</button></div>
          <div className="chips" role="group" aria-label="Examples">
            {EXAMPLES.map((ex) => <button key={ex} type="button" className="chip" onClick={() => { setLine(ex); setDraft(null); setError(''); }}>{ex}</button>)}
          </div>
          {error && <p className="notice" role="alert">{error}</p>}
          {draft && (
            <div className="draft">
              <p className="eyebrow">Kaabil understood</p>
              <p className="title" style={{ fontSize: 22 }}>{draft.name} {draft.strength} · {draft.times.length} a day</p>
              <div className="row" style={{ marginTop: 8 }}>
                {draft.times.map((t, i) => <input key={i} type="time" aria-label={`Dose ${i + 1} time`} value={t} style={{ flex: '1 1 120px' }} onChange={(e) => setDraft({ ...draft, times: draft.times.map((x, j) => (j === i ? e.target.value : x)) })} />)}
              </div>
              <div className="btn-row" style={{ marginTop: 10 }}>
                <Btn tone="outline" label="Add this medicine" sub="Then add another" onClick={addAnother} disabled={!draft.times.every(isValidTime)} />
              </div>
            </div>
          )}
          {state.medicines.length > 0 && (
            <div className="card" aria-label="Medicines added">
              <p className="lbl">Added so far</p>
              <ul className="plain">
                {state.medicines.map((m) => (
                  <li key={m.id} className="med-saved"><span><b>{m.name} {m.strength}</b> <span className="muted small">{m.times.join(', ')}</span></span><button type="button" className="mini danger" onClick={() => update((s) => removeMedicine(s, m.id))}>Remove</button></li>
                ))}
              </ul>
            </div>
          )}
          <StripSoon />
          <div className="card soft share">
            <p className="lbl">Want your family to see this?</p>
            <p className="small">Kaabil works on this browser without an account. Create an account or sign in to share it with your family, pair the person's phone and get every feature. What you set up here comes with you.</p>
            <Btn tone="outline" label="Create an account or sign in" sub="Saves this setup first" onClick={() => finish(openAccount)} disabled={!!draft && !draft.times.every(isValidTime)} />
          </div>
          <div className="card">
            <p className="lbl">Tell the family when</p>
            <Switch title="A dose is missed" checked={state.consent.missedDose} onChange={(v) => update((s) => setConsent(s, { missedDose: v }))} />
            <Switch title="An emergency phrase is heard" checked={state.consent.emergency} onChange={(v) => update((s) => setConsent(s, { emergency: v }))} />
          </div>
        </>
      )}

      </div>

      {/* Sticky like the answer dock, so Next is never hidden under the tab bar on a phone (PR #33 UI-19). */}
      <div className="dock" style={{ marginTop: 8 }}><div className="btn-row">
        {step > 0 && <Btn tone="outline" label="Back" onClick={() => setStep(step - 1)} />}
        {step < 3 ? (
          <Btn tone="ink" label="Next" sub={step === 1 && !named ? 'Add a name first' : STEPS[step + 1]} onClick={() => setStep(step + 1)} disabled={step === 1 && !named} />
        ) : (
          <Btn tone="ink" label="Save and finish" sub={draft ? 'Saves the medicine above' : 'You can add medicines later'} onClick={() => finish()} disabled={!!draft && !draft.times.every(isValidTime)} />
        )}
      </div></div>
      <button type="button" className="link-button" onClick={() => { updateExtras((e) => ({ ...e, onboarded: true, role: helping ? 'caregiver' : 'self' })); done(); }}>Skip setup for now</button>
    </section>
  );
}
