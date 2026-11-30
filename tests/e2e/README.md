# End-to-end tests (TestSutra)

Scripts that drive a real browser through the whole app, written for [TestSutra](https://github.com/saivenukiran/TestSutra) and generated from JavaScript so they read as a list of what a person does and sees.

```bash
docker compose up -d --build
pnpm e2e                                    # every suite against http://localhost:8080
pnpm e2e -- https://kaabil.example          # the same against another address
pnpm e2e -- --list                          # what would run, without a browser
pnpm e2e -- --check                         # TestSutra reads every script and reports mistakes, no browser
pnpm e2e -- --suite shell,setup             # some suites
pnpm e2e -- --grep @smoke                   # some tags
pnpm e2e -- --include-known                 # also run the scripts kept out for a known defect
```

TestSutra is found as `testsutra` on the PATH, or through `KAABIL_TESTSUTRA=<path to the exe>`.

## What is covered

| Suite | File | What it checks | Needs an account |
|---|---|---|---|
| shell | `suite-shell.mjs` | first run, every view's address, both navigation bars, the demo clock, seven languages, saving between visits, console and network, layout, accessibility, security headers, speed | no |
| setup | `suite-setup.mjs` | the four steps, the medicine line reader (what it accepts, what it refuses), markup and very long input | no |
| person | `suite-person.mjs` | her screen: SOS and the emergency card, the dose conversation by buttons and typing, "uncertainty is never Yes", the screens each need makes, themes | no |
| family | `suite-family.mjs` | the dashboard, empty states, adding and removing medicines, alerts, the week grid, and Settings | no |
| everyday | `suite-everyday.mjs` | everyday reminders: the family adds and removes them, the person answers Done or Not today, My day, How I feel today, the phone tiles (two scripts are `@mobile`) | no |
| account | `suite-account.mjs` | sign-up and sign-in errors, the care group, pairing, a paired phone, live doses and alerts, edits kept on the server | yes |
| api | `suite-api.mjs` | every error shape, who may call what, body limits, medicine limits | some |
| misc | `suite-misc.mjs` | the test panel, the roadmap, the voice check | no |
| resilience | `suite-misc.mjs` | run with `--provoke`: the server down, answering 500, slow | no |
| testpage | `scripts.mjs` | the two-phone test page at `/test/` (dose, SOS, custom voice, calls) | yes |

Scripts tagged `@cloud` make a real throwaway account on the server (an `example.test` address and a random password made in the browser, never written down). The server allows 10 sign-ups, sign-ins and pairings a minute for everyone behind one address, so they run one at a time. Do not point them at a server you do not own.

## Passes: the same scripts in another setting

TestSutra's run options turn one suite into several checks.

```bash
KAABIL_E2E_GLOBAL="--device iphone-15"      pnpm e2e -- --grep @mobile     # a phone-sized screen
KAABIL_E2E_GLOBAL="--color-scheme dark"     pnpm e2e -- --grep @ui         # dark mode
KAABIL_E2E_GLOBAL="--reduced-motion reduce" pnpm e2e -- --grep @motion     # the mascot must not move
KAABIL_E2E_RUN="--keyboard-only"            pnpm e2e -- --grep @smoke      # every click by keyboard
KAABIL_E2E_RUN="--provoke server-error=*/api/*" pnpm e2e -- --suite resilience
KAABIL_E2E_RUN="--trace"                    pnpm e2e                       # then: testsutra acr test-results/ui --product Kaabil
```

`testsutra generate --url <address> --link-audit --performance --click-effects --must-refuse` crawls the app and writes more scripts; `testsutra coverage` says which controls no script touches.

## Known defects

A script that fails because of a defect in the app (not in the script) carries `fixme` with the finding's id and is listed but not run. `--include-known` runs them. Remove the `fixme` when the defect is fixed.

## Notes for writing scripts

- Addresses are written against `http://localhost:8080`; `run.mjs` swaps in the address under test.
- TestSutra 0.8.2 does not accept `${var:NAME}` in a `fill` value or inside an expression (its issue #538), so values made during a run are kept in the test browser's `localStorage` (`remember`, `stored`, `setField` in `lib.mjs`).
- `fill` with an empty value does not reach a React field in 0.8.2 (its issue #526, fixed after 0.8.2): use `clear` from `lib.mjs`.
- `assert_accessible` reads the buttons inside a closed `<details>` as empty (its issue #539): the accessibility scripts open the demo panel first.
- `api_request` goes through the page's `fetch`, so it cannot set `Origin` (its issue #540).
