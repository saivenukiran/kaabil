/**
 * Phrase packs for further languages: Yes and No words and the numbers 1 to 5.
 * PLACEHOLDER DATA. These are not used by the dose logic yet and have not been reviewed
 * by native speakers. They exist so the language list and the data shape are in place.
 * To turn a pack into a working language, write `languages/<code>.ts`, add it to LANGUAGES,
 * and delete its row here (see languages/README.md).
 */
export interface PhrasePack {
  code: string;
  name: string;
  yes: string;
  no: string;
  numbers: string[];
  status: 'placeholder';
}

export const PHRASE_PACKS: PhrasePack[] = [
  { code: 'mr', name: 'Marathi', yes: 'हो', no: 'नाही', numbers: ['एक', 'दोन', 'तीन', 'चार', 'पाच'], status: 'placeholder' },
  { code: 'gu', name: 'Gujarati', yes: 'હા', no: 'ના', numbers: ['એક', 'બે', 'ત્રણ', 'ચાર', 'પાંચ'], status: 'placeholder' },
  { code: 'pa', name: 'Punjabi', yes: 'ਹਾਂ', no: 'ਨਹੀਂ', numbers: ['ਇੱਕ', 'ਦੋ', 'ਤਿੰਨ', 'ਚਾਰ', 'ਪੰਜ'], status: 'placeholder' },
  { code: 'or', name: 'Odia', yes: 'ହଁ', no: 'ନା', numbers: ['ଏକ', 'ଦୁଇ', 'ତିନି', 'ଚାରି', 'ପାଞ୍ଚ'], status: 'placeholder' },
];
