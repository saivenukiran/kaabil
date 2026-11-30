# AGENTS.md

How to work in this repository, for people and for AI coding agents alike (Claude Code, Codex, Cursor, Copilot…). One file, so humans and agents follow the same rules. `CLAUDE.md` only points here. When a rule changes, change it here.

## What this is

Kaabil Hain Hum: a voice-first companion for elders and people who depend on family to run their phone. The person talks to it, mostly in Telugu; a family member sees doses and alerts on a dashboard. Round 2 is a prototype on a real backend. Working end to end: medicine reminders and dose logging by voice, buttons or typing; everyday reminders (a walk, water, an appointment) answered with Done or Not today; messages both ways; a weekly report; family roles; the person's simple home. Placeholders, all labelled: pill check, link guard, a daily check-in that Kaabil asks by itself, push alerts, cloud speech inside the screens. Read [README.md](README.md) first.

## Map

| Path | What it is | Truth for |
|---|---|---|
| `apps/web` | React 19 + Vite web app (person screen, family dashboard, settings). Mobile first. | The screens people use |
| `apps/api` | Backend: Hono, Better Auth, Drizzle + Postgres | Accounts, pairing, doses, alerts |
| `apps/testpage` | Plain two-phone test page used by the e2e scripts (`#fam-*`, `#dev-*` ids) | End-to-end tests |
| `apps/mobile` | Flutter prototype of the mobile design (not in the pnpm workspace) | Native app experiments |
| `packages/core` | Pure logic, no browser or clock: dose state machine, word rules, languages | Behaviour |
| `packages/core/src/i18n/languages/*.ts` | Every sentence Kaabil says or shows, per language | All person-facing text |
| `packages/contract` | Zod schemas and the typed client shared by web and api | The API shape |
| `packages/edge` | Cloudflare Worker that serves the screens over HTTPS for phones | Phone testing |
| `packages/db` | Drizzle schema and the SQL migrations | The tables |
| `packages/voice` | The speech port, the clip player, the turn loop and the call controller shared by the apps | Speech and calls |
| `tests/e2e` | TestSutra browser scripts, written as JavaScript (`suite-*.mjs`) | End-to-end behaviour |
| `docs/api` | The API guide and the generated endpoint reference and OpenAPI file | The API as documented |
| `docs/fsd/` | Functional spec: every feature with acceptance criteria (AC-…) and P/F/L status | What to build |
| `docs/SPECS.md`, `docs/PRD.md` | Architecture and product | Why |
| Design canvas | Doop canvas `kGad49jcIR` (Mobile, Web, Components pages; style guides pinned) | How it looks |

If the canvas and the code disagree, the code is the truth: fix the frame or open a PR, and say which.

## Commands

```bash
pnpm install          # also installs the pre-push guard (core.hooksPath)
pnpm dev              # web app on Vite; /api is proxied to localhost:8080
pnpm --filter @kaabil/api dev:lite   # the API on :8080 without Docker (in-process Postgres, dev only; if it will not start after a hard stop, delete apps/api/.pglite)
pnpm typecheck        # all packages
pnpm test             # Vitest in core, contract, voice, edge, api
pnpm build            # production builds
pnpm check            # everything the pre-push guard runs, by hand
pnpm e2e              # browser scripts (TestSutra, see tests/e2e/README.md); phone size: KAABIL_E2E_GLOBAL="--device iphone-15" pnpm e2e -- --grep @mobile
pnpm docs:check       # the numbers written in the docs match the code
pnpm exec tsx scripts/gen-api-docs.mjs     # after changing a route or a schema: regenerate docs/api (the guard checks it)
pnpm --filter @kaabil/db generate         # after changing the database schema: write the next migration
docker compose up --build   # full stack on http://localhost:8080
```

Flutter app: `cd apps/mobile && flutter analyze && flutter test && flutter run`. To connect it to the API, set Settings → Server address to your computer's address on the same Wi-Fi (for example `http://192.168.1.10:8080`), then pair with a code made by a signed-in family member.

Web and Flutter talk to the API the same way: a family member signs in (cookie session), and the person's phone pairs with a one-time code (device token). The dose conversation runs on the phone; the server keeps the plan, doses and alerts. Without either link both apps work as local demos.

Run the toolchain from the OS your `node_modules` was installed on. On Windows with WSL, run pnpm from Windows (Git Bash or `cmd`), never from the WSL shell: pnpm on Linux writes symlinks Windows Node cannot read.

## Rules that are easy to break

1. **Honest screens.** Draw and build only what the product really does. Placeholders carry a label (`[Planned]`, `placeholder`, "not set up in this prototype"). No payments, no PIN or OTP entry for the person, no "sent" for a delivery that did not happen, no "offline" claim for things that need a network. Kaabil never says a call was made: `tel:` links only open the dialler.
2. **No medical advice.** Kaabil never diagnoses, never says a symptom is safe, never identifies a pill by looks. Emergency always shows 112.
3. **Never invent Telugu (or any language).** Person-facing text comes from `packages/core/src/i18n/languages/<code>.ts`. A new line goes there, marked draft, for native-speaker review. English labels in the UI are fine. The Flutter app reads the same lines from `apps/mobile/lib/languages.g.dart`: after changing a language file run `pnpm exec tsx scripts/gen-mobile-languages.ts` (the pre-push guard checks it).
4. **Confirm before saving.** A dose is saved only after an explicit Yes in the confirm step. A mixed or unclear answer never saves.
5. **Accessibility is not optional.** Answer buttons ≥ 72 px high with ≥ 12 px between them; person-screen sentences ≥ 24 px; state shown in words or shapes, never colour alone; visible focus ring; `prefers-reduced-motion` turns motion off; SOS visible without scrolling on the person screen.
6. **The person screen adapts; it does not ask.** What the family ticks as hard (reading, seeing, hearing, remembering, touch, speaking) reshapes the person's screen. The person is never asked to pick a mode. The family screens may be dense.
7. **Privacy.** The person's audio is never stored. Use fictional data only. No real names, phone numbers or emails of real people in code, tests, fixtures or docs.
8. **Gender-neutral words.** The person Kaabil looks after can be anyone. Product text, comments, docs and tests say "the person" and "they", never "she", "her" or "his".
9. **Everyday reminders are not doses.** They have no confirm step and raise no alert. "Not today" is the person's choice: do not add a "missed reminder" alert.

## Style

- TypeScript strict. Small pure functions in `packages/core`; no clock, storage or speech there (pass them in).
- Web styling lives in `apps/web/src/styles.css` with the design tokens at the top (pastel: ground `#faf7f5`, navy ink `#23334b`, lavender `#ece3f1`). The page's Content-Security-Policy allows only same-origin fonts and images: self-host them in `apps/web/public`.
- Prefer the shortest working change. Reuse what is already in the repo before adding a dependency.
- Leave one runnable check for non-trivial logic (a Vitest case in the package, or a Flutter test).

## Git and pull requests

- Branch from `main`; never push to `main` (the guard blocks it). Open a pull request using `.github/pull_request_template.md`.
- The pre-push guard (`scripts/hooks/pre-push`) blocks: real email addresses in commits or diffs (use your `<id>+<user>@users.noreply.github.com` address), attribution trailers in commit messages (`Co-Authored-By`, "Generated with…"), secrets, local file paths, `.env` files, build output, and nested or personal `CLAUDE.md` / `MEMORY.md` files. Do not bypass it with `--no-verify` except in an emergency, and say so in the PR.
- The guard's author and trailer checks skip commits that are already on `main`. A squash merge made on github.com gives the squash commit its author's own account address, and a branch that merges `main` after one would otherwise be blocked for a commit it cannot change. New commits are still checked, and so are the diffs.
- Commit messages: Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`), one change per commit, written for a reader who was not there.

## For AI agents

- Read the relevant `docs/fsd/` chapter before changing a feature, and cite the AC you are meeting in the PR.
- Before editing the design, read the canvas style guides (`kaabil-best-practices`, `kaabil-elder-ui-foundations`, `kaabil-pastel-direction`).
- Verify, do not assume: run typecheck and tests, and look at the screen (a phone-sized screenshot) before saying a UI change is done.
- Say what you did not do. An unverified claim is worse than a gap.
- Keep personal notes, memory files and machine-specific setup out of the repo.
- Merging to `main` deploys nothing, and agents do not deploy or change the live site: the owner does.
