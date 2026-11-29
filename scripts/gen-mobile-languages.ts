// Writes apps/mobile/lib/languages.g.dart from the language files in packages/core, so the
// Flutter app says exactly what the web app says and nobody types a translation twice.
//
//   pnpm exec tsx scripts/gen-mobile-languages.ts           write the file
//   pnpm exec tsx scripts/gen-mobile-languages.ts --check   exit 1 if it is out of date
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LANGUAGES, MESSAGE_KEYS, render, ui } from '../packages/core/src/index';

const out = fileURLToPath(new URL('../apps/mobile/lib/languages.g.dart', import.meta.url));
// Placeholders the Dart side fills in (see Lang.say).
const vars = { address: '{address}', name: '{name}', strength: '{strength}' };
const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\$/g, '\\$')}'`;

const body = LANGUAGES.map((l) => {
  const messages = MESSAGE_KEYS.map((k) => `      ${q(k)}: ${q(render(l.code, k, vars))},`).join('\n');
  const first = (list: readonly string[], what: string) => {
    const w = list[0];
    if (!w) throw new Error(`${l.code}: no ${what} word`);
    return q(w);
  };
  return `  Lang(
    code: ${q(l.code)},
    name: ${q(l.name)},
    nativeName: ${q(l.nativeName)},
    draft: ${l.review === 'draft'},
    listening: ${q(l.stateWords.listening)},
    thinking: ${q(l.stateWords.thinking)},
    done: ${q(l.stateWords.done)},
    ready: ${q(l.stateWords.ready)},
    yes: ${q(l.buttonWords.yes)},
    no: ${q(l.buttonWords.no)},
    start: ${q(l.buttonWords.start)},
    claim: ${first(l.words.claim, 'claim')},
    later: ${first(l.words.later, 'later')},
    repeat: ${first(l.words.repeat, 'repeat')},
    stop: ${first(l.words.stop, 'stop')},
    close: ${q(ui(l.code, 'close'))},
    disclaimer: ${q(ui(l.code, 'disclaimer'))},
    startHint: ${q(ui(l.code, 'startHint'))},
    messages: {
${messages}
    },
  ),`;
}).join('\n');

const dart = `// GENERATED from packages/core/src/i18n/languages by scripts/gen-mobile-languages.ts. Do not edit:
// change the language file in packages/core and run the script again.
// Non-English languages are drafts that need native-speaker review.

/// One language, as the person hears and sees it.
class Lang {
  const Lang({
    required this.code,
    required this.name,
    required this.nativeName,
    required this.draft,
    required this.listening,
    required this.thinking,
    required this.done,
    required this.ready,
    required this.yes,
    required this.no,
    required this.start,
    required this.claim,
    required this.later,
    required this.repeat,
    required this.stop,
    required this.close,
    required this.disclaimer,
    required this.startHint,
    required this.messages,
  });

  final String code, name, nativeName;
  final bool draft;

  /// State words, button words and the first word of each phrase list the rules match.
  final String listening, thinking, done, ready, yes, no, start, claim, later, repeat, stop;
  final String close, disclaimer, startHint;

  /// Every sentence Kaabil may speak, with {address}, {name} and {strength} still to fill in.
  final Map<String, String> messages;

  /// A spoken sentence, for example say('remind', address: 'అమ్మ', name: 'Metformin', strength: '500').
  String say(String key, {String address = '', String name = '', String strength = ''}) => (messages[key] ?? key)
      .replaceAll('{address}', address)
      .replaceAll('{name}', name)
      .replaceAll('{strength}', strength);
}

const languages = <Lang>[
${body}
];
`;

if (process.argv.includes('--check')) {
  const current = readFileSync(out, 'utf8');
  if (current !== dart) {
    console.error('apps/mobile/lib/languages.g.dart is out of date: run pnpm exec tsx scripts/gen-mobile-languages.ts');
    process.exit(1);
  }
  console.log('ok    apps/mobile/lib/languages.g.dart matches packages/core');
} else {
  writeFileSync(out, dart);
  console.log(`wrote ${out} (${LANGUAGES.length} languages)`);
}
