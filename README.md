# Kaabil Hain Hum

A voice-first companion for people who depend on family to operate their phone: elders, people with low vision or low literacy, and patients recovering from a stroke or living with diabetes. The person talks to the app, mostly in Telugu; a relative sees what happened on a family dashboard.

This is the **Round 2 prototype**, on a real backend. A family member signs in, pairs the person's phone with a one-time code, and sees doses, alerts, messages and the person's answers arrive live. Working today: medicine reminders and dose logging by voice, buttons or typing; everyday reminders (a walk, water, an appointment) that the person answers with Done or Not today; messages both ways; a weekly report; family roles; and a simple home for the person. Pill check, link guard, a daily check-in that Kaabil asks by itself, push alerts and cloud speech inside the screens are labelled placeholders. The full product is built at the finale.

Try it with no install and no account: <https://kaabil.saivenukiran.workers.dev>.

Watch the 2.5-minute demo video: <https://youtu.be/5zLX8T2JPDg>.

## Run it

You need Docker. No API keys and no `.env` file are needed.

```bash
docker compose up --build
```

This starts four services: `init` writes random secrets (database password, session secret) into a volume on first start, `db` is Postgres (not reachable from outside), `api` is the backend, and `web` serves the app on one port and proxies `/api` to the backend. `docker compose down -v` removes the data and the secrets for a clean start.

Open <http://localhost:8080> in Chrome (it uses the browser's speech recognition; `localhost` counts as a secure page, so the microphone works). A phone on the same network sees a plain `http://` address, which is not a secure page, so its microphone is blocked there; use a tunnel with HTTPS for a two-phone demo, and set `KAABIL_BASE_URL` and `KAABIL_TRUSTED_ORIGINS` to that address.

### Voices: what a tester needs to install

Kaabil speaks with the text-to-speech that comes with your phone or browser. It does not ship voices of its own, and a Telugu voice is not installed on every device. Without one the app still works: the sentence is shown on the screen in large text, and the Yes and No buttons and the text box work. To hear Kaabil in Telugu, add a Telugu voice once:

| Your device | What to do |
|---|---|
| Android phone (Chrome) | Open Settings and find the text-to-speech output setting (it is under System, Languages and input, and the names vary by phone). Choose Google, install the voice data for Telugu, then reload the page. |
| iPhone or iPad | Settings, Accessibility, Spoken Content, Voices, Telugu, then download a voice. The path can differ between iOS versions. |
| Windows, macOS or Linux (Chrome or Edge) | Add a Telugu voice in the system's speech settings if your system offers one. Windows often does not. English works with the default voice, so test in English if you have no Telugu voice. |

These steps are the general ones: menu names change between phone makers and system versions, and they have not been checked on every device.

To see what your device can do, open the **Voice check** page (Settings, then Language and voice, or `/voice-check?demo`). It shows which voice Kaabil would use in each language, plays every spoken line and tests the microphone.

Listening uses your browser's speech recognition, which in Chrome is an online service. Allow the microphone when asked. On Windows, if the microphone says the speech service refused, turn on Settings, Privacy, Speech, Online speech recognition. You can always type, or tap the buttons, instead.

The family can also record Kaabil's fixed sentences in their own voice on the test page (`/test/`); the person's phone then plays those recordings instead of a synthetic voice.

### On a phone, over HTTPS

A phone only lets a page use the microphone on an HTTPS address, so for testing the screens are served by a small Cloudflare Worker on the free plan (`packages/edge`, see its README) that forwards `/api` through a Cloudflare quick tunnel to the machine running `docker compose`. Start the stack with `KAABIL_BASE_URL` set to the Worker's address, start the tunnel, tell the Worker where it is, and open the Worker's address on the phone (`/test/` is the two-phone test page). The backend runs on one machine: if it sleeps or the tunnel stops, the page says the backend is not reachable. Use fictional data only.

### The test page

<http://localhost:8080/test/> is a plain page with the **family phone** and the **person's phone** side by side, both on the real backend. Sign up, create the care group, add `Metformin 500, 1-0-1` (or a medicine due in 2 minutes), make a pairing code (it is filled in on the person's phone), press **Remind now**, and answer with the buttons, the microphone or the text box. The family side shows the dose or alert as it happens. The family phone can also **record its own voice** reading Kaabil's sentences; the person's phone then plays that recording instead of the synthetic voice. `pnpm seed` makes a fictional demo family (Amma, Telugu, two medicines) and prints a fresh pairing code, so a demo starts in seconds. Run the three end-to-end scripts with TestSutra: `pnpm e2e` (set `KAABIL_TESTSUTRA` to the path of `testsutra-windows-x64.exe`).

### The test console

<http://localhost:8080/dev> is a plain developer page that drives the whole backend flow: sign up, create the care group, add `Metformin 500, 1-0-1`, make a pairing code, act as the person's phone (pair, log a dose, raise an alert), and watch the family side update live. It is switched on by `KAABIL_DEV_CONSOLE=1` (the default in this compose file) and must be off in any real deployment.

Check that it started and serves safely (needs Docker, or a running copy):

```bash
pnpm smoke                          # builds and starts the image, checks it, stops it
pnpm smoke http://localhost:8080 # checks a copy that is already running
```

Without Docker (Node 24):

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm test           # unit and API tests (the API tests run on an in-process Postgres, no Docker needed)
pnpm build      # typecheck + production build
```

## Try the core flow (about 90 seconds)

1. Open **Side by side**, so the person screen and the family dashboard are visible together.
2. Tap the big start button once. It unlocks speech and the microphone.
3. Press **Advance 1 min** until the demo clock reaches 08:00. Kaabil speaks the reminder in Telugu.
4. Say **"వేసుకున్నాను"**. Kaabil asks **"నమోదు చేయనా?"**. Say **"అవును"**. The dose appears as taken on the family side.
5. Try the edge cases: say **"ఇంకా లేదు"** (snoozed 10 minutes), say nothing and press **Advance 10 min** twice (the family gets a missed-dose alert), claim the dose again (refused and flagged), say **"ఛాతీ నొప్పి"** (a 112 button appears and the family is alerted).
6. No microphone or no Telugu voice on your device? The same flow works with the Yes/No buttons and the text box.

The **Test panel** tab runs 12 scripted scenarios and shows expected versus actual. The **Voice check** tab, opened on a phone, shows which voice Kaabil would use in each language, plays every spoken line, tests the microphone, and gives a short report to copy. The **Roadmap** tab lists what works and what is a placeholder.

## What works, and what does not (yet)

| Area | Status |
|---|---|
| Medicine reminder, spoken confirmation, dose log | Works (Telugu, English) |
| Yes/No decided by word rules, never by the speech model | Works, unit tested |
| Sign-in, care group, pairing code, plan sync, doses, alerts and live events (backend) | Works and is tested; used by the app screens, the test page and the test console |
| The app screens on the backend | Works: a signed-in family member and a paired phone share the plan, doses, alerts, messages and reminders live. With neither link the app is a local demo that keeps its state in the browser |
| Missed-dose, repeated-dose and emergency alerts | Created by the dose dialogue and stored and streamed live by the backend; push notifications are not set up |
| Family setup from text such as `Metformin 500, 1-0-1` | Works |
| Everyday reminders (walk, water, meal, appointment, bill), My day, How I feel today | Works: Done or Not today, no alert. Not read aloud in the family's voice yet |
| Messages between the family and the person, the weekly report, family roles and invitations | Works |
| Family recordings of Kaabil's fixed sentences, played to the person | The backend works (stored with consent, deletable); the family records them on the test page `/test/` |
| Voice and video calls | Work on the test page `/test/`; not in the app screens |
| Android app (`apps/mobile`, Flutter) | Written and tested in Flutter; the widgets and the SOS button have not been run on a real phone |
| Pill check, link guard, a daily check-in that Kaabil asks by itself | Placeholders |
| Cloud speech to text (Sarvam) | Built on the server and tested with a real clip; the app screens do not call it yet. Text to speech and the vision model are "key not set" placeholders |
| Nine more language packs | Data only, not reviewed by native speakers |
| Adding a language | One file: see `packages/core/src/i18n/languages/README.md` |

## Read more

| Document | For |
|---|---|
| [AGENTS.md](AGENTS.md) | How people and AI agents work in this repo: map, commands, the rules that are easy to break, git and PRs |
| [docs/PRD.md](docs/PRD.md) | Problem, users, requirements, how we will know it works, what is not verified |
| [docs/SPECS.md](docs/SPECS.md) | Architecture, the dose state machine, word rules, timings, tests, security |
| [docs/fsd/](docs/fsd/README.md) | Functional specification: every feature with acceptance criteria, prototype vs finale vs later, security between the UI and the backend |
| [docs/api/](docs/api/README.md) | The backend API: a guide, the generated reference for every endpoint (also as OpenAPI), how it is built and run |
| [tests/e2e/](tests/e2e/README.md) | The browser test scripts (TestSutra) and how to run them |

## How it is built

A [Turborepo](https://turborepo.dev) monorepo (pnpm workspaces): `apps/web` is the React app, `apps/api` is the backend, `packages/core` is the pure logic that any future app can reuse, `packages/contract` holds the request and response schemas and a typed client shared by the app and the API, and `packages/db` is the database schema and migrations. `apps/mobile` is a Flutter prototype of the mobile design, outside the pnpm workspace.

- React 19, TypeScript (strict), Vite, Vitest for the app. The backend uses Hono, Better Auth (sign-in, sessions and the care-group roles; we do not write our own), Drizzle with Postgres, Zod and pino. Without a sign-in or a paired phone the app keeps its state in the browser (`localStorage`) and works as a local demo; with them the server holds the plan, doses, alerts, messages and reminders.
- `packages/core/src/dose/dialogue.ts` is a pure state machine for the dose conversation, with no clock, storage or speech in it. `packages/core/src/voice/words.ts` holds the Yes/No rules. Telugu negation is a verb ending, so the rules match endings such as `లేదు`, and any No beats any Yes.
- All speech goes through one `SpeechPort` interface (Web Speech API in the browser, a scripted fake in tests).

## Before you push

`pnpm install` installs a pre-push guard (`scripts/hooks/pre-push`). Before every push it checks the commits and runs typecheck, tests, the production build and, where Docker exists, the compose file and image build. It blocks pushes that contain secrets, email addresses, local paths, attribution trailers or env files, and direct pushes to `main`. GitHub Actions is not used. Run the same checks by hand with `pnpm check`.

## Team

See [CONTRIBUTORS.md](CONTRIBUTORS.md).

## Licence

All rights reserved. The code is public so it can be read (for example by the hackathon judges), but it is not open source: please do not copy, modify, redistribute or host it, or train a model on it, without the authors' written consent. See [LICENSE](LICENSE).

## Privacy and security

- The person's voice is never recorded or stored. A family member can record their own voice reading Kaabil's fixed sentences, with their consent; those recordings are stored on the server so the person's phone can play them, and can be deleted at any time. The backend keeps the family's account, the plan, dose records and alerts; it does not receive transcripts. Demo data is fictional.
- No secrets are in this repository, in the images or in the browser bundle: the compose file generates random secrets on first start. Keys for cloud speech and vision will be used only by the backend; `.env.example` lists the names with empty values.
- The person's phone has no account, password, OTP or PIN: the family member types a one-time 8-digit code that works once and expires in 10 minutes. Only hashes of codes and device tokens are stored.
- The API checks that the signed-in user belongs to the group in the path (another family's id answers 404), validates every body, refuses requests from other origins, limits pairing attempts, and sends strict headers. The compose file serves plain HTTP for local use: a public copy must sit behind HTTPS.
- Containers drop all capabilities, and the API runs as a non-root user with a read-only file system.
- Kaabil gives no medical advice, never identifies a pill by looks, and never asks for an OTP or PIN. It is not a medical device.
