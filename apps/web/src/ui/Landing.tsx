import { Btn, Mascot } from './parts';

const HOW: { n: string; title: string; text: string }[] = [
  { n: '1', title: 'The family sets up', text: 'Add the person and their medicines in one line, like "Metformin 500, 1-0-1". Nothing is saved until you confirm it.' },
  { n: '2', title: "The person's phone pairs", text: 'A one-time code links their phone. No password for them to remember.' },
  { n: '3', title: 'Kaabil talks, the family knows', text: 'Kaabil says the dose is due and listens for yes or no. The family sees what was taken and what was missed.' },
];

const DOES: { title: string; text: string }[] = [
  { title: 'Medicine reminders by voice', text: 'Spoken in Telugu first. Buttons and typing work too, for a noisy room or a quiet voice.' },
  { title: 'Only a clear yes counts', text: 'Hmm, "maybe" and "yes, later" are never taken as a dose. Kaabil asks again instead of guessing.' },
  { title: 'Emergency words and a 112 button', text: 'If the person says they have chest pain or have fallen, Kaabil does not ask first. It points them to the 112 button and, if the family agreed to it, alerts the family.' },
  { title: 'A family that can follow along', text: 'Owners, members and viewers each see and change only what they should.' },
];

/** The first page. "Try Kaabil" goes to the same setup the app always had; for someone who has set up, "Open Kaabil" continues where they left off. */
export function Landing({ returning, onTry, onOpen }: { returning: boolean; onTry: () => void; onOpen: () => void }) {
  const go = returning ? onOpen : onTry;
  const label = returning ? 'Open Kaabil' : 'Try Kaabil';
  const sub = returning ? 'Continue where you left off' : 'Set up in about 5 minutes';
  return (
    <div className="landing">
      <header className="landing-top">
        <span className="brand">kaabil</span>
        <button type="button" className="pill-btn active" onClick={go}>{label}</button>
      </header>

      <main>
        <section className="landing-hero" aria-labelledby="landing-h1">
          <Mascot size={150} />
          <div className="stack">
            <p className="eyebrow">Kaabil Hain Hum</p>
            <h1 id="landing-h1" className="landing-title">A voice companion for the people we look after</h1>
            <p className="landing-lead">Kaabil reminds your parent about their medicine, asks how they are, and tells the family when something is wrong. They only have to talk to it.</p>
            <p className="landing-te" lang="te">మాట్లాడితే చాలు. మందు సమయం గుర్తు చేస్తుంది, కుటుంబానికి తెలియజేస్తుంది.</p>
            <div className="landing-cta">
              <Btn label={label} sub={sub} tone="ink" onClick={go} />
              {returning && <button type="button" className="landing-link" onClick={onTry}>Start setup again</button>}
              <a className="landing-link" href="#how">See how it works</a>
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-h2">
          <h2 id="how-h2" className="landing-h2">How it works</h2>
          <ol className="landing-steps">
            {HOW.map((s) => (
              <li key={s.n} className="card">
                <span className="landing-n" aria-hidden="true">{s.n}</span>
                <h3>{s.title}</h3>
                <p className="muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="does-h2">
          <h2 id="does-h2" className="landing-h2">What it does</h2>
          <ul className="landing-does">
            {DOES.map((d) => (
              <li key={d.title} className="card">
                <h3>{d.title}</h3>
                <p className="muted">{d.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="landing-trust card" aria-labelledby="trust-h2">
          <h2 id="trust-h2" className="landing-h2">What Kaabil will not do</h2>
          <ul>
            <li>It is not a medical device. It gives no medical or dosing advice and does not diagnose.</li>
            <li>It never asks for an OTP, a PIN, a password or a payment, and it warns the person not to share one.</li>
            <li>It tells the family only what you agreed to when you set it up.</li>
          </ul>
          <p className="small muted">This is a prototype. English is reviewed; Telugu and the other languages are drafts that still need a native speaker to check them.</p>
        </section>

        <section className="landing-end">
          <Btn label={label} sub={sub} tone="ink" onClick={go} />
        </section>
      </main>
    </div>
  );
}
