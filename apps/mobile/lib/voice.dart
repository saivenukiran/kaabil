// Kaabil's voice on the phone: Android's own text-to-speech and speech recogniser through a small
// platform channel (MainActivity.kt), and the word rules that turn what was heard into an intent.
import 'dart:io' show Platform;

import 'package:flutter/services.dart';

import 'languages.g.dart';

/// Letters that Unicode NFC always splits into letter + nukta (composition exclusions), as core's
/// normalize('NFC') does. Only these matter here: speech engines already give NFC for the rest.
final _nukta = {
  for (final (c, base) in [(0x958, 0x915), (0x959, 0x916), (0x95A, 0x917), (0x95B, 0x91C), (0x95C, 0x921), (0x95D, 0x922), (0x95E, 0x92B), (0x95F, 0x92F)])
    String.fromCharCode(c): String.fromCharCodes([base, 0x93C]),
  for (final (c, base) in [(0x9DC, 0x9A1), (0x9DD, 0x9A2), (0x9DF, 0x9AF)]) String.fromCharCode(c): String.fromCharCodes([base, 0x9BC]),
};

/// The same steps as normalize() in packages/core/src/voice/words.ts.
String normalize(String text) => text
    .replaceAllMapped(RegExp(_nukta.keys.join('|')), (m) => _nukta[m[0]]!)
    .toLowerCase()
    .replaceAll(RegExp('[‌‍]'), '')
    .replaceAll(RegExp(r'[^\p{L}\p{M}\p{N}\s]', unicode: true), ' ')
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim();

/// A port of interpret() in packages/core/src/voice/words.ts, over the generated [wordLists].
/// Anything not clearly understood is "unclear" or "mixed": uncertainty never counts as Yes.
/// test/interpret_cases.g.dart (generated from core) keeps the two in step.
String interpret(String text) {
  final w = wordLists;
  final n = normalize(text);
  if (n.isEmpty) return 'unclear';
  final words = n.split(' ');
  bool hasWord(String k) => words.any(w[k]!.contains);
  bool hasPhrase(String k) => w[k]!.any((p) => ' $n '.contains(' $p '));

  if (w['emergency']!.any(n.contains)) return 'emergency';
  if (hasWord('stop')) return 'stop';
  if (hasWord('help')) return 'help';
  if (hasPhrase('repeat')) return 'repeat';
  final negated = hasWord('no') || words.any((x) => w['noSuffix']!.any(x.endsWith));
  final yes = hasWord('yes'), claim = hasWord('claim'), later = hasWord('later');
  if (negated && yes) return 'mixed';
  if (negated) return later ? 'notyet' : 'no';
  // "Yes, later" and "I took it later" are not a dose taken now: ask again.
  if ((yes || claim) && later) return 'mixed';
  if (claim) return 'claim';
  if (yes) return 'yes';
  if (later) return 'notyet';
  return 'unclear';
}

/// What happened when the phone tried to speak or listen.
enum VoiceResult { ok, noVoice, noPermission, notHeard, noLanguage, tryAgain, unavailable }

class Voice {
  static const _ch = MethodChannel('kaabil/voice');

  /// The channel is implemented in MainActivity.kt only, so elsewhere (tests, desktop) there is no engine.
  bool get _here => Platform.isAndroid;

  /// Says [text] and returns when it has been said. noVoice: no voice for this language is
  /// installed (the sentence stays on screen); unavailable: no speech engine (tests, other platforms).
  Future<VoiceResult> speak(String text, String locale) async {
    if (!_here) return VoiceResult.unavailable;
    try {
      final r = await _ch.invokeMethod<String>('speak', {'text': text, 'locale': locale});
      return r == 'ok' ? VoiceResult.ok : VoiceResult.noVoice;
    } on MissingPluginException {
      return VoiceResult.unavailable;
    } on PlatformException {
      return VoiceResult.unavailable;
    }
  }

  /// Listens once. The text is what the recogniser heard best, when [VoiceResult.ok].
  Future<(VoiceResult, String)> listen(String locale) async {
    if (!_here) return (VoiceResult.unavailable, '');
    try {
      final r = await _ch.invokeMethod<Map<Object?, Object?>>('listen', {'locale': locale});
      final status = r?['status'] as String? ?? 'error';
      final text = r?['text'] as String? ?? '';
      return (switch (status) { 'ok' => VoiceResult.ok, 'permission' => VoiceResult.noPermission, 'nomatch' => VoiceResult.notHeard, 'nolang' => VoiceResult.noLanguage, 'retry' => VoiceResult.tryAgain, _ => VoiceResult.unavailable }, text);
    } on MissingPluginException {
      return (VoiceResult.unavailable, '');
    } on PlatformException {
      return (VoiceResult.unavailable, '');
    }
  }

  Future<void> stop() async {
    if (!_here) return;
    try {
      await _ch.invokeMethod<void>('stop');
    } on MissingPluginException {
      // no engine: nothing to stop
    }
  }
}
