// Small builders for TestSutra script steps, so a suite reads as a list of what a person does and sees.
// Every address is written against http://localhost:8080; run.mjs swaps it for the address under test.
// Fictional data only. Nothing here holds a real credential: an account's email and password are made
// at run time by `newAccount` and kept in TestSutra variables.

export const U = 'http://localhost:8080';
const WAIT_AFTER_GROUP = Number(process.env.KAABIL_E2E_AFTER_GROUP_MS ?? 3000);

// ---- doing
// The first page of a script opens with ?demo: since PR #33 the demo controls and the clock are off by default.
// KAABIL_E2E_DEMO=0 opens the plain page. A script about the plain page uses goPlain.
const withDemo = (p) => (process.env.KAABIL_E2E_DEMO === '0' ? p : p.replace(/^\/(#.*)?$/, (_m, h) => `/?demo${h ?? ''}`));
// A new visitor now sees the landing page first (LP-01). The scripts that are about setup, and every script that starts from a fresh browser,
// open #setup instead; the landing page has its own scripts, which use goPlain('/').
export const go = (path = '/') => ({ type: 'navigate', url: U + withDemo(path === '/' ? '/#setup' : path), required: true });
export const goPlain = (path = '/') => ({ type: 'navigate', url: U + path, required: true });
export const click = (selector, more = {}) => ({ type: 'click', selector, ...more });
export const must = (step) => ({ ...step, required: true });
export const fill = (selector, value, more = {}) => ({ type: 'fill', selector, value, ...more });
export const key = (k, selector) => ({ type: 'press_key', key: k, ...(selector ? { selector } : {}) });
export const pick = (selector, value) => ({ type: 'select_option', selector, value });
export const wait = (ms) => ({ type: 'wait', ms });
export const shot = (label) => ({ type: 'screenshot', label });

// ---- checking
export const see = (selector, more = {}) => ({ type: 'assert_visible', selector, ...more });
export const gone = (selector, more = {}) => ({ type: 'assert_visible', selector, not: true, ...more });
export const text = (selector, expected, more = {}) => ({ type: 'assert_text', selector, expected, contains: true, ...more });
export const noText = (selector, expected, more = {}) => ({ type: 'assert_text', selector, expected, contains: true, not: true, ...more });
export const exactText = (selector, expected, more = {}) => ({ type: 'assert_text', selector, expected, ...more });
export const count = (selector, expected, more = {}) => ({ type: 'assert_count', selector, expected, ...more });
export const attr = (selector, name, expected, more = {}) => ({ type: 'assert_attribute', selector, name, expected, ...more });
export const value = (selector, expected, more = {}) => ({ type: 'assert_value', selector, expected, ...more });
export const url = (expected, more = {}) => ({ type: 'assert_url', expected, contains: true, ...more });
export const title = (expected) => ({ type: 'assert_title', expected });
export const enabled = (selector, more = {}) => ({ type: 'assert_enabled', selector, ...more });
export const disabled = (selector, more = {}) => ({ type: 'assert_disabled', selector, ...more });

/** Runs JavaScript in the page; with `expect` the step fails unless the answer is exactly that. */
export const js = (expression, expect, more = {}) => ({ type: 'evaluate', expression, ...(expect === undefined ? {} : { expect }), ...more });
/** Keeps the answer for later steps as ${var:name}. */
export const save = (name, expression) => ({ type: 'evaluate', expression, save_as: name });

/**
 * TestSutra 0.8.2 does not accept ${var:...} in a fill value or inside an expression, so values made during a run
 * are kept in this test browser's localStorage under "qa.<name>" and typed in with the page's own setter, which
 * React sees as typing. They never leave the browser.
 */
export const remember = (name, expression) => ({
  type: 'evaluate',
  expression: `(async () => { const v = await (${expression}); localStorage.setItem('qa.${name}', v); return true; })()`,
});
export const stored = (name) => `localStorage.getItem('qa.${name}')`;
export const setField = (selector, expression) => ({
  type: 'evaluate',
  expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ${expression}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`,
});

/** Clears a field the way a person would. TestSutra 0.8.2's fill with an empty value does not reach a React field (its issue #526, fixed after 0.8.2). */
export const clear = (selector) => setField(selector, "''");

/**
 * Brings a control to the middle of the screen. On a phone the fixed bottom bars sit over whatever is at the
 * edge, and TestSutra's own scroll can leave a button under them; a person scrolls it clear.
 */
export const reveal = (selector) => ({
  type: 'evaluate',
  expression: `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (e) e.scrollIntoView({ block: 'center' }); return true; })()`,
});
/** Scroll to the control, then press it. Returns steps: spread it into a list. */
export const tap = (selector, required = false) => [reveal(selector), required ? { type: 'click', selector, required: true } : { type: 'click', selector }];

export const consoleClean = () => ({ type: 'assert_console_clean' });
export const networkClean = (more = {}) => ({ type: 'assert_network_clean', ...more });
export const accessible = (more = {}) => ({ type: 'assert_accessible', ...more });
export const noTruncation = (more = {}) => ({ type: 'assert_no_truncation', ...more });
export const secure = (more = {}) => ({ type: 'assert_secure', ...more });

/** A call to the API from the test runner itself (no browser, no cookies). */
export const api = (method, path, more = {}) => ({ type: 'api_request', method, url: U + path, ...more });

// ---- the app's own controls
// The order of the top bar: the three main views, then the More views (Weekly report comes after Account).
// Tabs are found by their name, not their position: the order depends on who set Kaabil up (a caregiver's first tab is Family).
export const topNav = (view) => `nav.top-nav button[data-view="${view}"]`;
export const tabBar = (view) => `nav.tabbar button[data-view="${view}"]`;
export const SECTION = {
  person: 'section[aria-label="Person screen"]',
  family: 'section[aria-label="Family dashboard"]',
  settings: 'section[aria-label="Settings"]',
  account: 'section[aria-label="Account and sync"]',
  tests: 'section[aria-label="Test panel"]',
  voice: 'section[aria-label="Voice check"]',
  roadmap: 'section[aria-label="About this prototype"]',
  setup: 'section[aria-label="Setup"]',
  report: 'section[aria-label="Weekly report"]',
};
export const openDemo = () => click('details.demo summary');
export const demo = (label) => [openDemo(), click(`details.demo [aria-label="Demo controls"] button:nth-child(${{ '+1 min': 1, '+10 min': 2, 'Jump to 08:00': 3, 'Jump to 21:00': 4, 'Reset demo': 5 }[label]})`)];
export const clock = (hhmm) => exactText('.clock', hhmm);

export const SKIP_SETUP = [go('/'), click('button.link-button')]; // first run: "Skip setup for now" lands on her screen
export const ONBOARD_NEXT = '.onboard .btn-row .btn.ink';
export const ONBOARD_BACK = '.onboard .btn-row .btn.outline';

// ---- the person's screen
export const START = `${SECTION.person} > button.btn`;
export const SOS = '.dock .btn.danger';
export const YES = '.btn-row[aria-label="Answer"] .btn.ok';
export const NO = '.btn-row[aria-label="Answer"] .btn:not(.ok)';
export const TYPED = `${SECTION.person} .typed input`;
export const SEND = `${SECTION.person} .typed button`;

/** A fresh account's email and password, made in the browser and never written anywhere. */
export const newAccount = () => [
  remember('email', "'qa' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36) + '@example.test'"),
  remember('pw', "Array.from(crypto.getRandomValues(new Uint8Array(14)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('') + 'Q7'"),
];
export const fillCredentials = (withName = false) => [
  ...(withName ? [fill('input[autocomplete="name"]', 'QA Family')] : []),
  setField('input[type="email"]', stored('email')),
  setField('input[type="password"]', stored('pw')),
];
const SUBMIT = `${SECTION.account} form button[type="submit"]`;
/** Gives the person a name the way the family does in setup, then leaves setup. Since #40 a care group is not made without a name. Since #48 setup ends on the family dashboard (a caregiver's home), not the person's screen. */
export const namePerson = () => [go('/#setup'), ...tap(ONBOARD_NEXT, true), must(fill('.onboard label:nth-of-type(1) input', 'Savitri')), must(click('button.link-button')), must(see(SECTION.family))];
/** Opens Account and sync, creates the account and waits until the page says who is signed in. */
export const signUp = () => [
  ...newAccount(),
  ...namePerson(),
  go('/#account'),
  must(click('role=radio[name="Create account"]')),
  ...fillCredentials(true),
  must(click(SUBMIT)),
  must(text(SECTION.account, 'Signed in as', { timeout_ms: 20000 })),
];
export const makeGroup = () => [must(click('text=Create the care group')), must(text(SECTION.account, 'Up to date', { timeout_ms: 20000 })), wait(WAIT_AFTER_GROUP)];
/** From a signed-in account page: makes a code, then pairs this same browser as her phone. */
export const pairThisBrowser = () => [
  must(click('text=Make a pairing code')),
  must(see(`${SECTION.account} [aria-live="polite"] p.title`, { timeout_ms: 15000 })),
  remember('code', "document.querySelector('section[aria-label=\"Account and sync\"] [aria-live=\"polite\"] p.title').textContent.replace(/\\D/g, '').slice(0, 8)"),
  setField('input[autocomplete="one-time-code"]', stored('code')),
  // Since #41 the page has more forms (invite, password, delete): press the pairing form's button, not the first one.
  must(click(`${SECTION.account} form:has(input[autocomplete="one-time-code"]) button[type="submit"]`)),
  must(see(`${SECTION.person}`, { timeout_ms: 20000 })),
];

// ---- scripts
/**
 * One script. `tags` choose the pass it belongs to: ui (no server), cloud (a real account), api, mobile, a11y,
 * security, perf, error, motion, keyboard. `fixme` keeps a script that fails for a known defect out of the run, with the reason.
 */
export const script = (name, { tags = [], reqs = [], path = '/', each, fixme, skip } = {}, steps = []) => ({
  name,
  tags,
  requirements: reqs,
  path,
  ...(each ? { each } : {}),
  ...(fixme ? { fixme } : {}),
  ...(skip ? { skip } : {}),
  steps,
});
