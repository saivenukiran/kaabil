// The built-in pages: the dose-flow test panel, the roadmap, the voice check; and the failure-mode scripts
// that are meant to run with TestSutra's --provoke (the network down, the API answering 500, a slow
// connection, a session that expired) to show what a person would see.
import { SECTION, click, consoleClean, count, enabled, go, js, noText, see, gone, text, wait } from './lib.mjs';

export const MISC = [
  {
    name: 'TP-01 The test panel: every dose-flow scenario passes',
    tags: ['ui', 'smoke'],
    steps: [go('/#tests'), see(SECTION.tests), text('p.ok', 'scenarios pass'), count('td.bad', 0), js("document.querySelectorAll('td.ok').length >= 12", true), text('section[aria-label="Test panel"]', 'Not measured in this prototype'), consoleClean()],
  },
  {
    name: 'RM-01 The roadmap lists eleven flows, each marked Works or Placeholder, and the language table',
    tags: ['ui'],
    steps: [
      go('/#roadmap'),
      count('section[aria-label="About this prototype"] .card:nth-of-type(2) tbody tr', 11),
      js("[...document.querySelectorAll('section[aria-label=\"About this prototype\"] .card:nth-of-type(2) tbody td:nth-child(2)')].every((t) => t.textContent === 'Works' || t.textContent === 'Placeholder')", true),
      text('section[aria-label="About this prototype"]', 'Medicine reminder and dose logging'),
      js("[...document.querySelectorAll('section[aria-label=\"About this prototype\"] .card:nth-of-type(2) tbody tr')].filter((r) => /Everyday reminders|Messages between/.test(r.textContent)).every((r) => r.children[1].textContent === 'Works')", true),
      text('section[aria-label="About this prototype"]', 'Languages'),
      consoleClean(),
    ],
  },
  {
    name: 'RM-02 The roadmap does not claim what is not built (placeholders say so)',
    tags: ['ui'],
    steps: [
      go('/#roadmap'),
      js("[...document.querySelectorAll('section[aria-label=\"About this prototype\"] .card:nth-of-type(2) tbody tr')].filter((r) => /Pill check|Link guard|Smartwatch|Push/.test(r.textContent)).every((r) => r.children[1].textContent === 'Placeholder')", true),
    ],
  },
  {
    name: 'VC-01 The voice check reports this browser, lists seven languages and a report',
    tags: ['ui', 'smoke'],
    steps: [
      go('/#voice'),
      text('section[aria-label="Voice check"]', 'Secure page'),
      text('section[aria-label="Voice check"]', 'Can speak'),
      text('section[aria-label="Voice check"]', 'Can listen'),
      count('section[aria-label="Voice check"] .card h3[lang]', 7),
      js("document.querySelector('section[aria-label=\"Voice check\"] pre').textContent.length > 50", true),
      consoleClean(),
    ],
  },
  {
    name: 'VC-02 Without a voice or microphone, the voice check says what happens instead of failing',
    tags: ['ui', 'error'],
    steps: [go('/#voice'), js("[...document.querySelectorAll('section[aria-label=\"Voice check\"] .card')].filter((c) => c.querySelector('h3[lang]')).every((c) => c.querySelector('table') && /Voice Kaabil would use/.test(c.textContent))", true), consoleClean()],
  },
  {
    name: 'VC-03 "Copy the report" answers with Copied or a plain reason',
    tags: ['ui', 'error'],
    steps: [go('/#voice'), { type: 'set_permissions', permissions: ['clipboard-write', 'clipboard-read'] }, click('text=Copy the report'), wait(600), js("/Copied|blocked/.test(document.querySelector('section[aria-label=\"Voice check\"] .card:last-child').textContent)", true)],
  },
  {
    name: 'VC-04 "Stop" is disabled until a line is playing',
    tags: ['ui'],
    steps: [go('/#voice'), { type: 'assert_disabled', selector: 'section[aria-label="Voice check"] .card:nth-of-type(2) .row button:nth-child(2)' }],
  },
];

// Run these with:  KAABIL_E2E_RUN="--provoke server-error=*/api/*" pnpm e2e -- --suite resilience
// Each one opens a screen that talks to the server and checks the person is told, not left with a blank page.
export const RESILIENCE = [
  {
    name: 'RS-01 The family dashboard with no server connection shows demo data and does not break',
    tags: ['resilience'],
    steps: [go('/#family'), see(SECTION.family, { timeout_ms: 15000 }), see('.dose-row'), consoleClean()],
  },
  {
    name: 'RS-02 Account and sync with the server failing shows a message, not a blank page',
    tags: ['resilience'],
    steps: [go('/#account'), see(SECTION.account, { timeout_ms: 15000 }), see('form'), js("!!document.querySelector('section[aria-label=\"Account and sync\"] form')", true)],
  },
  {
    name: 'RS-03 Signing in with the server failing says so',
    tags: ['resilience', 'error'],
    steps: [
      go('/#account'),
      { type: 'fill', selector: 'input[type="email"]', value: 'qa@example.test' },
      { type: 'fill', selector: 'input[type="password"]', value: 'long-enough-1', secret: true },
      { type: 'click', selector: 'section[aria-label="Account and sync"] form button[type="submit"]' },
      see('section[aria-label="Account and sync"] .notice[role="alert"]', { timeout_ms: 20000 }),
    ],
  },
  {
    name: 'RS-04 Pairing with the server failing says so',
    tags: ['resilience', 'error'],
    steps: [
      go('/#account'),
      { type: 'fill', selector: 'input[autocomplete="one-time-code"]', value: '12345678' },
      { type: 'click', selector: 'section[aria-label="Account and sync"] form button[type="submit"]' },
      see('section[aria-label="Account and sync"] .notice[role="alert"]', { timeout_ms: 20000 }),
    ],
  },
  {
    name: 'RS-05 Her screen and the dose conversation work with no server at all',
    tags: ['resilience'],
    steps: [go('/#person'), see('section[aria-label="Person screen"] > button.btn'), click('.dock .btn.danger'), see('.emergency[role="alert"]'), consoleClean()],
  },
];
