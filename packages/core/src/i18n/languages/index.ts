/**
 * The language registry. Non-English translations are drafts pending review.
 * To add a language: create `<code>.ts` next to this file and add it to LANGUAGES.
 * Read README.md in this folder first; `languages.test.ts` checks the new file is complete.
 */
import type { LanguageDef } from '../language';
import { en } from './en';
import { te } from './te';
import { hi } from './hi';
import { ml } from './ml';
import { ta } from './ta';
import { kn } from './kn';
import { bn } from './bn';

export const LANGUAGES = [te, en, hi, ml, ta, kn, bn] as const;

/** Union of the registered codes. It grows by itself when a language is added above. */
export type LangCode = (typeof LANGUAGES)[number]['code'];

export const DEFAULT_LANG: LangCode = 'te';

export function isLangCode(code: unknown): code is LangCode {
  return LANGUAGES.some((l) => l.code === code);
}

/** Unknown codes (for example a language removed since the state was saved) fall back to English. */
export function getLanguage(code: string, languages: readonly LanguageDef[] = LANGUAGES): LanguageDef {
  return languages.find((l) => l.code === code) ?? languages.find((l) => l.code === 'en') ?? (languages[0] as LanguageDef);
}
