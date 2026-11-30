// The notice for a device with no voice for the person's language. The test browser has no Telugu voice, which is exactly the case.
// Runs on the demo data of this browser (no account). The notice waits about two and a half seconds for the voices to load before it speaks up.
import { SECTION, START, attr, click, consoleClean, count, go, gone, see, text, wait, tap } from './lib.mjs';

const TOAST = '.voice-toast';

export const VOICE = [
  {
    name: 'VT-01 A device with no voice for the language gets a notice that says what still works and how to add one',
    tags: ['ui', 'smoke'],
    steps: [
      go('/person'),
      see(TOAST, { timeout_ms: 12000 }),
      text(TOAST, 'No తెలుగు voice on this device'),
      text(TOAST, 'The words stay on the screen'),
      text(TOAST, 'buttons and typing still work'),
      text(TOAST, 'To hear Kaabil in తెలుగు'),
      text(TOAST, 'Menu names differ'),
      attr(`${TOAST} a`, 'href', '/voice-check'),
      count(`${TOAST} button`, 1),
      consoleClean(),
    ],
  },
  {
    name: 'VT-02 The notice sits in the page: Start and SOS stay in reach, and "Got it" hides it for the visit',
    tags: ['ui'],
    steps: [
      go('/person'),
      see(TOAST, { timeout_ms: 12000 }),
      see(START),
      see('.dock .btn.danger'),
      click(`${TOAST} .voice-toast-close`),
      gone(TOAST),
      go('/person'),
      wait(4000),
      gone(TOAST),
      see(SECTION.person),
    ],
  },
  {
    name: 'VT-03 On a phone the notice shows its steps and does not push the home tiles off the page',
    tags: ['ui', 'mobile'],
    steps: [
      go('/person'),
      see(TOAST, { timeout_ms: 12000 }),
      text(TOAST, 'Settings'),
      see('.home-tiles'),
      ...tap(`${TOAST} .voice-toast-close`),
      gone(TOAST),
      see('.home-grid'),
    ],
  },
];
