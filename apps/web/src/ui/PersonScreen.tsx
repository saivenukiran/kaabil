import { useEffect, useRef, useState } from 'react';
import { atTimeOfDay, dismiss112, fmtTime, getLanguage, hear, press, slotId, sos, ui } from '@kaabil/core';
import { update, useAppState } from '../store';
import { personTheme, telHref, useExtras } from '../extras';
import { useVoiceLoop } from './useVoiceLoop';
import { useCloud } from '../cloud';
import { Btn, Eyes, Mascot, MedPhoto, PhoneIcon } from './parts';
import { PersonAddMedicine } from './PersonAddMedicine';
import { DemoGuide } from './DemoGuide';
import { PersonHome } from './PersonHome';
import { PersonDay, PersonFeeling, PersonTiles, ReminderCard } from './PersonEveryday';
import { VoiceToast } from './VoiceToast';
import { MessagesPanel } from './MessagesPanel';
import { PersonSubNav } from './SubNav';

const partOfDay = (hhmm: string) => (hhmm < '12:00' ? 'Morning' : hhmm < '17:00' ? 'Afternoon' : 'Evening');

/**
 * The person's screen. One job at a time: start, then the current sentence and its answers,
 * with SOS always visible. What the family ticked as hard reshapes it (see AD00 on the canvas).
 */
export function PersonScreen({ part = '' }: { part?: string }) {
  const state = useAppState();
  // On a phone a part of the home (messages, my medicines) is a page of its own; a wide screen shows everything.
  const sub = part && window.matchMedia('(max-width: 899px)').matches ? part : '';
  const extras = useExtras();
  const paired = useCloud().paired !== null;
  const voice = useVoiceLoop();
  const [typed, setTyped] = useState('');
  const chatRef = useRef<HTMLDivElement>(null);
  const language = getLanguage(state.lang);
  const words = language.buttonWords;
  const needs = new Set(extras.needs);
  const theme = personTheme(extras);

  const session = state.session;
  const medicine = state.medicines.find((m) => m.id === session?.medicineId);
  const lastHeard = [...state.transcripts].reverse().find((t) => t.who === 'person');
  const lastSaid = state.outbox.at(-1);
  const waiting = !!session && (session.phase === 'asked' || session.phase === 'confirming');
  const confirming = session?.phase === 'confirming';
  const logged = session?.phase === 'logged';
  // Once the dose is saved there is nothing left to answer: Yes / Not yet would do nothing (PR #33 UI-01).
  const showAnswers = !logged && (waiting || !!session?.showButtons || voice.micMessage !== null || needs.has('speaking'));
  const loggedAt = logged ? state.doses.find((d) => d.slotId === session.slotId)?.atMs : undefined;

  let stateWord = language.stateWords.ready;
  if (voice.status === 'listening') stateWord = language.stateWords.listening;
  else if (voice.status === 'speaking') stateWord = language.stateWords.thinking;
  else if (logged) stateWord = `✓ ${language.stateWords.done}${loggedAt ? ` · ${fmtTime(loggedAt)}` : ''}`;

  // What was said so far, oldest first, without the lines the latest card already shows. A button press is shown as its word.
  // What she said is shown under Kaabil's latest line only when she said it after that line; an older answer is just part of the log.
  const lastApp = [...state.transcripts].reverse().find((t) => t.who === 'app');
  const heardNow = lastHeard && (!lastApp || state.transcripts.lastIndexOf(lastHeard) > state.transcripts.lastIndexOf(lastApp)) ? lastHeard : undefined;
  const history = state.transcripts
    .filter((t) => t !== lastApp && t !== heardNow)
    .map((t) => ({
      ...t,
      text: t.text.startsWith('[button] ') ? (({ yes: words.yes, no: words.no }) as Record<string, string>)[t.text.slice(9)] ?? t.text.slice(9) : t.text,
    }));
  // The log opens on the newest message and follows it; older ones are a swipe up.
  useEffect(() => {
    const el = chatRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.transcripts.length, voice.armed]);

  const act = (fn: Parameters<typeof update>[0]) => {
    voice.interrupt();
    update(fn);
  };
  const say = (text: string) => act((s) => hear(s, text, 'button'));
  const send = () => {
    if (typed.trim() === '') return;
    act((s) => hear(s, typed, 'voice'));
    setTyped('');
  };

  const sosButton = (
    <Btn tone="danger" label={ui(state.lang, 'sos')} sub="Say help, or tap" onClick={() => act(sos)} />
  );

  if (state.show112) {
    const card = extras.card;
    return (
      <section className="person" data-theme={theme} aria-label="Person screen">
        <div className="emergency" role="alert">
          <span className="tag accent" style={{ alignSelf: 'flex-start', color: 'var(--ink)' }}>EMERGENCY</span>
          <p className="state-word" style={{ fontSize: 34 }}>{lastSaid?.key === 'emergency' ? lastSaid.text : 'SOS'}</p>
          <a className="call" href="tel:112"><b>112</b><span>Opens the dialler · you press call</span></a>
          {card.showOnSos && (card.fullName || extras.contacts.length > 0) && (
            <div className="e-card">
              <p className="eyebrow">For a helper · read this if the person cannot speak</p>
              {card.fullName && <p className="title" style={{ fontSize: 22 }}>{card.fullName}{card.age && <span className="muted small"> · {card.age}</span>}</p>}
              <div className="e-row"><span>Conditions</span><b>{card.conditions || 'Not recorded'}{card.conditions && <span> · as reported</span>}</b></div>
              <div className="e-row"><span>Medicines</span><b>{state.medicines.map((m) => `${m.name} ${m.strength}`).join(', ') || 'None in the plan'}</b></div>
              <div className="e-row"><span>Allergies</span><b>{card.allergies || 'None recorded'}</b></div>
              <div className="e-row"><span>Blood group</span><b>{card.bloodGroup || 'Not recorded'}</b></div>
              {extras.contacts.map((c) => (
                <a key={c.phone} className="contact" href={telHref(c.phone)}>
                  <span><b>{c.name}{c.relation && ` · ${c.relation}`}</b><span className="num" style={{ display: 'block' }}>{c.phone}</span></span>
                  <span className="phone-dot"><PhoneIcon /></span>
                </a>
              ))}
            </div>
          )}
          <p className="small" style={{ color: '#cfcfc8' }}>Kaabil does not diagnose. It does not call for you: the dialler opens and you press call.</p>
          <Btn tone="outline" label="I am OK" sub={ui(state.lang, 'close')} onClick={() => update(dismiss112)} />
        </div>
      </section>
    );
  }

  if (!voice.armed || sub) {
    return (
      <section className="person" data-theme={theme} aria-label="Person screen" data-sub={sub || undefined}>
        <div className="person-head"><span className="eyebrow">{voice.armed && voice.status === 'listening' ? 'Mic on' : ''}</span><span className="chip">{language.nativeName}</span></div>
        <PersonSubNav part={sub} />
        <DemoGuide />
        <ReminderCard />
        <VoiceToast lang={state.lang} nativeName={language.nativeName} kind={voice.voiceKind} hasVoice={voice.hasVoice} />
        <div className="person-center"><Mascot size={110} compact /></div>
        {state.medicines.length === 0 && <p className="notice" role="status">No medicine yet. Add one below, then press Start.</p>}
        <Btn label={words.start} sub={ui(state.lang, 'startHint')} onClick={voice.arm} lang={state.lang} />
        {/* The hint points at the demo clock: demo mode only, never on a paired phone (PR #33 UI-13). The brand label is gone from here: the top bar has it (UI-21). */}
        {!paired && extras.demo && <p className="muted small" style={{ textAlign: 'center' }}>{ui(state.lang, 'tryHint')}</p>}
        <PersonTiles />
        <PersonHome state={state} />
        {extras.contacts.length > 0 && (
          // Everyday actions (canvas M28): calling family first. The dialler opens; the person presses call.
          <nav className="everyday" aria-label="Everyday actions">
            {extras.contacts.map((c) => (
              <a key={c.phone} className="tile" href={telHref(c.phone)}>
                <PhoneIcon /><b>Call {c.name}</b><span>{c.relation ? `${c.relation} · ` : ''}opens the dialler</span>
              </a>
            ))}
          </nav>
        )}
        <div data-part="messages"><MessagesPanel side="person" other="your family" /></div>
        <div data-part="day"><PersonDay /></div>
        <div data-part="feeling"><PersonFeeling /></div>
        <div data-part="medicines"><PersonAddMedicine paired={paired} startOpen={state.medicines.length === 0} /></div>
        <p className="disclaimer person-bottom">{ui(state.lang, 'disclaimer')}</p>
        <div className="dock">{sosButton}</div>
      </section>
    );
  }

  // The alarm is the first ask of a dose; confirming and the rest keep the usual screen.
  const alarmTime = session?.phase === 'asked' && medicine ? medicine.times.find((t) => slotId(medicine.id, state.clockMs, t) === session.slotId) : undefined;
  const nextTime = alarmTime && medicine ? medicine.times.find((t) => t > alarmTime) : undefined;

  const todaySlots = needs.has('remembering') && medicine
    ? medicine.times.map((t) => {
        const id = slotId(medicine.id, state.clockMs, t);
        const taken = state.doses.some((d) => d.slotId === id);
        const now = session?.slotId === id;
        return { t, word: taken ? '✓ Taken' : now ? '● Now' : atTimeOfDay(state.clockMs, t) > state.clockMs ? '○ Later' : '– Not taken' , now };
      })
    : [];

  return (
    <section className={`person ${needs.has('touch') ? 'big-targets' : ''}`} data-theme={theme} aria-label="Person screen">
      <div className="person-head"><span className="eyebrow">{voice.armed && voice.status === 'listening' ? 'Mic on' : ''}</span><span className="chip">{language.nativeName}</span></div>
      <PersonSubNav part="" />
      <DemoGuide />
      <ReminderCard />
      <VoiceToast lang={state.lang} nativeName={language.nativeName} kind={voice.voiceKind} hasVoice={voice.hasVoice} />

      {alarmTime && medicine ? (
        // A scheduled reminder rings as an alarm (canvas M26): a small Kaabil, the time first, then the medicine.
        <div className="alarm">
          <div className="alarm-head">
            <button type="button" onClick={voice.tapMic} aria-label={ui(state.lang, 'speakAria')} style={{ background: 'none', border: 0, padding: 0 }}>
              <Mascot size={needs.has('hearing') ? 90 : 110} listening={voice.status === 'listening'} />
            </button>
            <div>
              <p className="alarm-time" aria-label={`Medicine alarm, ${alarmTime}`}>{alarmTime}</p>
              <p className="small muted"><b>{partOfDay(alarmTime)} dose · on schedule</b></p>
            </div>
          </div>
          <div className="alarm-med">
            <MedPhoto />
            <div>
              <p className="title" style={{ fontSize: 24 }}>{medicine.name}</p>
              <p><b>{medicine.strength}</b></p>
              <p className="small muted">Blue pack{nextTime ? ` · next at ${nextTime}` : ''} · Kaabil does not check the pill</p>
            </div>
          </div>
        </div>
      ) : needs.has('reading') && medicine && waiting ? (
        <div className="person-center"><MedPhoto big /><p className="muted">{medicine.name} {medicine.strength} · Kaabil does not check the pill</p></div>
      ) : (
        <div className="person-center">
          <button type="button" onClick={voice.tapMic} aria-label={ui(state.lang, 'speakAria')} style={{ background: 'none', border: 0, padding: 0 }}>
            <Eyes listening={voice.status === 'listening'} />
          </button>
          <p className="state-word" aria-live="polite">
            {voice.status === 'listening' && <span className="bars" aria-hidden="true"><i /><i /><i /></span>}
            {stateWord}
          </p>
          <button type="button" className="mic-control" onClick={voice.status === 'listening' ? voice.interrupt : voice.tapMic}>
            <span aria-hidden="true">{voice.status === 'listening' ? '■' : '▶'}</span>
            <b>{voice.status === 'listening' ? 'Stop listening' : 'Listen'}</b>
          </button>
        </div>
      )}

      {todaySlots.length > 0 && (
        <div className="slots">
          {todaySlots.map((s) => (
            <div key={s.t} className={`slot ${s.now ? 'now' : ''}`}><span className="muted small">{medicine?.name}</span><b>{s.t}</b><span className="small">{s.word}</span></div>
          ))}
        </div>
      )}

      <div className="chat" role="log" aria-label="Conversation" aria-live="off" tabIndex={0} ref={chatRef}>
        <div className="chat-in">
          {history.map((t, i) => (
            <div key={`${t.atMs}-${i}`} className={`msg ${t.who === 'person' ? 'me' : ''}`}><p lang={state.lang}>{t.text}</p></div>
          ))}
          <div className={`say-card ${needs.has('hearing') ? 'caption' : ''}`} aria-live="polite">
            <p className="eyebrow">{needs.has('hearing') ? 'Kaabil says · words stay until you answer' : 'Kaabil said'}</p>
            <p className="said" lang={state.lang}>{lastSaid?.text ?? ui(state.lang, 'startHint')}</p>
            {heardNow && <p className="heard muted">“{heardNow.text}”</p>}
          </div>
        </div>
      </div>

      {waiting && !needs.has('speaking') && (
        <div>
          <p className="eyebrow">You can say</p>
          <div className="you-can-say">
            {[language.words.claim[0], language.words.later[0], language.words.repeat[0]].filter((w): w is string => !!w).map((w) => (
              <button key={w} type="button" lang={state.lang} onClick={() => say(w)}>{w}</button>
            ))}
          </div>
        </div>
      )}

      {voice.micMessage && <p className="notice" role="alert">{voice.micMessage}</p>}
      {voice.voiceKind === 'web-speech' && !voice.hasVoice(state.lang) && <p className="notice">{ui(state.lang, 'noVoice')(language.nativeName)}</p>}

      <div className="person-bottom">
        {!needs.has('touch') && (
          // A visible label, not a placeholder: the sentence is long in most languages and a placeholder was cut off (PR #33 UI-19).
          <label className="small muted" lang={state.lang}>{ui(state.lang, 'typedLabel')}
            <div className="typed">
              <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} lang={state.lang} />
              <button type="button" onClick={send}>{ui(state.lang, 'send')}</button>
            </div>
          </label>
        )}
        <div data-part="medicines"><PersonAddMedicine paired={paired} /></div>
      </div>
      {/* A direct child of the section, so sticky can lift it over the whole screen. */}
      <div className="dock">
          {showAnswers && (
            <div className="btn-row" role="group" aria-label="Answer">
              <Btn tone="ok" label={words.yes} sub={confirming ? 'Yes, save it' : 'Yes, I took it'} onClick={() => act((s) => press(s, 'yes'))} lang={state.lang} />
              {/* While asking, No already means "not yet" in the engine; "remembering" just names it so. */}
              {needs.has('remembering') && !confirming && language.words.later[0] ? (
                <Btn tone="outline" label={language.words.later[0]} sub="Not yet · in 10 min" onClick={() => act((s) => press(s, 'no'))} lang={state.lang} />
              ) : (
                <Btn tone="outline-danger" label={words.no} sub={confirming ? 'No, do not save' : 'Not yet'} onClick={() => act((s) => press(s, 'no'))} lang={state.lang} />
              )}
            </div>
          )}
          {sosButton}
      </div>
    </section>
  );
}
