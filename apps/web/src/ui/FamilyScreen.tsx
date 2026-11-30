import { useState } from 'react';
import { DictateInput } from './Dictate';
import { MessagesPanel } from './MessagesPanel';
import { EverydayPanel } from './EverydayPanel';
import { StartChecklist } from './StartChecklist';
import { FamilySubNav } from './SubNav';
import { StripSoon } from './StripSoon';
import { acknowledge, type AlertKind, type AppState, atTimeOfDay, fmtTime, isValidTime, jumpTo, type ParsedMedicine, parseMedicineLine, removeMedicine, saveMedicine, setPerson, slotId } from '@kaabil/core';
import { update, useAppState } from '../store';
import * as cloud from '../cloud';
import { NEED_TEXT, useExtras } from '../extras';
import { Btn } from './parts';

const ALERT_TEXT: Record<AlertKind, { eyebrow: string; title: string }> = {
  missed_dose: { eyebrow: 'Missed dose', title: 'No answer after two reminders' },
  double_dose: { eyebrow: 'Double dose flagged', title: 'Claimed again, not logged' },
  emergency: { eyebrow: 'Emergency', title: 'Emergency phrase or SOS' },
  medicine_added: { eyebrow: 'Medicine added', title: 'Added or changed from the person\x27s own phone' },
};

/** "Savitri added Aspirin 75": the medicine is looked up in the plan; if the family has removed it since, the generic words stay. */
function addedTitle(state: AppState, medicineId: string | undefined, who: string): string {
  const m = state.medicines.find((x) => x.id === medicineId);
  return m ? `${who} added or changed ${m.name} ${m.strength}` : ALERT_TEXT.medicine_added.title;
}

type Slot = { word: string; tone: 'ok' | 'danger' | '' };

function slotStatus(state: AppState, medId: string, hhmm: string): Slot {
  const id = slotId(medId, state.clockMs, hhmm);
  const dose = state.doses.find((d) => d.slotId === id);
  if (dose) return { word: `Taken ${fmtTime(dose.atMs)} · ${dose.via}`, tone: 'ok' };
  if (atTimeOfDay(state.clockMs, hhmm) > state.clockMs) return { word: 'Upcoming', tone: '' };
  if (state.session?.slotId === id) {
    if (state.session.phase === 'escalated') return { word: 'Missed · family told', tone: 'danger' };
    return { word: `Reminding · ${state.session.phase}`, tone: '' };
  }
  return state.handled.includes(id) ? { word: 'No answer', tone: 'danger' } : { word: 'Due', tone: '' };
}

const DAY = 24 * 60 * 60 * 1000;
const WEEKDAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });

/** The last 7 days for one medicine: ✓ taken, ✕ reminded with no dose, – nothing recorded. */
function Week({ state }: { state: AppState }) {
  const days = Array.from({ length: 7 }, (_, i) => state.clockMs - (6 - i) * DAY);
  return (
    <div className="card">
      {state.medicines.map((m) => (
        <div key={m.id} style={{ marginBottom: 8 }}>
          <p className="lbl" style={{ marginBottom: 6 }}>{m.name} {m.strength}</p>
          <div className="week">
            <span />
            {days.map((d, i) => <span key={d} className="h">{i === 6 ? 'Today' : WEEKDAY.format(d)}</span>)}
            {m.times.map((t) => [
              <span key={`${t}l`}>{t}</span>,
              ...days.map((d) => {
                const id = slotId(m.id, d, t);
                const taken = state.doses.some((x) => x.slotId === id);
                const missed = !taken && state.handled.includes(id) && state.session?.slotId !== id;
                return <span key={`${t}${d}`} className={`d ${taken ? 't' : missed ? 'm' : 'n'}`} aria-label={taken ? 'Taken' : missed ? 'Missed' : 'Nothing recorded'}>{taken ? '✓' : missed ? '✕' : '–'}</span>;
              }),
            ])}
          </div>
        </div>
      ))}
      <p className="small muted">✓ Taken · ✕ Reminded, not taken · – Nothing recorded</p>
    </div>
  );
}

function Setup({ state }: { state: AppState }) {
  const online = !!cloud.getCloud().group;
  const [line, setLine] = useState('');
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<ParsedMedicine | null>(null);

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
  const timesValid = draft?.times.every(isValidTime) ?? false;

  return (
    <div className="card" id="medicines">
      <h3>Medicines</h3>
      <p className="small muted">Add a medicine by typing it, or tap the microphone and say it. {state.person.name || 'The person'} can add one from their own screen too, and it shows up here.</p>
      <div className="row">
        <label>Name <DictateInput value={state.person.name} autoComplete="off" onChange={(e) => (online ? cloud.updateGroup({ personName: e.target.value }) : update((s) => setPerson(s, { name: e.target.value })))} onText={(v) => (online ? cloud.updateGroup({ personName: v }) : update((s) => setPerson(s, { name: v })))} /></label>
        <label>How Kaabil addresses the person <DictateInput value={state.person.address} lang={state.lang} autoComplete="off" onChange={(e) => (online ? cloud.updateGroup({ address: e.target.value }) : update((s) => setPerson(s, { address: e.target.value })))} onText={(v) => (online ? cloud.updateGroup({ address: v }) : update((s) => setPerson(s, { address: v })))} /></label>
      </div>
      <label htmlFor="med">Add a medicine: type it, or tap the microphone and say it (for example “Metformin 500, 1-0-1”)</label>
      <div className="typed">
        <DictateInput id="med" value={line} maxLength={120} autoComplete="off" onChange={(e) => setLine(e.target.value)} onText={(v) => setLine(v)} onKeyDown={(e) => e.key === 'Enter' && read()} placeholder="Metformin 500, 1-0-1" />
        <button type="button" onClick={read}>Read it</button>
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      {draft && (
        <div className="draft">
          <p className="eyebrow">Kaabil understood</p>
          <p className="title" style={{ fontSize: 22 }}>{draft.name} {draft.strength} · {draft.times.length} a day</p>
          <p className="small muted">Confirm the exact times. Changes apply from the next dose.</p>
          <div className="row" style={{ margin: '8px 0' }}>
            {draft.times.map((t, i) => (
              <input key={i} type="time" aria-label={`Dose ${i + 1} time`} value={t} style={{ flex: '1 1 120px' }}
                onChange={(e) => setDraft({ ...draft, times: draft.times.map((x, j) => (j === i ? e.target.value : x)) })} />
            ))}
          </div>
          <Btn tone="ink" label="Confirm and save" disabled={!timesValid} onClick={() => { if (online) void cloud.addMedicine(draft); else update((s) => saveMedicine(s, draft)); setDraft(null); setLine(''); }} />
        </div>
      )}
      <ul className="plain" style={{ marginTop: 8 }}>
        {state.medicines.map((m) => (
          <li key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span><b>{m.name} {m.strength}</b><br /><span className="small muted">{m.times.join(' · ')}</span></span>
            <button type="button" className="mini danger" onClick={() => (online ? void cloud.removeMedicine(m.id) : update((s) => removeMedicine(s, m.id)))}>Remove</button>
          </li>
        ))}
        {state.medicines.length === 0 && <li className="muted">No medicines yet.</li>}
      </ul>
      <StripSoon />
    </div>
  );
}

export function FamilyScreen({ part = '', openPerson, openSettings, openVoice, openAccount, openReport }: { part?: string; openPerson?: () => void; openSettings?: () => void; openVoice?: () => void; openAccount?: () => void; openReport?: () => void }) {
  const local = useAppState();
  const link = cloud.useCloud();
  const view = cloud.familyView(link);
  const state = view ?? local;
  const ack = (id: string) => (view ? void cloud.acknowledgeAlert(id) : update((s) => acknowledge(s, id)));
  // A viewer only reads (docs/fsd/09); the server refuses their changes too.
  const readOnly = link.group?.role === 'viewer';
  const extras = useExtras();
  const name = state.person.name || 'Person';
  const slots = state.medicines.flatMap((m) => m.times.map((t) => ({ m, t, s: slotStatus(state, m.id, t) })));
  const answered = slots.filter((x) => x.s.tone === 'ok').length;
  const due = slots.filter((x) => atTimeOfDay(state.clockMs, x.t) <= state.clockMs).length;
  const openAlerts = state.alerts.filter((a) => !a.acknowledged);
  const next = slots.find((x) => atTimeOfDay(state.clockMs, x.t) > state.clockMs);

  return (
    <section className="family" aria-label="Family dashboard" data-sub={part}>
      <div className="dash-head">
        <div style={{ flex: 1 }}>
          <p className="eyebrow">{state.person.name ? `${name} · today` : 'Today'}</p>
          <h2 className="title">{state.person.name ? `${name}'s day` : 'Today\'s doses'}</h2>
        </div>
        {openSettings && <button type="button" className="mini" onClick={openSettings}>Settings</button>}
      </div>
      <p className={`small ${view ? 'ok' : 'muted'}`} style={{ margin: '0 0 12px' }} role="status">
        {view
          ? `${cloud.liveWords(link.live)} · ${link.group!.devices.length === 1 ? '1 phone' : `${link.group!.devices.length} phones`} paired`
          : 'Saved on this browser only. Sign in to share it with the family.'}{' '}
        {openAccount && <button type="button" className="link-button" onClick={openAccount}>{view ? 'Account' : 'Sign in'}</button>}
      </p>
      {link.error && <p className="notice" role="alert">{link.error}</p>}

      <FamilySubNav part={part} />

      <div data-part="today"><StartChecklist state={state} link={link} /></div>

      <div className="stats" data-part="today">
        <div className="stat"><span>Today</span><b>{answered} of {slots.length}</b><span>{due > answered ? `${due - answered} not answered` : 'answered'}</span></div>
        <div className="stat"><span>Next</span><b>{next ? next.t : '—'}</b><span>{next ? next.m.name : 'none left today'}</span></div>
        <div className={`stat ${openAlerts.length ? 'alert' : ''}`}><span>Alerts</span><b>{openAlerts.length ? `${openAlerts.length} new` : 'None'}</b><span>{openAlerts[0] ? ALERT_TEXT[openAlerts[0].kind].eyebrow.toLowerCase() : 'all seen'}</span></div>
      </div>

      <div className="family-grid">
        <div>
          <div data-part="today">
          <div className="section-head"><p className="lbl">Doses today</p></div>
          {slots.length === 0 && <div className="card muted">No doses scheduled today. Add a medicine below.</div>}
          {slots.map(({ m, t, s }) => (
            <div key={`${m.id}${t}`} className="dose-row">
              <span><b>{m.name} {m.strength}</b><span className="small muted">{t}</span></span>
              <span className={`chip ${s.tone}`}>{s.word}</span>
            </div>
          ))}
          {slots.length > 0 && answered === slots.length && <p className="small ok" style={{ margin: '4px 0 8px' }}>All of today's doses are answered.</p>}

          <div className="section-head">
            <p className="lbl">Alerts {openAlerts.length > 0 && <span className="badge">{openAlerts.length} new</span>}</p>
            {!readOnly && openAlerts.length > 1 && <button type="button" className="mini" onClick={() => openAlerts.forEach((a) => ack(a.id))}>Acknowledge all</button>}
          </div>
          {state.alerts.length === 0 && <div className="card muted">No alerts.</div>}
          {[...state.alerts].reverse().map((a) => (
            <div key={a.id} className={`alert-item ${a.acknowledged ? 'done' : ''}`}>
              <p className="eyebrow">{ALERT_TEXT[a.kind].eyebrow} · {fmtTime(a.atMs)}{a.acknowledged ? ' · acknowledged' : ''}</p>
              <b>{a.kind === 'medicine_added' ? addedTitle(state, a.medicineId, name) : ALERT_TEXT[a.kind].title}</b>
              <p className="small muted">In-app: {a.delivery.inApp} · Push: {a.delivery.push}</p>
              {!a.acknowledged && !readOnly && <div style={{ marginTop: 8 }}><button type="button" className="mini" onClick={() => ack(a.id)}>Acknowledge</button></div>}
            </div>
          ))}

          </div>

          <div data-part="week" id="week">
          <div className="section-head"><p className="lbl">Today, what happened</p></div>
          <div className="card">
            {state.transcripts.slice(-10).map((t, i) => (
              <div key={i} className="event"><b>{fmtTime(t.atMs)}</b><span><span className="muted">{t.who === 'person' ? name : 'Kaabil'}:</span> {t.text}</span></div>
            ))}
            {state.transcripts.length === 0 && <p className="muted small">{view ? 'What the person says stays on their phone. Doses and alerts come here.' : 'Nothing yet. Text only; audio is never stored.'}</p>}
          </div>
          </div>
        </div>

        <div>
          <div id="messages" data-part="messages"><MessagesPanel side="family" other={name} /></div>

          <div data-part="everyday"><EverydayPanel name={name} /></div>

          <div data-part="week">
          <div className="section-head"><p className="lbl">Last 7 days</p>{openReport && <button type="button" className="mini" onClick={openReport}>Weekly report</button>}</div>
          {state.medicines.length > 0 ? <Week state={state} /> : <div className="card muted">No medicines yet.</div>}

          <div className="section-head">
            <p className="lbl">{name}'s screen is set for</p>
            {openSettings && <button type="button" className="mini" onClick={openSettings}>Change</button>}
          </div>
          <div className="card">
            <div className="you-can-say" style={{ marginTop: 0 }}>
              {extras.needs.length === 0 && <span className="muted small">Nothing ticked: the standard screen.</span>}
              {extras.needs.map((n) => <span key={n} className="chip">{NEED_TEXT[n].title}</span>)}
            </div>
          </div>
          </div>

          <div data-part="today">
          <div className="section-head"><p className="lbl">Do next</p></div>
          <div className="tiles">
            {view
              ? !readOnly && link.group!.devices.length > 0 && <button type="button" className="tile" onClick={() => void cloud.remindHerNow()}><b>Test a reminder</b><span>The person’s phone reminds them now</span></button>
              : next && <button type="button" className="tile" onClick={() => { update((s) => jumpTo(s, next.t)); openPerson?.(); }}><b>Test a reminder</b><span>Jump to {next.t} and see the person’s screen</span></button>}
            {openSettings && <button type="button" className="tile" onClick={openSettings}><b>Emergency card</b><span>{extras.card.bloodGroup ? 'Filled in' : 'Blood group missing'}</span></button>}
            {openVoice && <button type="button" className="tile" onClick={openVoice}><b>Voice check</b><span>Hear what the person hears</span></button>}
            {!readOnly && <a className="tile" href="/family/medicines" style={{ color: 'inherit', textDecoration: 'none' }}><b>+ Add a medicine</b><span>Type it the way the doctor wrote it</span></a>}
            {!readOnly && <a className="tile" href="/family/everyday" style={{ color: 'inherit', textDecoration: 'none' }}><b>+ Add a reminder</b><span>A walk, water, an appointment</span></a>}
          </div>
          </div>

          <div data-part="medicines">
          {readOnly
            ? <p className="card muted" style={{ marginTop: 16 }}>You can see this care group but not change it. Its owner can make you a member.</p>
            : <div style={{ marginTop: 16 }}><Setup state={state} /></div>}
          </div>
        </div>
      </div>
    </section>
  );
}
