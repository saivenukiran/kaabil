import { defineLanguage } from '../language';

// Draft: requires native-speaker and clinical safety review.
export const bn = defineLanguage({
  code: "bn", name: "Bengali", nativeName: "বাংলা", locale: "bn-IN",
  scripts: [[0x0980, 0x09FF]], review: 'draft',
  messages: {
    remind: (v) => `${v.address}, ${v.name} ${v.strength}, ওষুধ খাওয়ার সময় হয়েছে।`,
    confirm_log: () => "এটি কি নথিভুক্ত করব?",
    logged: () => "নথিভুক্ত করেছি।",
    snooze: () => "দশ মিনিট পরে আবার মনে করিয়ে দেব।",
    already_logged: () => "আগেই নথিভুক্ত করেছি।",
    not_logged: () => "ঠিক আছে, নথিভুক্ত করিনি।",
    clarify: () => "ঠিক শুনতে পাইনি। ওষুধ খেয়েছেন?",
    escalated: () => "আপনার পরিবারকে জানিয়েছি।",
    emergency: () => "জরুরি অবস্থা হতে পারে। 112 নম্বরে ফোন করুন।",
    buttons: () => "অনুগ্রহ করে বোতাম ব্যবহার করুন।",
    help: () => "বলুন: খেয়েছি, এখনও নয়, হ্যাঁ অথবা না।",
    stopped: () => "ঠিক আছে, থামিয়েছি।",
  },
  stateWords: {"listening": "শুনছি", "thinking": "ভাবছি", "done": "হয়েছে", "ready": "প্রস্তুত"},
  buttonWords: {"yes": "হ্যাঁ", "no": "না", "start": "শুরু"},
  words: {"yes": ["হ্যাঁ", "হ্যা"], "no": ["না", "নয়", "নেই"], "noSuffix": ["নি"], "claim": ["খেয়েছি", "খেয়েছি"], "later": ["পরে", "এখনও"], "stop": ["থামো"], "help": ["সাহায্য"], "repeat": ["আবার বলুন"], "emergency": ["বুকে ব্যথা", "আমি পড়ে গেছি"]},
  ui: {"startHint": "ফোনকে বলতে ও শুনতে দিতে একবার চাপুন", "tryHint": "08:00 পৌঁছাতে ডেমোর সময় এগিয়ে দিন।", "typedLabel": "কথা কাজ না করলে টাইপ করুন", "typedPlaceholder": "ওষুধ খেয়েছি", "send": "পাঠান", "sos": "SOS", "disclaimer": "এটি চিকিৎসা যন্ত্র নয়", "close": "বন্ধ করুন", "speakAria": "বলুন", "micBlocked": "মাইক্রোফোন বন্ধ আছে। বোতাম ব্যবহার করুন বা টাইপ করুন।", "micUnsupported": "এই ব্রাউজার শুনতে পারে না। বোতাম ব্যবহার করুন বা টাইপ করুন.", noVoice: (name) => `এই ডিভাইসে ${name} কণ্ঠ নেই। শব্দগুলি পর্দায় দেখা যাবে।`},
});
