// Runs the end-to-end suites against a running copy of the app with TestSutra.
//
//   docker compose up -d --build
//   pnpm e2e                                   # every suite, http://localhost:8080
//   pnpm e2e -- https://kaabil.example         # another address, for example the public one
//   pnpm e2e -- --suite shell,setup            # only some suites (see SUITES below)
//   pnpm e2e -- --grep @smoke                  # only scripts with a tag (--grep-invert @cloud leaves them out)
//   pnpm e2e -- --name "AC-1[2-7]"             # only scripts whose name matches
//   pnpm e2e -- --list                         # what would run, without a browser
//   pnpm e2e -- --include-known                # also run the scripts kept out for a known defect (their `fixme` says which)
//
// Passes: the same scripts again in another setting, using TestSutra's own run options.
//   KAABIL_E2E_GLOBAL="--device iphone-15"      pnpm e2e -- --grep @mobile     # a phone-sized screen
//   KAABIL_E2E_GLOBAL="--color-scheme dark"     pnpm e2e -- --grep @ui         # dark mode
//   KAABIL_E2E_GLOBAL="--reduced-motion reduce" pnpm e2e -- --grep @motion
//   KAABIL_E2E_RUN="--keyboard-only"            pnpm e2e -- --grep @smoke      # every click by keyboard
//   KAABIL_E2E_RUN="--provoke server-error=*/api/*" pnpm e2e -- --suite resilience
//   KAABIL_E2E_RUN="--trace"                    pnpm e2e                       # then: testsutra acr test-results --product Kaabil
//
// Scripts tagged @cloud make a real account on the server. The server allows 10 sign-ups, sign-ins and
// pairings a minute for everyone behind one address, so they run one at a time; the rest run in parallel
// (KAABIL_E2E_WORKERS, default 3). Do not point @cloud scripts at a server you do not own.
//
// KAABIL_E2E_ATTACH=<DevTools address> drives a browser that is already running (for example one started with
// a fake microphone) and runs only the scripts that need a microphone; without it those are skipped.
// TestSutra is found as `testsutra` on the PATH, or through KAABIL_TESTSUTRA=<path to the exe>.
// Exit codes: 0 every script passed, 1 a script failed, 2 it could not run (no TestSutra, or nothing at the address).
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { SCRIPTS as TWO_PHONE } from './scripts.mjs';
import { SHELL } from './suite-shell.mjs';
import { SETUP } from './suite-setup.mjs';
import { PERSON } from './suite-person.mjs';
import { FAMILY, SETTINGS } from './suite-family.mjs';
import { ACCOUNT } from './suite-account.mjs';
import { API } from './suite-api.mjs';
import { MISC, RESILIENCE } from './suite-misc.mjs';
import { EVERYDAY } from './suite-everyday.mjs';
import { VOICE } from './suite-voice.mjs';

const SUITES = {
  shell: SHELL,
  setup: SETUP,
  person: PERSON,
  family: FAMILY,
  everyday: EVERYDAY,
  voice: VOICE,
  settings: SETTINGS,
  account: ACCOUNT,
  api: API,
  misc: MISC,
  resilience: RESILIENCE,
  // The two-phone test page at /test/, as before.
  testpage: TWO_PHONE.map((s) => ({ ...s, path: '/test/', tags: ['testpage', ...(s.needsMicrophone ? ['microphone'] : ['smoke'])] })),
};

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const base = (args.find((a) => /^https?:\/\//.test(a)) ?? 'http://localhost:8080').replace(/\/$/, '');
const exe = process.env.KAABIL_TESTSUTRA ?? 'testsutra';
const attach = process.env.KAABIL_E2E_ATTACH ?? '';
const workers = process.env.KAABIL_E2E_WORKERS ?? '3';
const split = (s) => (s ? s.split(/\s+/).filter(Boolean) : []);
const globalFlags = split(process.env.KAABIL_E2E_GLOBAL);
const runFlags = split(process.env.KAABIL_E2E_RUN);
const want = flag('--suite') ? flag('--suite').split(',') : Object.keys(SUITES).filter((s) => s !== 'resilience');
const grep = flag('--grep');
// The eyes blink and glance, so "the mascot does not move" holds only with reduced motion on: it runs in that run (see the top of this file), not in the default one.
const grepInvert = flag('--grep-invert') ?? (!flag('--grep') && !globalFlags.includes('--reduced-motion') ? '@motion' : undefined);
const results = flag('--output') ?? 'test-results';

const unknown = want.filter((s) => !(s in SUITES));
if (unknown.length) {
  console.log(`Unknown suite: ${unknown.join(', ')}. Suites: ${Object.keys(SUITES).join(', ')}.`);
  process.exit(2);
}

const work = join(tmpdir(), `kaabil-e2e-${Date.now()}`);
mkdirSync(work, { recursive: true });

/** A 1.6 second test "recording": quiet room, a voice-like tone with a rise and fall, quiet room. 16 kHz mono 16-bit. */
function toneWav() {
  const rate = 16_000;
  const total = Math.round(rate * 1.6);
  const pcm = Buffer.alloc(44 + total * 2);
  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(36 + total * 2, 4);
  pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(rate, 24);
  pcm.writeUInt32LE(rate * 2, 28);
  pcm.writeUInt16LE(2, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36);
  pcm.writeUInt32LE(total * 2, 40);
  for (let i = 0; i < total; i++) {
    const t = i / rate;
    const inside = t > 0.3 && t < 1.3;
    const envelope = inside ? Math.sin((Math.PI * (t - 0.3)) / 1.0) : 0;
    const v = 0.15 * envelope * (Math.sin(2 * Math.PI * 220 * t) + 0.5 * Math.sin(2 * Math.PI * 440 * t));
    pcm.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return pcm;
}
const tone = join(work, 'tone.wav');
writeFileSync(tone, toneWav());

// Every script becomes one file in the work folder, in TestSutra's script format.
const chosen = want.flatMap((name) => SUITES[name].map((s) => ({ ...s, suite: name })));
const nameRe = flag('--name') ? new RegExp(flag('--name')) : null;
const usable = chosen.filter((s) => Boolean(s.needsMicrophone) === Boolean(attach) && (!nameRe || nameRe.test(s.name)));
if (!attach && usable.length < chosen.length) console.log(`Skipping ${chosen.length - usable.length} script(s) that need a microphone (set KAABIL_E2E_ATTACH, see tests/e2e/scripts.mjs).`);
// Account scripts go in their own folder, with a pause before each one (hooks.json), so they stay inside the server's sign-in rate limit.
const dirs = { cloud: join(work, 'cloud'), ui: join(work, 'ui') };
mkdirSync(dirs.cloud, { recursive: true });
mkdirSync(dirs.ui, { recursive: true });
writeFileSync(join(dirs.cloud, 'hooks.json'), JSON.stringify({ before_each: [{ type: 'wait', ms: Number(process.env.KAABIL_E2E_PAUSE_MS ?? 20000) }] }));
const dir = work;
usable.forEach((s, i) => {
  const script = {
    id: randomUUID(),
    name: s.name,
    url: `${base}${s.path ?? '/'}`,
    created_at: new Date().toISOString(),
    requirements: s.requirements ?? [],
    tags: [...new Set([...(s.tags ?? []), s.suite])],
    ...(s.each ? { each: s.each } : {}),
    // A script that fails for a known defect carries `fixme` and is listed but not run; --include-known runs it anyway.
    ...(s.fixme && !args.includes('--include-known') ? { fixme: s.fixme } : {}),
    ...(s.skip ? { skip: s.skip } : {}),
    version: 1,
    // A step that waits for something gets 8 s unless the script says more: a missing element then fails in 8 s, not 30.
    steps: JSON.parse(JSON.stringify(s.steps).replaceAll('${TONE}', tone.replaceAll('\\', '/')).replaceAll('http://localhost:8080', base)).map((st) =>
      /^(assert_(visible|text|count|attribute|value|enabled|disabled|checked|class|url|title)|click|fill|wait_for_selector)$/.test(st.type) && st.timeout_ms === undefined ? { ...st, timeout_ms: Number(process.env.KAABIL_E2E_WAIT_MS ?? 8000) } : st,
    ),
  };
  writeFileSync(join(dirs[(s.tags ?? []).includes('cloud') ? 'cloud' : 'ui'], `${String(i + 1).padStart(3, '0')}.json`), JSON.stringify(script, null, 2));
});

if (args.includes('--list')) {
  for (const s of usable) console.log(`${s.suite.padEnd(10)} ${(s.tags ?? []).map((t) => '@' + t).join(' ').padEnd(28)} ${s.name}${s.each ? `  (x${s.each.length})` : ''}`);
  console.log(`\n${usable.length} scripts (rows of "each" run once each).`);
  rmSync(work, { recursive: true, force: true });
  process.exit(0);
}

if (args.includes('--check')) {
  // TestSutra reads every script and reports what is wrong with its steps, without opening a browser.
  const r = spawnSync(exe, ['check', '--script', dir], { stdio: 'inherit' });
  rmSync(work, { recursive: true, force: true });
  process.exit(r.status ?? 2);
}

const health = await fetch(`${base}/api/health`).then((r) => r.ok).catch(() => false);
if (!health) {
  console.log(`Nothing answers at ${base}/api/health. Start the app first: docker compose up -d --build`);
  rmSync(work, { recursive: true, force: true });
  process.exit(2);
}

// The account scripts one at a time (a rate limit shared by everyone behind one address); the rest together.
const tagText = (s) => [...(s.tags ?? []), s.suite].map((t) => '@' + t).join(' ');
const picked = (s) => (!grep || new RegExp(grep).test(tagText(s))) && (!grepInvert || !new RegExp(grepInvert).test(tagText(s)));
const filters = [...(grep ? ['--grep', grep] : []), ...(grepInvert ? ['--grep-invert', grepInvert] : [])];
const tagged = (s, t) => (s.tags ?? []).includes(t);
const groups = [
  { label: 'accounts, one at a time', dir: dirs.cloud, workers: '1', out: 'cloud', has: usable.some((s) => tagged(s, 'cloud') && picked(s)) },
  { label: `everything else, ${workers} at a time`, dir: dirs.ui, workers, out: 'ui', has: usable.some((s) => !tagged(s, 'cloud') && picked(s)) },
].filter((g) => g.has);
let failed = 0;
let ran = 0;
for (const g of groups) {
  console.log(`
== ${g.label}`);
  const r = spawnSync(
    exe,
    [...globalFlags, ...(attach ? ['--attach', attach] : []), 'run', '--script', g.dir, '--url', base, '--output', join(results, g.out), '--report', 'md,json', '--no-learn', '--workers', g.workers, ...filters, ...runFlags],
    { stdio: 'inherit' },
  );
  if (r.error) {
    console.log(`Could not start TestSutra (${exe}): ${r.error.message}
Set KAABIL_TESTSUTRA to the path of testsutra-windows-x64.exe.`);
    rmSync(work, { recursive: true, force: true });
    process.exit(2);
  }
  ran += 1;
  if (r.status !== 0) failed += 1;
}
rmSync(work, { recursive: true, force: true });
console.log(failed === 0 ? `\nAll ${ran} runs passed. Reports are in ${results}/.` : `\n${failed} of ${ran} runs had failures. See ${results}/.`);
process.exit(failed === 0 ? 0 : 1);
