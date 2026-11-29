import { defineLanguage } from '../language';

// Draft: requires native-speaker and clinical safety review.
export const hi = defineLanguage({
  code: "hi", name: "Hindi", nativeName: "हिन्दी", locale: "hi-IN",
  scripts: [[0x0900, 0x097F]], review: 'draft',
  messages: {
    remind: (v) => `${v.address}, ${v.name} ${v.strength}, दवा लेने का समय है।`,
    confirm_log: () => "क्या मैं इसे दर्ज करूँ?",
    logged: () => "दर्ज कर दिया।",
    snooze: () => "मैं दस मिनट बाद फिर याद दिलाऊँगा।",
    already_logged: () => "पहले ही दर्ज कर दिया है।",
    not_logged: () => "ठीक है, दर्ज नहीं किया।",
    clarify: () => "मैं ठीक से सुन नहीं पाया। क्या आपने दवा ली?",
    escalated: () => "मैंने आपके परिवार को बता दिया है।",
    emergency: () => "आपात स्थिति हो सकती है। 112 पर कॉल करें।",
    buttons: () => "कृपया बटन इस्तेमाल करें।",
    help: () => "कहें: ले ली, अभी नहीं, हाँ या नहीं।",
    stopped: () => "ठीक है, रोक दिया।",
  },
  stateWords: {"listening": "सुन रहा हूँ", "thinking": "सोच रहा हूँ", "done": "हो गया", "ready": "तैयार"},
  buttonWords: {"yes": "हाँ", "no": "नहीं", "start": "शुरू करें"},
  words: {"yes": ["हाँ", "हां"], "no": ["नहीं", "नही", "मत"], "noSuffix": [], "claim": ["ली", "लिया"], "later": ["बाद", "अभी"], "stop": ["रुको"], "help": ["मदद"], "repeat": ["फिर से कहो"], "emergency": ["सीने में दर्द", "मैं गिर गया"]},
  ui: {"startHint": "फ़ोन को बोलने और सुनने देने के लिए एक बार दबाएँ", "tryHint": "08:00 तक पहुँचने के लिए डेमो समय आगे बढ़ाएँ।", "typedLabel": "आवाज़ काम न करे तो लिखें", "typedPlaceholder": "मैंने दवा ली", "send": "भेजें", "sos": "SOS", "disclaimer": "यह चिकित्सा उपकरण नहीं है", "close": "बंद करें", "speakAria": "बोलें", "micBlocked": "माइक्रोफ़ोन बंद है। बटन दबाएँ या लिखें।", "micUnsupported": "यह ब्राउज़र सुन नहीं सकता। बटन दबाएँ या लिखें।", noVoice: (name) => `इस डिवाइस पर ${name} आवाज़ उपलब्ध नहीं है। शब्द स्क्रीन पर दिखेंगे।`},
});
