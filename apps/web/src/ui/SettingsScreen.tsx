import { deleteAllData, LANGUAGES, setConsent, setLang, type LangCode } from '@kaabil/core';
import { clearLocalReminders } from '../reminders';
import { SettingsMenu } from './SubNav';
import { update, useAppState } from '../store';
import { type Contact, NEED_TEXT, NEEDS, resetExtras, type Theme, toggleNeed, updateExtras, useExtras } from '../extras';
import { Btn, Switch } from './parts';
import { DictateInput } from './Dictate';
import * as cloud from '../cloud';

const THEMES: { id: Theme; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'contrast', label: 'Contrast' },
  { id: 'large', label: 'Large' },
];

function ContactRow({ c, i }: { c: Contact; i: number }) {
  const set = (patch: Partial<Contact>) => updateExtras((e) => ({ ...e, contacts: e.contacts.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  return (
    <div className="draft">
      <div className="row">
        <label>Name <DictateInput value={c.name} autoComplete="off" onChange={(e) => set({ name: e.target.value })} onText={(v) => set({ name: v })} /></label>
        <label>Relation <DictateInput value={c.relation} autoComplete="off" onChange={(e) => set({ relation: e.target.value })} onText={(v) => set({ relation: v })} placeholder="son, daughter…" /></label>
      </div>
      <label>Phone number <input type="tel" inputMode="tel" value={c.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="+91 98480 12345" /></label>
      <button type="button" className="link-button" onClick={() => updateExtras((e) => ({ ...e, contacts: e.contacts.filter((_, j) => j !== i) }))}>Remove contact</button>
    </div>
  );
}

export function SettingsScreen({ part = '', openFamily, openVoice, openSetup }: { part?: string; openFamily: () => void; openVoice: () => void; openSetup: () => void }) {
  const state = useAppState();
  const extras = useExtras();
  // Signed in: language and alerts are the care group's, on the server. Kept locally too.
  const g = cloud.useCloud().group;
  const lang = g?.lang ?? state.lang;
  const consent = g?.consent ?? state.consent;
  // The server refuses a viewer's changes and a member's change to the alert switches (docs/fsd/09); say so here instead of failing after a tap.
  const canEdit = !g || g.role !== 'viewer';
  const isOwner = !g || g.role === 'owner';
  const changeLang = (l: LangCode) => { update((s) => setLang(s, l)); if (g) cloud.updateGroup({ lang: l }); };
  const changeConsent = (patch: Partial<typeof consent>) => { update((s) => setConsent(s, patch)); if (g) cloud.updateGroup({ consent: { ...consent, ...patch } }); };
  const name = state.person.name || 'Person';
  const card = extras.card;
  const setCard = (patch: Partial<typeof card>) => updateExtras((e) => ({ ...e, card: { ...e.card, ...patch } }));

  return (
    <section className="family" aria-label="Settings" data-sub={part}>
      <h2 className="title" style={{ marginBottom: 12 }}>Settings</h2>
      <SettingsMenu part={part} />
      <div className="family-grid">
        <div>
          <div className="card" data-part="access">
            <h3>What is hard for {name}</h3>
            <p className="small muted" style={{ marginBottom: 8 }}>The person’s screen changes at once. They are never asked to pick a mode.</p>
            {NEEDS.map((n) => {
              const on = extras.needs.includes(n);
              return (
                <button key={n} type="button" className="choice" role="checkbox" aria-checked={on} style={{ marginBottom: 8 }} onClick={() => updateExtras((e) => toggleNeed(e, n))}>
                  <span><b>{NEED_TEXT[n].title}</b><span>{NEED_TEXT[n].hint}</span></span>
                  <span className="mark" aria-hidden="true">{on ? '✓' : ''}</span>
                </button>
              );
            })}
          </div>

          <div className="card" data-part="access">
            <h3>Theme on the person’s screen</h3>
            <div className="row" role="radiogroup" aria-label="Theme">
              {THEMES.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={extras.theme === t.id} className={`pill-btn ${extras.theme === t.id ? 'active' : ''}`} onClick={() => updateExtras((e) => ({ ...e, theme: t.id }))}>{t.label}</button>
              ))}
            </div>
            {extras.needs.includes('seeing') && <p className="small muted" style={{ marginTop: 8 }}>“Seeing” is ticked, so the person’s screen uses Contrast whatever is chosen here.</p>}
          </div>

          <div className="card" data-part="language">
            <h3>Language and voice</h3>
            <label htmlFor="settings-language">{name}'s language</label>
            <select id="settings-language" value={lang} disabled={!canEdit} onChange={(e) => changeLang(e.target.value as LangCode)}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.nativeName} · {l.name}{l.review === 'draft' ? ' (draft)' : ''}</option>)}
            </select>
            <p className="small muted" style={{ margin: '8px 0' }}>Draft translations need native-speaker review. The voice depends on the device.</p>
            <Btn tone="outline" label="Check voice and microphone" onClick={openVoice} />
          </div>

          <div className="card" data-part="alerts">
            <h3>Tell the family when</h3>
            <Switch title="A dose is missed" hint="After the repeat is also unanswered" checked={consent.missedDose} disabled={!isOwner} onChange={(v) => changeConsent({ missedDose: v })} />
            <Switch title="An emergency phrase is heard" hint="Also shows 112 on the person’s screen" checked={consent.emergency} disabled={!isOwner} onChange={(v) => changeConsent({ emergency: v })} />
            {!isOwner && <p className="small muted" role="note">{canEdit ? 'Only the owner of this care group can change these switches.' : 'You can see this care group but not change it. Ask its owner.'}</p>}
            <p className="small muted">Push notifications are not set up in this prototype.</p>
          </div>
        </div>

        <div>
          <div className="card" id="emergency-card" data-part="alerts">
            <h3>Emergency card</h3>
            <p className="small muted" style={{ marginBottom: 4 }}>What a helper sees under the 112 button. Fill only what you know; health facts are shown “as reported”.</p>
            <div className="row">
              <label>Full name <DictateInput value={card.fullName} autoComplete="off" onChange={(e) => setCard({ fullName: e.target.value })} onText={(v) => setCard({ fullName: v })} placeholder="Saraswathi K." /></label>
              <label style={{ flex: '0 0 96px', minWidth: 96 }}>Age <input inputMode="numeric" value={card.age} onChange={(e) => setCard({ age: e.target.value })} /></label>
            </div>
            <div className="row">
              <label>Blood group <DictateInput value={card.bloodGroup} autoComplete="off" onChange={(e) => setCard({ bloodGroup: e.target.value })} onText={(v) => setCard({ bloodGroup: v })} placeholder="Not recorded" /></label>
              <label>Allergies <DictateInput value={card.allergies} append autoComplete="off" onChange={(e) => setCard({ allergies: e.target.value })} onText={(v) => setCard({ allergies: v })} placeholder="None recorded" /></label>
            </div>
            <label>Conditions <DictateInput value={card.conditions} append autoComplete="off" onChange={(e) => setCard({ conditions: e.target.value })} onText={(v) => setCard({ conditions: v })} placeholder="Type 2 diabetes" /></label>
            <p className="lbl" style={{ marginTop: 14 }}>Call family · up to 2, plus 112</p>
            {extras.contacts.map((c, i) => <ContactRow key={i} c={c} i={i} />)}
            {extras.contacts.length < 2 && (
              <button type="button" className="mini" style={{ marginTop: 8 }} onClick={() => updateExtras((e) => ({ ...e, contacts: [...e.contacts, { name: '', relation: '', phone: '' }] }))}>+ Add a contact</button>
            )}
            <Switch title="Show on the person’s SOS screen" hint="Under the 112 button" checked={card.showOnSos} onChange={(v) => setCard({ showOnSos: v })} />
            <p className="small muted">Calls open the phone's dialler. Kaabil never says a call was made.</p>
          </div>

          <div className="card" data-part="person">
            <h3>Person and medicines</h3>
            <p className="small muted" style={{ marginBottom: 8 }}>Name, how Kaabil addresses the person, and the medicine plan.</p>
            <div className="btn-row"><Btn tone="outline" label="Open family view" onClick={openFamily} /><Btn tone="outline" label="Run setup again" onClick={openSetup} /></div>
          </div>

          <div className="card" data-part="privacy">
            <h3>Privacy and data</h3>
            <p className="small" style={{ marginBottom: 10 }}>This prototype keeps its data in this browser. Kaabil does not store the person's audio; your browser's speech provider may process it. Family voice recordings in the backend are stored separately with consent.</p>
            <Btn tone="outline-danger" label="Delete all data" sub="In this browser · cannot be undone" onClick={() => {
              if (window.confirm('Delete all prototype data in this browser? This does not delete server data.')) {
                update(deleteAllData);
                clearLocalReminders();
                resetExtras();
              }
            }} />
          </div>
        </div>
      </div>
    </section>
  );
}
