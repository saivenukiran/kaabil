import { LANGUAGES, PHRASE_PACKS } from '@kaabil/core';
import { cloudSpeechStatus } from '../voice/cloudSpeech';
import { updateExtras, useExtras } from '../extras';
import { Switch } from './parts';

type Status = 'works' | 'placeholder';

const FLOWS: { name: string; status: Status; note: string }[] = [
  { name: 'Medicine reminder and dose logging', status: 'works', note: 'Voice, buttons or typing. Non-English translations are drafts; voice quality is not yet verified.' },
  { name: 'Everyday reminders: a walk, water, a meal, an appointment, a bill', status: 'works', note: 'The family sets them, the person answers Done or Not today, the family sees it. No alert. Not read aloud in the family\u2019s own voice yet.' },
  { name: 'Family setup: "Metformin 500, 1-0-1"', status: 'works', note: 'Parsed into times, saved only after the family confirms.' },
  { name: 'Emergency phrases and SOS', status: 'works', note: '112 call button and a family alert (with consent). Never diagnoses.' },
  { name: 'Pill check by camera', status: 'placeholder', note: 'Needs a vision model and a key. Planned output: {drug, strength, confidence, unreadable}. Strength must match exactly.' },
  { name: 'Daily check-in at 6 pm', status: 'placeholder', note: 'The person can open "How I feel today" and send it to the family. The 6 pm question that Kaabil asks by itself is planned.' },
  { name: 'Link guard', status: 'placeholder', note: 'Planned: demo inbox of 10 messages, rule-scored, two Yes needed to open a simulated preview.' },
  { name: 'Messages between the family and the person', status: 'works', note: 'Text both ways, with "seen". Speaking a message, reading it back and reading the family\u2019s reply aloud are planned.' },
  { name: 'Wake word, shake, companion mode', status: 'placeholder', note: 'Planned for the finale build.' },
  { name: 'Smartwatch feed', status: 'placeholder', note: 'Planned as a clearly labelled simulated feed.' },
  { name: 'Push notifications', status: 'placeholder', note: 'Alerts show real delivery status; push is "not set up" for now.' },
];

export function Roadmap() {
  const cloud = cloudSpeechStatus();
  const extras = useExtras();
  return (
    <section aria-label="About this prototype">
      <h2 className="title" style={{ marginBottom: 12 }}>About this prototype</h2>
      <div className="card">
        <Switch title="Demo mode" hint="Demo clock and controls, the test and voice pages. For testing and judging; off for real use." checked={extras.demo} onChange={(v) => updateExtras((e) => ({ ...e, demo: v }))} />
      </div>
      <div className="card">
        <h3>What works and what is a placeholder</h3>
        <table>
          <thead><tr><th>Flow</th><th>Status</th><th>Note</th></tr></thead>
          <tbody>
            {FLOWS.map((f) => (
              <tr key={f.name}>
                <td>{f.name}</td>
                <td className={f.status === 'works' ? 'ok' : 'muted'}>{f.status === 'works' ? 'Works' : 'Placeholder'}</td>
                <td>{f.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>Languages</h3>
        <p>{LANGUAGES.map((l) => l.name).join(', ')} have dose-flow definitions. Non-English translations and speech recognition require native-speaker and real-device review. Family screens remain in English. Phrase packs for {PHRASE_PACKS.length} more exist as data only:</p>
        <table>
          <thead><tr><th>Language</th><th>Yes</th><th>No</th><th>1 to 5</th></tr></thead>
          <tbody>
            {PHRASE_PACKS.map((p) => (
              <tr key={p.code}><td>{p.name}</td><td>{p.yes}</td><td>{p.no}</td><td>{p.numbers.join(' ')}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="notice">{cloud.message}</p>
      </div>
    </section>
  );
}
