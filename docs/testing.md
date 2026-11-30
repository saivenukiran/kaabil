# Testing Kaabil

Kaabil is for people who may be elderly, may read little and may not see well, and for the family who set it up. A test that
only a machine passes does not prove it works for them. This page says what is tested by machines, what is **not**, and how
we test with real people.

## 1. What the machines test today

| Layer | Tool | What it covers | How to run |
|---|---|---|---|
| Word rules and dose dialogue | Vitest (`packages/core`) | What counts as Yes, No, "not yet", an emergency; "uncertain is never a Yes"; seven languages' word lists | `pnpm test` |
| Backend | Vitest (`apps/api`, in-process Postgres) | Sign-in, care groups, pairing, doses, alerts, roles, limits, errors, the speech route with a stubbed provider | `pnpm test` |
| Contract and phone logic | Vitest (`packages/contract`, `packages/voice`) | The typed client, the route list, call signalling, the phone's sync | `pnpm test` |
| The whole app in a real browser | TestSutra scripts (`tests/e2e`) | Every screen and view, the four setup steps, the medicine line reader, the dose conversation by buttons and typing, the family dashboard, accounts, pairing, live doses and alerts, API error shapes, layout on a phone, accessibility audit of every view, console and network errors | `pnpm e2e` (see `tests/e2e/README.md`) |
| A live check of a deployment | the same scripts, `@smoke` tag, against the public address | A new account can be made, a group created, a phone paired, a dose and an SOS reach the family | `pnpm e2e -- https://<address> --grep @smoke` |

## 2. What the machines do NOT prove

- **Real voices.** The scripts use typed text and buttons. One script needs a microphone and is skipped without one. Nobody has
  yet checked how the speech engines hear an older person's Telugu, slurred speech, a noisy room or a TV on.
- **Real people.** No patient or family member outside the team has used the app. We do not know where they hesitate, what they
  misread, or whether the words on the buttons mean to them what we think.
- **Real phones.** Browsers are emulated. The Flutter app has not been run on a device.
- **Telugu and the other languages.** All except English are drafts; none has been read by a native speaker.
- **The cloud speech route with real recordings.** It has been called with a few seconds of test-set speech, not with the target
  users' voices.

## 3. Every action works three ways

The rule: whatever a person needs to do can be done by **buttons**, by **typing**, and by **voice**. Where it cannot yet, that is a
known gap, listed here so it is fixed and not forgotten.

| Screen | Buttons | Typing | Voice | Gap |
|---|---|---|---|---|
| Person: answer a dose | Yes / Not yet, "you can say" words | typed answer box | microphone, then rules decide Yes/No | none |
| Person: SOS | big SOS button | any emergency phrase typed | "help" and emergency phrases | none |
| Person: add a medicine | example chips, Save | typed line | microphone on the line | Telugu dictation unverified |
| Family: setup | choices, Next, Back | name, address, medicine line | microphone on those three fields | no voice for "Next"; numbers not dictated |
| Family: dashboard | acknowledge, add, remove | medicine line, name, address | microphone on those fields | acknowledging an alert has no voice |
| Settings | switches, themes | emergency card and contacts | microphone on name, relation, allergies, conditions | phone numbers and age are typed |
| Messages (both sides) | quick replies, Send, "seen" | typed message | microphone on the box | the person cannot yet hear a message read aloud |
| Weekly report (family) | open, print or save as PDF | none needed | none | reading it aloud is not built |
| Account | sign-in and create account buttons | email, password, code | microphone on the name only | by design: no voice for passwords or codes |

Microphones in text fields use the browser's own speech engine in the app's current language. What they hear only fills the
box; the person or family reads and fixes it before anything is saved. They never decide Yes or No.

## 4. Live testing with real people

Do this before any claim that Kaabil "works for patients". Two kinds of tester, always with **fictional data** and the tester's
consent, never real medicine or real health details.

**Who:** at least 5 patients or older relatives (ideally with low vision, low literacy or a stroke history, as in the product
brief) and at least 5 family members who would set it up. Telugu speakers first.

**Setup:** a phone each (their own if possible), Chrome, the public HTTPS address, a quiet room and then a room with a TV on.
One observer, no coaching. Record the screen and, with permission, the audio. Note where the person pauses, taps the wrong thing,
or asks "what does this mean?".

### Family tasks (think aloud)
1. Open the address. Say in your own words what this is. (Is the landing page clear?)
2. Try the demo without an account. Then create an account and sign in.
3. Set up the person: name, language, what is hard, two medicines. Once by typing, once by the microphone.
4. Pair the person's phone with the code.
5. Find out whether today's dose was taken. Acknowledge an alert.
6. Add a medicine by the microphone, then see it appear on the person's phone.

### Patient tasks
1. Answer the reminder: say yes, say "not yet", say "yes, later" (should be asked again), say nothing.
2. Do the same with the buttons, and by typing.
3. Say "I have chest pain" (practice only): does the emergency screen make sense?
4. Add a medicine yourself by speaking. Does the family see it?

### What we record per task
Completed without help (yes/no), time taken, mode used (voice/buttons/typing), errors, what they said they expected, and one
word for how it felt. For voice: what was said, what the engine heard, and whether the rules decided correctly.

### Pass marks (to be agreed before the first session)
- 4 of 5 family testers finish setup and pairing unaided.
- 4 of 5 patients answer a dose correctly by at least one mode, and no tester is told "yes" when they said "later".
- Zero cases where the app records a dose the person did not confirm.
- Every failure is written up as an issue with the recording attached, and fixed or consciously deferred.

## 5. After each session
Add what was found to the issue list, update section 3's gaps, and re-run `pnpm e2e` so a fix does not break something else.
