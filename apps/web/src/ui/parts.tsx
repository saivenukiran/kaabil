import type { ReactNode } from 'react';

type Tone = 'lavender' | 'ink' | 'ok' | 'danger' | 'outline' | 'outline-danger';

/** The canvas Button: a big word with a small line under it. Renders a link when given href. */
export function Btn({ label, sub, tone = 'lavender', onClick, href, disabled, lang }: {
  label: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  lang?: string;
}) {
  const cls = `btn ${tone === 'lavender' ? '' : tone}`;
  const body = (
    <>
      <b lang={lang}>{label}</b>
      {sub && <span>{sub}</span>}
    </>
  );
  return href ? (
    <a className={cls} href={href}>{body}</a>
  ) : (
    <button type="button" className={cls} onClick={onClick} disabled={disabled}>{body}</button>
  );
}

export function Mascot({ size = 180, listening = false, compact = false }: { size?: number; listening?: boolean; compact?: boolean }) {
  return (
    <div className={`mascot ${listening ? 'listening' : ''}`} style={{ width: size, height: compact ? 'auto' : size }} aria-hidden="true">
      <span className="ring" />
      <span className="ring r1" />
      {/* Kaabil's eyes (canvas Mascot): brows in the text colour, so they show on light and dark screens. */}
      <svg className="eyes" viewBox="0 0 280 170" width={size * 0.86}>
        <path className="brows" d="M38 35 Q63 13 90 27 M190 27 Q217 13 242 35" />
        <g className="lids">
          <ellipse className="white" cx="76" cy="104" rx="52" ry="55" />
          <ellipse className="white" cx="204" cy="104" rx="52" ry="55" />
          <g className="pupils">
            <circle cx="86" cy="110" r="32" />
            <circle cx="194" cy="110" r="32" />
            <circle className="glint" cx="76" cy="99" r="10" />
            <circle className="glint" cx="184" cy="99" r="10" />
          </g>
        </g>
      </svg>
    </div>
  );
}

/**
 * Kaabil's eyes at the size of the person's screen (Doop M25): the same drawing as the Mascot, large, with no listening rings
 * (the status line and its bars say she is listening). Still a .mascot, and .listening while the microphone is on.
 */
export function Eyes({ listening = false }: { listening?: boolean }) {
  return (
    <div className="eyes-hero">
      <Mascot size={340} listening={listening} compact />
    </div>
  );
}

/** An on/off switch that always shows the word too, so the state never rests on colour. */
export function Switch({ title, hint, checked, onChange, disabled = false }: { title: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="toggle">
      <span>
        <b>{title}</b>
        {hint && <span className="muted">{hint}</span>}
      </span>
      <span className="switch">
        {checked ? 'On' : 'Off'}
        <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={title} />
      </span>
    </label>
  );
}

/** The family's photo of the pack in its colour, with the colour word (colour is never the only cue). */
export function MedPhoto({ big = false }: { big?: boolean }) {
  return (
    <span className="med-wrap">
      <span className={`med-photo ${big ? 'big' : ''}`}>
        <img src="/img/medicine.jpg" alt="Photo of the medicine pack" />
      </span>
      <span className="med-word">BLUE</span>
    </span>
  );
}

export function PhoneIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 3h3l1 5-2 2c1 3 2 4 5 5l2-2 5 1v3c0 2-2 4-4 4C9 21 3 15 3 7c0-2 2-4 4-4Z" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

const PATHS: Record<string, string> = {
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6',
  family: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c0-3 2.7-5 6-5s6 2 6 5m0-5c.6-.2 1.3-.3 2-.3 3.3 0 6 2 6 5',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1c.6.5 1.3.9 2 1.2l.4 2.6h5l.4-2.6c.7-.3 1.4-.7 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
};

export function Icon({ name }: { name: keyof typeof PATHS | string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 4 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}
