/**
 * Settings the redesigned screens need that the core engine does not hold: what is hard for
 * the person (it reshapes their screen), the theme, the emergency card and whether setup is
 * done. Saved in this browser only, next to the core state, and synced across tabs.
 */
import { useSyncExternalStore } from 'react';

export const NEEDS = ['reading', 'seeing', 'hearing', 'remembering', 'touch', 'speaking'] as const;
export type Need = (typeof NEEDS)[number];

export const NEED_TEXT: Record<Need, { title: string; hint: string }> = {
  reading: { title: 'Reading labels', hint: 'Medicine photo and colour lead on every dose' },
  seeing: { title: 'Seeing', hint: 'Contrast theme, every size one step up' },
  hearing: { title: 'Hearing', hint: 'Large captions stay until the person answers' },
  remembering: { title: 'Remembering', hint: 'Today\'s doses shown; "Not yet" replaces No' },
  touch: { title: 'Using a touchscreen', hint: 'Voice first, no typing box, larger buttons' },
  speaking: { title: 'Speaking clearly', hint: 'Yes and No always shown, large' },
};

export type Theme = 'light' | 'dark' | 'contrast' | 'large';

export interface Contact {
  name: string;
  relation: string;
  phone: string;
}

export interface Extras {
  v: 1;
  onboarded: boolean;
  needs: Need[];
  theme: Theme;
  card: {
    fullName: string;
    age: string;
    bloodGroup: string;
    conditions: string;
    allergies: string;
    showOnSos: boolean;
  };
  contacts: Contact[];
  /** Demo controls, demo clock and developer views (PR #33 UI-14). Off for real use; ?demo in the address turns it on. */
  demo: boolean;
  /** Who set Kaabil up here. It picks the home: a caregiver opens on the family dashboard, the person on their own screen. */
  role: 'caregiver' | 'self';
}

const KEY = 'kaabil.web.extras.v1';

export function initialExtras(): Extras {
  return {
    v: 1,
    onboarded: false,
    needs: ['reading', 'hearing'],
    theme: 'light',
    card: { fullName: '', age: '', bloodGroup: '', conditions: '', allergies: '', showOnSos: true },
    contacts: [],
    demo: false,
    role: 'caregiver',
  };
}

function load(): Extras {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Extras> | null;
      if (parsed && parsed.v === 1) return { ...initialExtras(), ...parsed, card: { ...initialExtras().card, ...parsed.card } };
    }
  } catch {
    // Storage blocked or corrupted: start fresh.
  }
  return initialExtras();
}

let extras = load();
// ?demo (or ?demo=1) turns demo mode on, ?demo=0 turns it off; the choice is kept.
{
  const q = new URLSearchParams(window.location.search).get('demo');
  if (q !== null) {
    extras = { ...extras, demo: q !== '0' };
    try { window.localStorage.setItem(KEY, JSON.stringify(extras)); } catch { /* in memory only */ }
  }
}
const listeners = new Set<() => void>();

export function updateExtras(fn: (e: Extras) => Extras): void {
  extras = fn(extras);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(extras));
  } catch {
    // Private mode or quota: keep working in memory.
  }
  listeners.forEach((l) => l());
}

export function resetExtras(): void {
  updateExtras((e) => ({ ...initialExtras(), demo: e.demo })); // Reset demo keeps demo mode on
}

export function toggleNeed(e: Extras, need: Need): Extras {
  return { ...e, needs: e.needs.includes(need) ? e.needs.filter((n) => n !== need) : [...e.needs, need] };
}

window.addEventListener('storage', (ev) => {
  if (ev.key === KEY) {
    extras = load();
    listeners.forEach((l) => l());
  }
});

/** The current value outside React, for a handler that runs right after updateExtras. */
export const getExtras = (): Extras => extras;

export function useExtras(): Extras {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => extras,
  );
}

/** The home view: the person's own phone (paired, or set up for themselves) opens on their screen; a caregiver opens on the family dashboard. */
export function homeTab(e: Extras, pairedPhone: boolean): 'person' | 'family' {
  return pairedPhone || e.role === 'self' ? 'person' : 'family';
}

/** The theme the person's screen uses: "seeing" forces contrast, whatever the family picked. */
export function personTheme(e: Extras): Theme {
  return e.needs.includes('seeing') ? 'contrast' : e.theme;
}

/** "+91 98480 12345" -> "tel:+919848012345". Only digits and a leading + survive. */
export function telHref(phone: string): string {
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  return `tel:${cleaned.startsWith('+') ? '+' + cleaned.slice(1).replace(/\+/g, '') : cleaned.replace(/\+/g, '')}`;
}
