// Everyday reminders (a walk, water, a meal, an appointment, a bill): the family adds them on /family/everyday, the person answers Done or
// Not today, the family sees the answer. Runs on the demo data of this browser (no account) and the demo clock, which starts at 07:55.
// The two-way flow through the server is covered by apps/api/test/reminders.test.ts.
import { SECTION, attr, click, consoleClean, count, fill, go, gone, js, must, noText, see, text } from './lib.mjs';

const PANEL = 'section[aria-label="Everyday reminders"]';
const ROW = `${PANEL} .ev-row`;
const SUBMIT = `${PANEL} .ev-form button[type="submit"]`;
const CARD = '.reminder-card';
// A walk that is due at the start of the demo clock (07:50, the clock reads 07:55), and a glass of water later.
const SEED = `(() => { localStorage.setItem('kaabil.web.reminders.v1', JSON.stringify({ reminders: [
  { id: 't1', title: 'Evening walk', kind: 'walk', times: ['07:50'], date: null, note: '15 minutes' },
  { id: 't2', title: 'Drink water', kind: 'water', times: ['11:00'], date: null, note: '' } ], marks: [] })); return true; })()`;
// A saved family contact (fictional): the Call tile is one per contact, and it only opens the dialler.
const CONTACT = `(() => { const k = 'kaabil.web.extras.v1'; let e = {}; try { e = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (x) { e = {}; } e.v = 1; e.contacts = [{ name: 'Ravi Kumar', relation: 'Son', phone: '+91 90000 00001' }, { name: 'Sita', relation: 'Daughter', phone: '+91 90000 00002' }]; localStorage.setItem(k, JSON.stringify(e)); return true; })()`;
const SEEDED = (path) => [go('/#family'), js(SEED, true), go(path)];

export const EVERYDAY = [
  {
    name: 'EV-01 The family adds a reminder: it is listed with its time and what today looks like, and stays after a reload',
    tags: ['ui', 'smoke'],
    steps: [
      go('/family/everyday'),
      text(PANEL, 'No reminders yet'),
      fill('#ev-title', 'Evening walk'),
      fill('#ev-note', '15 minutes'),
      click(SUBMIT),
      count(ROW, 1),
      text(ROW, 'Evening walk'),
      text(ROW, '17:00 · every day'),
      text(ROW, '15 minutes'),
      text(ROW, 'Next 17:00'),
      text(PANEL, 'This browser only (demo)'),
      go('/family/everyday'),
      count(ROW, 1),
      text(ROW, 'Evening walk'),
      consoleClean(),
    ],
  },
  {
    name: 'EV-02 A reminder without a title is refused in plain words and nothing is saved',
    tags: ['ui', 'error'],
    steps: [go('/family/everyday'), click(SUBMIT), text(`${PANEL} [role="alert"]`, 'Write what the reminder is for.'), count(ROW, 0)],
  },
  {
    name: 'EV-03 The family removes a reminder',
    tags: ['ui'],
    steps: [...SEEDED('/family/everyday'), count(ROW, 2), click(`${ROW}:nth-child(1) button.danger`), count(ROW, 1), noText(PANEL, 'Evening walk'), text(PANEL, 'Drink water')],
  },
  {
    name: 'EV-04 A reminder that is due is in front of the person, with Done and Not today and no alarm word',
    tags: ['ui', 'smoke'],
    steps: [
      ...SEEDED('/person'),
      see(CARD),
      text(CARD, 'Evening walk'),
      text(CARD, '15 minutes'),
      text(CARD, 'Done'),
      text(CARD, 'Not today'),
      noText(CARD, 'missed'),
      noText(CARD, 'alert will'),
      count(`${CARD} .btn`, 2),
      consoleClean(),
    ],
  },
  {
    name: 'EV-05 Done: the card goes, and the family sees Done today and no alert',
    tags: ['ui', 'smoke'],
    steps: [...SEEDED('/person'), must(click(`${CARD} .btn.ink`)), gone(CARD), go('/family/everyday'), text(`${ROW}:nth-child(1)`, 'Done today'), go('/family'), text(SECTION.family, 'No alerts.')],
  },
  {
    name: 'EV-06 Not today is a choice, not a problem: the family sees Skipped today and no alert',
    tags: ['ui'],
    steps: [...SEEDED('/person'), must(click(`${CARD} .btn.outline`)), gone(CARD), go('/family/everyday'), text(`${ROW}:nth-child(1)`, 'Skipped today'), go('/family'), text(SECTION.family, 'No alerts.')],
  },
  {
    name: 'EV-07 My day lists the reminders with where each one stands',
    tags: ['ui'],
    steps: [...SEEDED('/person'), text('.person-day', 'Evening walk'), text('.person-day', 'Now'), text('.person-day', 'Drink water'), text('.person-day', 'Later')],
  },
  {
    name: 'EV-08 How I feel: a pick sends nothing; Send puts it in the messages in the person’s own words',
    tags: ['ui'],
    steps: [
      go('/person'),
      noText('.messages', 'not feeling well'),
      must(click('.person-feeling .feel-opt:nth-child(2)')),
      attr('.person-feeling .feel-opt:nth-child(2)', 'aria-checked', 'true'),
      noText('.messages', 'not feeling well'),
      text('.person-feeling', 'Send to my family'),
      must(click('.person-feeling .btn.ink')),
      text('.person-feeling', 'Sent to your family'),
      text('.messages', 'I am not feeling well today.'),
    ],
  },
  {
    name: 'EV-09 On a phone the home has tiles that open My day; the page has a way back',
    tags: ['ui', 'mobile'],
    steps: [
      ...SEEDED('/person'),
      see('.home-grid'),
      count('.home-tile', 5),
      text('.home-tiles', 'My day'),
      text('.home-tiles', 'How I feel today'),
      must(click('.home-tile[href="/person/day"]')),
      see('.person-day'),
      gone('.home-grid'),
      see('.subnav-back'),
      must(click('.subnav-back')),
      see('.home-grid'),
    ],
  },
  {
    name: 'EV-10 On a phone the family has an Everyday page of its own',
    tags: ['ui', 'mobile'],
    steps: [go('/family'), must(click('.family-subnav a[href="/family/everyday"]')), see(PANEL), gone('.stats'), attr('.family-subnav a[href="/family/everyday"]', 'aria-current', 'page')],
  },
  {
    name: 'EV-11 On a phone each saved contact has a Call tile that only opens the dialler, and there is one set of Call tiles',
    tags: ['ui', 'mobile'],
    steps: [
      go('/#family'),
      js(CONTACT, true),
      go('/person'),
      count('.home-tile[href^="tel:"]', 2),
      text('.home-tiles', 'Call Ravi'),
      text('.home-tiles', 'Call Sita'),
      attr('.home-tile[href^="tel:"]:nth-of-type(1)', 'href', 'tel:+919000000001'),
      text('.home-tiles', 'opens the dialler'),
      noText('.home-tiles', 'No contact added yet'),
      js("getComputedStyle(document.querySelector('.person > nav.everyday')).display === 'none'", true),
      consoleClean(),
    ],
  },
  {
    name: 'EV-12 On a wide screen the Call tiles are the ones on the page, and the family\u2019s Everyday panel stays a single column',
    tags: ['ui'],
    steps: [
      go('/#family'),
      js(CONTACT, true),
      go('/person'),
      count('.person > nav.everyday .tile', 2),
      text('.person > nav.everyday', 'Call Ravi Kumar'),
      gone('.home-grid'),
      go('/family/everyday'),
      js("getComputedStyle(document.querySelector('section[aria-label=\"Everyday reminders\"]')).display !== 'grid'", true),
    ],
  },
];
