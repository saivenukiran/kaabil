import { useState } from 'react';
import { isValidTime, LANGUAGES, type LangCode, type ParsedMedicine, parseMedicineLine, saveMedicine, setConsent, setLang, setPerson } from '@kaabil/core';
import { update, useAppState } from '../store';
import { NEED_TEXT, NEEDS, toggleNeed, updateExtras, useExtras } from '../extras';
import { Btn, Mascot, Switch } from './parts';

const STEPS = ['Who is setting up', 'About the person', 'What is hard', 'Medicines'];

/** First run, for the family member: four short steps, then the person's screen. */
export function Onboarding({ done }: { done: () => void }) {
  const state = useAppState();
  const extras = useExtras();
  const [step, setStep] = useState(0);
  const [helping, setHelping] = useState(true);
  const [line, setLine] = useState('Metformin 500, 1-0-1');
  const [draft, setDraft] = useState<ParsedMedicine | null>(null);
  const [error, setError] = useState('');
  const name = state.person.name || 'the person';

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
  const finish = () => {
    if (draft && draft.times.every(isValidTime)) update((s) => saveMedicine(s, draft));
    updateExtras((e) => ({ ...e, onboarded: true }));
    done();
  };

  return (
    <section className="onboard" aria-label="Setup">
      <div>
        <p className="eyebrow">Step {step + 1} of 4 · {STEPS[step]}</p>
        <div className="stepper" aria-hidden="true">{STEPS.map((s, i) => <i key={s} className={i <= step ? 'on' : ''} />)}</div>
      </div>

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
          <label>Name <span className="muted">(shown to the family)</span><input value={state.person.name} onChange={(e) => update((s) => setPerson(s, { name: e.target.value }))} /></label>
          <label>How Kaabil should address the person <span className="muted">(used in every spoken sentence)</span><input lang={state.lang} value={state.person.address} onChange={(e) => update((s) => setPerson(s, { address: e.target.value }))} /></label>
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
          <label htmlFor="ob-med">Type or dictate</label>
          <div className="typed"><input id="ob-med" value={line} onChange={(e) => setLine(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && read()} /><button type="button" onClick={read}>Read it</button></div>
          {error && <p className="notice" role="alert">{error}</p>}
          {draft && (
            <div className="draft">
              <p className="eyebrow">Kaabil understood</p>
              <p className="title" style={{ fontSize: 22 }}>{draft.name} {draft.strength} · {draft.times.length} a day</p>
              <div className="row" style={{ marginTop: 8 }}>
                {draft.times.map((t, i) => <input key={i} type="time" aria-label={`Dose ${i + 1} time`} value={t} style={{ flex: '1 1 120px' }} onChange={(e) => setDraft({ ...draft, times: draft.times.map((x, j) => (j === i ? e.target.value : x)) })} />)}
              </div>
            </div>
          )}
          {state.medicines.length > 0 && <p className="small muted">Already saved: {state.medicines.map((m) => `${m.name} ${m.strength}`).join(', ')}</p>}
          <div className="card">
            <p className="lbl">Tell the family when</p>
            <Switch title="A dose is missed" checked={state.consent.missedDose} onChange={(v) => update((s) => setConsent(s, { missedDose: v }))} />
            <Switch title="An emergency phrase is heard" checked={state.consent.emergency} onChange={(v) => update((s) => setConsent(s, { emergency: v }))} />
          </div>
        </>
      )}

      {/* Sticky like the answer dock, so Next is never hidden under the tab bar on a phone (PR #33 UI-19). */}
      <div className="dock" style={{ marginTop: 8 }}><div className="btn-row">
        {step > 0 && <Btn tone="outline" label="Back" onClick={() => setStep(step - 1)} />}
        {step < 3 ? (
          <Btn tone="ink" label="Next" sub={STEPS[step + 1]} onClick={() => setStep(step + 1)} />
        ) : (
          <Btn tone="ink" label="Save and finish" sub={draft ? 'Saves the medicine above' : 'You can add medicines later'} onClick={finish} disabled={!!draft && !draft.times.every(isValidTime)} />
        )}
      </div></div>
      <button type="button" className="link-button" onClick={() => { updateExtras((e) => ({ ...e, onboarded: true })); done(); }}>Skip setup for now</button>
    </section>
  );
}
