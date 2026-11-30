import { useEffect, useState, type ReactNode } from 'react';
import { Btn, Mascot } from './parts';
import { SiteFooter } from './SiteFooter';

/** Small line icons, drawn here so the page needs no icon font and no extra request. */
function Glyph({ children }: { children: ReactNode }) {
  return <svg className="glyph" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
}
const MicGlyph = () => <Glyph><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Glyph>;
const CheckGlyph = () => <Glyph><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></Glyph>;
const SirenGlyph = () => <Glyph><path d="M6 17v-4a6 6 0 0 1 12 0v4M4 20h16M12 3v2M4.5 6.5 6 8M19.5 6.5 18 8" /></Glyph>;
const FamilyGlyph = () => <Glyph><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.4" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0M15 15.2a4.4 4.4 0 0 1 5.5 3.8" /></Glyph>;

const HOW: { title: string; text: string }[] = [
  { title: 'The family sets up', text: 'Add the person and their medicines in one line, like "Metformin 500, 1-0-1". Nothing is saved until you confirm it.' },
  { title: "The person's phone pairs", text: 'A one-time code links their phone. No password for them to remember.' },
  { title: 'Kaabil talks, the family knows', text: 'Kaabil says the dose is due and listens for yes or no. The family sees what was taken and what was missed.' },
];

const DOES: { title: string; text: string; icon: ReactNode; big?: boolean }[] = [
  { title: 'Medicine reminders by voice', text: 'Spoken in Telugu first. Buttons and typing work too, for a noisy room or a quiet voice.', icon: <MicGlyph />, big: true },
  { title: 'Only a clear yes counts', text: 'Hmm, "maybe" and "yes, later" are never taken as a dose. Kaabil asks again instead of guessing.', icon: <CheckGlyph /> },
  { title: 'Emergency words and a 112 button', text: 'If the person says they have chest pain or have fallen, Kaabil does not ask first. It points them to the 112 button and, if the family agreed to it, alerts the family.', icon: <SirenGlyph />, big: true },
  { title: 'A family that can follow along', text: 'Owners, members and viewers each see and change only what they should.', icon: <FamilyGlyph /> },
];

/** The first page. "Try Kaabil" goes to the same setup the app always had; for someone who has set up, "Open Kaabil" continues where they left off. */
export function Landing({ returning, onTry, onOpen, onAccount, onDemo }: { returning: boolean; onTry: () => void; onOpen: () => void; onAccount: () => void; onDemo: () => void }) {
  // A new visitor sees it work first (the demo); someone who has set up continues. Setup and the account are the next steps, not the first.
  const go = returning ? onOpen : onDemo;
  const label = returning ? 'Open Kaabil' : 'Try the demo';
  const sub = returning ? 'Continue where you left off' : 'No account needed. See it work in a minute';

  // The top bar gains depth once the page moves.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  // A floating "Try the demo" on a phone once the main button has scrolled out of sight, gone again at the closing section.
  const [dock, setDock] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const hero = document.querySelector('.landing-hero .landing-cta');
    const end = document.querySelector('.landing-end');
    let heroSeen = true;
    let endSeen = false;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === hero) heroSeen = e.isIntersecting;
        if (e.target === end) endSeen = e.isIntersecting;
      }
      setDock(!heroSeen && !endSeen);
    });
    if (hero) io.observe(hero);
    if (end) io.observe(end);
    return () => io.disconnect();
  }, []);

  // Sections below the first screen fade up as they arrive. Nothing starts fully hidden, and nothing moves for someone who asked for less motion.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = [...document.querySelectorAll('.landing main > section:not(.landing-hero), .landing-bento li, .landing-timeline li')];
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }),
      { rootMargin: '0px 0px -8% 0px' },
    );
    els.forEach((el) => {
      if (el.getBoundingClientRect().top > window.innerHeight) { el.classList.add('reveal'); io.observe(el); }
    });
    return () => io.disconnect();
  }, []);

  return (
    <div className="landing">
      <header className={`landing-top ${scrolled ? 'scrolled' : ''}`.trim()}>
        <a className="brand" href="/" title="Back to the top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>kaabil<small>PROTOTYPE</small></a>
        <nav className="landing-nav" aria-label="On this page">
          <a href="#how">How it works</a>
          <a href="#does">What it does</a>
          <a href="#safety">Safety</a>
        </nav>
        <button type="button" className="landing-signin" onClick={onAccount}>Sign in</button>
        <button type="button" className="pill-btn active" onClick={go}>{label}</button>
      </header>

      <main>
        <section className="landing-hero" aria-labelledby="landing-h1">
          <div className="landing-copy">
            <p className="landing-eyebrow">Kaabil Hain Hum</p>
            <h1 id="landing-h1" className="landing-title">A voice companion for the people we look after</h1>
            <p className="landing-lead">Kaabil reminds your parent about their medicine, asks how they are, and tells the family when something is wrong. They only have to talk to it.</p>
            <p className="landing-te" lang="te">మాట్లాడితే చాలు. మందు సమయం గుర్తు చేస్తుంది, కుటుంబానికి తెలియజేస్తుంది.</p>
            <div className="landing-cta">
              <Btn label={label} sub={sub} tone="ink" onClick={go} />
              {returning ? <Btn label="Create an account or sign in" sub="Share with your family and unlock every feature" tone="outline" onClick={onAccount} /> : <Btn label="Set up for my family" sub="Their name and medicines. About 5 minutes" tone="outline" onClick={onTry} />}
              <div className="landing-links">
              {returning ? <button type="button" className="landing-link" onClick={onTry}>Start setup again</button> : <button type="button" className="landing-link" onClick={onAccount}>Create an account or sign in</button>}
              <a className="landing-link" href="#how">See how it works</a>
            </div>
            </div>
            <ul className="landing-badges" aria-label="In short">
              <li>Telugu first</li>
              <li>The family stays informed</li>
              <li>Not a medical device</li>
            </ul>
          </div>

          <div className="landing-stage" aria-hidden="true">
            <div className="phone">
              <div className="phone-bar"><span>08:00</span><span className="phone-dot" /></div>
              <div className="phone-body">
                <Mascot size={92} listening />
                <p className="phone-say">Time for your medicine</p>
                <div className="phone-med"><b>Metformin 500 mg</b><span>Morning dose</span></div>
                <p className="phone-te" lang="te">వేసుకున్నారా?</p>
                <div className="phone-answers"><span className="phone-yes">Yes</span><span className="phone-not">Not yet</span></div>
              </div>
            </div>
            <div className="phone-note phone-note-a"><b>Heard: "yes, later"</b><span>Not a dose. Asked again.</span></div>
            <div className="phone-note phone-note-b"><b>Family</b><span>Dose taken · 08:02</span></div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-h2">
          <p className="landing-kicker">Three steps</p>
          <h2 id="how-h2" className="landing-h2">How it works</h2>
          <ol className="landing-timeline">
            {HOW.map((s, i) => (
              <li key={s.title}>
                <span className="landing-n" aria-hidden="true">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="does" aria-labelledby="does-h2">
          <p className="landing-kicker">What you get</p>
          <h2 id="does-h2" className="landing-h2">What it does</h2>
          <ul className="landing-bento">
            {DOES.map((d) => (
              <li key={d.title} className={d.big ? 'big' : ''}>
                <span className="landing-icon">{d.icon}</span>
                <h3>{d.title}</h3>
                <p>{d.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="safety" className="landing-trust" aria-labelledby="trust-h2">
          <h2 id="trust-h2" className="landing-h2">What Kaabil will not do</h2>
          <ul>
            <li>It is not a medical device. It gives no medical or dosing advice and does not diagnose.</li>
            <li>It never asks for an OTP, a PIN, a password or a payment, and it warns the person not to share one.</li>
            <li>It tells the family only what you agreed to when you set it up.</li>
          </ul>
          <p className="landing-fine">This is a prototype. English is reviewed; Telugu and the other languages are drafts that still need a native speaker to check them.</p>
        </section>

        <section className="landing-end" aria-label="Get started">
          <Mascot size={96} />
          <h2 className="landing-h2">Ready when your family is</h2>
          <div className="landing-end-btn"><Btn label={label} sub={sub} tone="ink" onClick={go} />{returning ? <Btn label="Create an account or sign in" sub="Share with your family and unlock every feature" tone="outline" onClick={onAccount} /> : <Btn label="Set up for my family" sub="Their name and medicines. About 5 minutes" tone="outline" onClick={onTry} />}</div>
        </section>
      </main>

      {dock && <button type="button" className="landing-fab" onClick={go}>{label}</button>}
      <SiteFooter />
    </div>
  );
}
