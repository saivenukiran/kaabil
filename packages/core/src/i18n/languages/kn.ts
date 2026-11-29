import { defineLanguage } from '../language';

// Draft: requires native-speaker and clinical safety review.
export const kn = defineLanguage({
  code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", locale: "kn-IN",
  scripts: [[0x0C80, 0x0CFF]], review: 'draft',
  messages: {
    remind: (v) => `${v.address}, ${v.name} ${v.strength}, ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯ.`,
    confirm_log: () => "ಇದನ್ನು ದಾಖಲಿಸಲೇ?",
    logged: () => "ದಾಖಲಿಸಿದ್ದೇನೆ.",
    snooze: () => "ಹತ್ತು ನಿಮಿಷಗಳ ನಂತರ ಮತ್ತೆ ನೆನಪಿಸುತ್ತೇನೆ.",
    already_logged: () => "ಈಗಾಗಲೇ ದಾಖಲಿಸಿದ್ದೇನೆ.",
    not_logged: () => "ಸರಿ, ದಾಖಲಿಸಿಲ್ಲ.",
    clarify: () => "ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿರಾ?",
    escalated: () => "ನಿಮ್ಮ ಕುಟುಂಬಕ್ಕೆ ತಿಳಿಸಿದ್ದೇನೆ.",
    emergency: () => "ತುರ್ತು ಪರಿಸ್ಥಿತಿ ಇರಬಹುದು. 112 ಗೆ ಕರೆ ಮಾಡಿ.",
    buttons: () => "ದಯವಿಟ್ಟು ಬಟನ್‌ಗಳನ್ನು ಬಳಸಿ.",
    help: () => "ತೆಗೆದುಕೊಂಡೆ, ಇನ್ನೂ ಇಲ್ಲ, ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.",
    stopped: () => "ಸರಿ, ನಿಲ್ಲಿಸಿದೆ.",
  },
  stateWords: {"listening": "ಕೇಳುತ್ತಿದ್ದೇನೆ", "thinking": "ಯೋಚಿಸುತ್ತಿದ್ದೇನೆ", "done": "ಮುಗಿದಿದೆ", "ready": "ಸಿದ್ಧ"},
  buttonWords: {"yes": "ಹೌದು", "no": "ಇಲ್ಲ", "start": "ಪ್ರಾರಂಭಿಸಿ"},
  words: {"yes": ["ಹೌದು"], "no": ["ಇಲ್ಲ", "ಬೇಡ"], "noSuffix": ["ಲಿಲ್ಲ"], "claim": ["ತೆಗೆದುಕೊಂಡೆ", "ತೆಗೆದುಕೊಂಡಿದ್ದೇನೆ"], "later": ["ನಂತರ", "ಇನ್ನೂ"], "stop": ["ನಿಲ್ಲಿಸು"], "help": ["ಸಹಾಯ"], "repeat": ["ಮತ್ತೆ ಹೇಳಿ"], "emergency": ["ಎದೆ ನೋವು", "ನಾನು ಬಿದ್ದೆ"]},
  ui: {"startHint": "ಫೋನ್ ಮಾತನಾಡಲು ಮತ್ತು ಕೇಳಲು ಒಮ್ಮೆ ತಟ್ಟಿ", "tryHint": "08:00 ತಲುಪಲು ಡೆಮೋ ಸಮಯ ಮುಂದಕ್ಕೆ ಸರಿಸಿ.", "typedLabel": "ಧ್ವನಿ ಕೆಲಸ ಮಾಡದಿದ್ದರೆ ಟೈಪ್ ಮಾಡಿ", "typedPlaceholder": "ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡೆ", "send": "ಕಳುಹಿಸಿ", "sos": "SOS", "disclaimer": "ಇದು ವೈದ್ಯಕೀಯ ಸಾಧನವಲ್ಲ", "close": "ಮುಚ್ಚಿ", "speakAria": "ಮಾತನಾಡಿ", "micBlocked": "ಮೈಕ್ರೊಫೋನ್ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ಬಟನ್ ಬಳಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.", "micUnsupported": "ಈ ಬ್ರೌಸರ್ ಕೇಳಲು ಸಾಧ್ಯವಿಲ್ಲ. ಬಟನ್ ಬಳಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.", noVoice: (name) => `ಈ ಸಾಧನದಲ್ಲಿ ${name} ಧ್ವನಿ ಇಲ್ಲ. ಪದಗಳನ್ನು ಪರದೆಯ ಮೇಲೆ ತೋರಿಸಲಾಗುತ್ತದೆ.`},
});
