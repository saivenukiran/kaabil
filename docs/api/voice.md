# Voice: hearing, deciding, speaking, and the family's own voice

How Kaabil listens to the person, decides what they meant, and speaks to them, and what is built, what is tested and what is not. The endpoints are in [endpoints.md](endpoints.md) (area "Voice").

## The four jobs, kept apart on purpose

| Job | Who does it | Why it is separate |
|---|---|---|
| **Hearing**: sound to text | The browser's speech recognition (Web Speech API), on the person's phone. A cloud model is possible later (below) | A model only supplies *text*. It never decides |
| **Deciding**: text to meaning | **Word rules** in `@kaabil/core` (`interpret`): fixed lists of words per language | A confident but wrong guess by a model must never log a dose. Uncertainty is never a Yes |
| **Speaking**: meaning to sound | The browser's text to speech, or a **recording by a family member** | Kaabil says only its 12 fixed messages, so it cannot say something we did not write |
| **Looking after the answer** | The dose dialogue (`dialogue.ts`), a pure state machine | Same rules in tests, in the browser and in a future phone app |

## Hearing

`@kaabil/voice` holds one `SpeechPort` interface with `speak`, `listen` and `cancel`. The browser implementation (`WebSpeechPort`) uses `speechSynthesis` and `SpeechRecognition`; tests use `ScriptedPort`, which plays back a script.

| Detail | Value |
|---|---|
| Recognition language | The language file's locale (`te-IN`, `en-IN`) |
| The microphone opens | 300 ms after Kaabil stops speaking, so it never hears itself (`speak` also stops listening) |
| It waits for an answer | 6 seconds. After two silences or two unclear answers the large Yes and No buttons appear |
| Needs | A secure page: `https` or `localhost`. On a plain `http://` address a phone blocks the microphone |
| Where it works | Chrome on a computer is what we have tested; Chrome on a phone is the target, and its first real-phone test is still to be done. Other browsers differ: some have no speech recognition or only part of it (iPhone Safari was not tested), and then the buttons and typing do the whole job |

The turn loop that does speak, listen, decide is `createVoiceLoop` in `@kaabil/voice` (no framework; the React app has the same loop as a hook).

## Deciding: the word rules

`interpret(text)` returns one of: `emergency`, `stop`, `help`, `repeat`, `claim` ("I took it"), `yes`, `no`, `notyet`, `mixed` (a Yes and a No together), `unclear`. The lists live in one file per language (`packages/core/src/i18n/languages/te.ts`, `en.ts`); the rules merge all languages, so a sentence that mixes Telugu and English is understood.

- An **emergency** phrase is checked first and beats everything. Telugu emergency phrases match as parts of words, because Telugu words carry endings.
- Telugu **negation is a verb ending** (`వేసుకోలేదు`, "did not take"), so words ending in `లేదు`, `లేను`, `లేవు` or `లేరు` count as No. Any No beats any Yes or claim.
- A dose is logged only after a **claim and an explicit Yes**. A bare Yes is not enough.
- The speech model's confidence is not used: text in, intent out.

Full rules and the dialogue table are in `docs/SPECS.md` sections 4 and 5. The Telugu words are drafts, not yet reviewed by a native speaker.

## Speaking

| Detail | Value |
|---|---|
| Voice | The installed voice for the language's locale (`pickVoice`), spoken at 0.85 speed so an elder can follow |
| No voice for the language | Common for Telugu on a PC. The sentence is shown large on screen instead, and the dose flow still works. The Voice check tab in the app shows what a device has |
| The first sound | Browsers allow speech only after a tap, so the app asks for one tap to start |
| What can be said | One of 12 fixed messages (`remind`, `confirm_log`, `logged`, `snooze`, `already_logged`, `not_logged`, `clarify`, `escalated`, `emergency`, `buttons`, `help`, `stopped`), with the person's name, the medicine and the strength filled in |

## The family's own voice (custom voice)

A family member records their own voice reading one of Kaabil's sentences, and the person's phone plays that recording instead of the synthetic voice. It is the one place audio is stored, so it has its own rules.

**The flow**

1. `GET /api/care/groups/:id/voice` lists the sentences for this person, in their language, with their name and medicines filled in. Each has a `textHash` (the first 16 hex characters of SHA-256 of `language|sentence`) and `clip` (null until recorded).
2. The family member ticks the consent box and records one sentence. In the browser the recording is processed (below), then `PUT /api/care/groups/:id/voice/:textHash` uploads it with the header `x-voice-consent: yes`.
3. The server checks the consent header, the audio type, that the first bytes match the type, the size (200 bytes to 1.5 MB), and that the hash is a sentence Kaabil says to this person. Anything else is refused. It then stores the audio with the sentence, replacing an earlier recording, and tells the person's phone with a `voice` event.
4. The phone calls `GET /api/device/voice`, which lists the recordings it may play **with the sentence each one says**, and fetches the audio from `GET /api/device/voice/:hash/audio`.
5. When the phone is about to say a sentence, `ClipSpeechPort` looks for a recording of exactly that sentence (language and text must match). If there is one it plays it; if not, or if the recording cannot play, the synthetic voice speaks. **There is never silence.**
6. If the sentence changes (a medicine is renamed or its strength changes) the old recording is retired: it is no longer listed or served, and the family sees the new sentence needs recording.
7. The family can delete one recording or all of them (`DELETE .../voice/:hash`, `DELETE .../voice`). Recordings also go when the care group is deleted.

**Where it plays.** Both the test page and the React app's person screen play the recordings. In the React app this happens when the browser is paired as the person's phone (`apps/web/src/voice/familyClips.ts`): it loads the list and audio after pairing, checks again every 60 seconds (a recording that is replaced has a new size, so it is fetched again), and forgets everything when the phone is unpaired. A failed request keeps what was loaded. This is the fallback for a phone with no Telugu voice installed: the sentences the family recorded are heard, and every other sentence is shown on screen. Checked in a real browser on 2026-11-30: after pairing, the recording was fetched, and tapping Start called play on it for the `help` sentence. **Not built yet:** a recorder in the React app's family screen (families record on the test page), and playback on the Flutter app.

**Processing in the browser** (`processRecording` in `@kaabil/voice`, before upload): decode, mix to mono, trim the silence at both ends (anything quieter than 45 dB below the loudest sound counts as silence; 80 ms are kept around the speech), bring the loudest sound to -1 dB (never boosting by more than 12 times, so room noise is not turned into loud noise), resample to 16 kHz, write 16-bit WAV. At most 15 seconds; a recording with nothing said is refused with a plain message. A five-second sentence comes to about 160 KB. This also means every phone can play it, whatever its microphone recorded.

**Rules**

- Kaabil still says only its fixed messages. A recording is looked up *by the sentence*, never the other way round, so a recording cannot make Kaabil say something new.
- Nothing is stored without the recorder's consent, and it can be deleted at any time.
- It is the family member's own voice. The person's voice is never recorded or stored.
- Making synthetic speech *in* a family member's voice (voice cloning) is **not built**. It would need the voice owner's explicit consent, a provider whose terms allow it and a clear label on screen (issue 198).

## Cloud speech to text: the server route (no app calls it yet)

`POST /api/device/stt?lang=te` turns **one short spoken answer into text** for the person's paired phone. The body is the audio itself (up to 1.5 MB, `audio/wav`, `webm`, `ogg`, `mp4` or `mpeg`). The server tries its providers in order and returns `{ "text": "…", "provider": "sarvam" }`. The word rules in `@kaabil/core` still decide what the text means; a provider only supplies words.

| Provider | Set by | Notes |
|---|---|---|
| `sarvam` | `SARVAM_API_KEY` | Sarvam speech to text, model `saaras:v4`, language `te-IN`, `en-IN` and the other Indian languages |
| `custom` | `SPEECH_CUSTOM_URL` (and `SPEECH_CUSTOM_TOKEN`) | A speech service of our own: the server posts the audio to that address and expects `{ "text": "…" }` back. It must be `https`, unless it runs on this machine or on the compose network (a name with no dots, such as `http://stt:9000`) |
| `openai` | `OPENAI_API_KEY` | Model `gpt-transcribe`. **Only ever the last resort** |

- **Order:** `SPEECH_ORDER`, default `sarvam,custom,openai`. A provider with no key or address is skipped. The server refuses to start if `openai` is not last, a name is unknown or one is repeated. A provider that fails or takes longer than `SPEECH_TIMEOUT_MS` (8 s) hands over to the next; if all fail the answer is `502 speech_unavailable` and the app uses its buttons and typing.
- **Consent:** the audio goes to another company, so the call needs the header `x-speech-consent: yes`, which the app sends only after it has asked the person or their family. The typed client makes this explicit: `client.voice.stt(audio, lang, { consented: true })`.
- **Privacy:** the audio is held in memory for the call and not stored. The log has the provider, the size and the time, never the audio, the words or a key. The first bytes must match the audio type (else `400 not_audio`), so junk never reaches a paid provider. A transcript is cut at 300 characters so a long speech can never be read as an answer.
- **Cost guard:** 12 calls a minute per phone, `SPEECH_MAX_CALLS_PER_DEVICE_PER_DAY` (200) per phone and `SPEECH_MAX_CALLS_PER_DAY` (2,000) for the server, counted per UTC day. Over a cap the answer is `429 speech_limit`.
- **Status:** `GET /api/voice/status` says `stt: "ready"` and lists the provider names (never a key) when at least one is set up, else `key not set`.
- **Tested** with fake providers only (order, fallback, a provider that hangs, caps, consent, the log). No test and no smoke check calls a real provider, and no key is in the repository.
- **Not built:** a screen that asks for consent and calls it, text to speech in the cloud, and any use of the route by the apps.

## Cloud voice (Vertex AI): tested, not a provider

We did test whether a fast Vertex AI Gemini model could recognise Telugu answers, on 40 fictional phrases spoken by a synthetic voice (clean and with added noise):

| Model | Same Yes/No decision, clean / noisy | Median time | Note |
|---|---|---|---|
| `gemini-3-flash-preview` (global region) | 82.5% / 80% | 1.5 s | Best and fastest; a preview model |
| `gemini-2.5-flash` | 80% / 65% | 3.1 s | |
| `gemini-2.5-flash-lite` | 57.5% / 60% | 3 s | Not usable: made up long text on one-second clips, and two false Yes in noise |

How far to trust it: the audio was synthetic and from one voice, the 40 phrases were drafted by us and not checked by a native speaker, and cost was not computed. It is a rough upper bound, never a claim about real elders. The test also found Telugu spelling variants the word rules did not know (chest pain with a short vowel was not an emergency); they are fixed.

If it is added, the design is: browser recognition first, the cloud only after two failures; the server holds the key and only sends text back; **the word rules still decide**; a transcript far longer than a short clip can hold is rejected; the buttons stay as the way out. **It would send the elder's voice to a third party**, which needs the owner's decision and a plain notice first. The harness, results and write-up are in the internal repository under `research/vertex-telugu-stt`.

## Troubleshooting

| What you see | Why, and what to do |
|---|---|
| The microphone does nothing on a phone | The page is on a plain `http://` address. Use `https` (the Cloudflare address) or `localhost` |
| The sentence appears but nothing is spoken | No voice for that language on the device (Telugu is often missing). Read it on screen, or have a family member record it |
| "Tap to start" | Browsers allow sound only after a tap. Tap once |
| Recognition does not work | This browser may not support it (use Chrome, on a phone or a computer), or the microphone was refused. Use the Yes and No buttons or type |
| A recording was refused | Check the consent box was ticked, the file is audio, it is under 1.5 MB and under 15 seconds, and the sentence still exists (a renamed medicine changes it) |
| A recording stopped being played | Its sentence changed, so it was retired. Record the new sentence |
| Live updates arrive late | A proxy is holding the stream back. The client switches to polling after three seconds by itself |
