import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'languages.g.dart';
import 'ui.dart';
import 'voice.dart';

/// "Metformin 500, 1-0-1" -> name and the times it is taken.
/// The pattern is morning-afternoon-night, as written on Indian prescriptions.
({String name, List<String> times})? parseMedicine(String text) {
  final m = RegExp(r'^\s*(.+?)\s*,?\s*(\d)\s*-\s*(\d)\s*-\s*(\d)\s*$').firstMatch(text);
  if (m == null) return null;
  const slots = ['08:00', '14:00', '21:00'];
  final times = [for (var i = 0; i < 3; i++) if (m.group(i + 2) != '0') slots[i]];
  if (times.isEmpty) return null;
  return (name: m.group(1)!, times: times);
}

String slotWord(String time) => switch (time) { '08:00' => 'Morning', '14:00' => 'Afternoon', _ => 'Night' };

class Dose {
  Dose(this.time, {this.medicineId, this.med});
  final String time;

  /// Set when the dose comes from the server's plan.
  final String? medicineId, med;

  /// The server's slot id: medicine | local day | time, as packages/core/src/time.ts writes it.
  String get slotId => slotFor(medicineId ?? '', time);
  DoseState state = DoseState.pending;
  String? loggedAt;
}

class Alert {
  Alert(this.eyebrow, this.title, this.body);
  final String eyebrow, title, body;
}

enum Phase { start, speaking, listening, confirm, emergency, call }

/// A family number on the emergency card. Kept to two, plus 112.
class Contact {
  Contact(String n, String r, String p)
      : name = TextEditingController(text: n),
        relation = TextEditingController(text: r),
        phone = TextEditingController(text: p);
  final TextEditingController name, relation, phone;

  /// "+91 98480 12345" -> "tel:+919848012345".
  Uri get tel => Uri.parse('tel:${phone.text.replaceAll(RegExp(r'[^0-9+]'), '')}');
}

/// One line of the family's "what happened" timeline.
class Event {
  Event(this.who, this.text) : at = hhmm(DateTime.now());
  final String at, who, text;
}

String slotFor(String medicineId, String time, [DateTime? day]) {
  final d = day ?? DateTime.now();
  String two(int n) => n.toString().padLeft(2, '0');
  return '$medicineId|${d.year}-${two(d.month)}-${two(d.day)}|$time';
}

String hhmm(DateTime t) => '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

/// The whole prototype's state, in memory. Delete all data resets it.
class AppState extends ChangeNotifier {
  AppState() {
    // Her name and how Kaabil addresses her appear on many screens: redraw them as the family types.
    name.addListener(notifyListeners);
    address.addListener(notifyListeners);
  }

  // Onboarding
  bool onboarded = false;
  bool helping = true;
  final name = TextEditingController(text: 'Amma');
  final address = TextEditingController(text: 'అమ్మ');
  bool photoFace = false;
  final hard = <String>{'reading', 'hearing'};
  final medicine = TextEditingController(text: 'Metformin 500, 1-0-1');
  MedColour colour = MedColour.blue;
  bool alertMissed = true;
  bool alertEmergency = true;

  // Emergency card (shown to a helper under 112). Health facts are shown "as reported".
  static const _demoCardName = 'Saraswathi K.';
  final cardName = TextEditingController(text: _demoCardName);
  final cardAge = TextEditingController(text: '74');
  final blood = TextEditingController();
  final conditions = TextEditingController(text: 'Type 2 diabetes');
  final allergies = TextEditingController();
  late final contacts = <Contact>[_watched(Contact('Ravi', 'son', '+91 98480 12345'))];

  /// The SOS and Call family screens show a contact; redraw them as the family types.
  Contact _watched(Contact c) {
    for (final t in [c.name, c.relation, c.phone]) {
      t.addListener(notifyListeners);
    }
    return c;
  }

  void addContact() => set(() => contacts.add(_watched(Contact('', '', ''))));

  // Day
  List<Dose> doses = [];
  final alerts = <Alert>[];
  final events = <Event>[];

  /// The person's language. Every word she hears or reads comes from it (languages.g.dart,
  /// generated from packages/core); only the English notes for the family are typed here.
  Lang lang = languages.first;

  // Person screen
  Phase phase = Phase.start;
  String said = '';
  String saidNote = '';
  String heard = '';

  String get medName => due?.med ?? doses.firstOrNull?.med ?? parseMedicine(medicine.text)?.name ?? medicine.text;

  /// "Metformin 500" -> ("Metformin", "500"): the sentences place the strength themselves.
  (String, String) get _nameAndStrength {
    final m = RegExp(r'^(.*?)\s+(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml)?)$', caseSensitive: false).firstMatch(medName);
    return m == null ? (medName, '') : (m.group(1)!, m.group(2)!);
  }
  Dose? get due => doses.where((d) => d.state == DoseState.pending).firstOrNull;
  bool get alwaysButtons => hard.contains('speaking');

  /// What the family ticked on O03; each one reshapes the person's screens (canvas AD00).
  bool need(String id) => hard.contains(id);

  void set(VoidCallback f) {
    f();
    notifyListeners();
  }

  void finishSetup() => set(() {
        final p = parseMedicine(medicine.text);
        doses = [for (final t in p?.times ?? ['08:00']) Dose(t)];
        onboarded = true;
      });

  // ---------------------------------------------------------------- voice
  /// The phone's own speech engines (voice.dart). In tests and on other platforms there is none,
  /// and the conversation runs on taps with the same timing as before.
  Voice voice = Voice();

  /// Shown under the conversation when the voice could not do its part, so she is never left guessing.
  String voiceNote = '';
  bool get canListen => _voiceWorks;
  bool _voiceWorks = false;
  int _turn = 0;

  /// Kaabil says [text] aloud and shows it. Then, if [listen], it listens for her answer.
  /// [then]: the screen to show at once (the confirm question); otherwise "speaking", then "listening".
  Future<void> speak(String text, String note, {Phase? then, bool listen = true}) async {
    final turn = ++_turn;
    set(() {
      said = text;
      saidNote = note;
      phase = then ?? Phase.speaking;
      events.add(Event('Kaabil', text));
    });
    final r = await voice.speak(text, lang.locale);
    if (turn != _turn) return;
    // No engine (tests, desktop): give the sentence the time it would take to say.
    if (r == VoiceResult.unavailable) await Future<void>.delayed(const Duration(milliseconds: 2400));
    if (turn != _turn) return;
    _voiceWorks = r != VoiceResult.unavailable;
    set(() {
      if (phase == Phase.speaking) phase = Phase.listening;
      voiceNote = r == VoiceResult.noVoice ? 'This phone has no ${lang.name} voice installed: the sentence is on the screen. Add it in Android Settings → Text-to-speech.' : '';
    });
    if (listen && _voiceWorks) await listenNow();
  }

  /// Listen once for her answer (also the "Speak" button). A tap on the screen meanwhile wins.
  Future<void> listenNow() async {
    final turn = _turn;
    final during = phase;
    set(() => voiceNote = 'Listening…');
    final (r, text) = await voice.listen(lang.locale);
    if (turn != _turn || phase != during) return;
    set(() => voiceNote = switch (r) {
          VoiceResult.ok => '',
          VoiceResult.noPermission => 'The microphone is not allowed, so Kaabil cannot hear. Tap your answer, or allow the microphone for Kaabil in Android Settings.',
          VoiceResult.notHeard => 'Kaabil did not catch that. Tap Speak to try again, or tap your answer.',
          VoiceResult.tryAgain => 'Kaabil could not listen just now. Tap Speak to try again, or tap your answer.',
          VoiceResult.noLanguage => 'This phone cannot understand ${lang.name} speech yet. Tap your answer.',
          _ => 'Speech recognition is not available on this phone. Tap your answer.',
        });
    if (r == VoiceResult.ok) heardVoice(text);
  }

  /// What the recogniser heard, decided by the word rules from packages/core. Unclear or mixed never saves.
  void heardVoice(String text) {
    final i = interpret(text);
    events.add(Event(name.text, text));
    heard = text;
    if (i == 'emergency') return sos();
    if (i == 'stop') return stop();
    if (phase == Phase.confirm) {
      if (i == 'yes' || i == 'claim') return confirm(true);
      if (i == 'no' || i == 'notyet') return confirm(false);
      speak(lang.say('clarify'), 'Not clear: asked Yes or No again', then: Phase.confirm);
      return;
    }
    if (i == 'claim' || i == 'yes') return hear(lang.claim, log: false);
    if (i == 'notyet' || i == 'no') return hear(lang.later, log: false);
    if (i == 'repeat' || i == 'help') return remind();
    speak(lang.say('clarify'), 'Not clear: asked again');
  }

  String get addr => address.text.trim().isEmpty ? name.text : address.text.trim();

  void remind() {
    final d = due;
    if (d == null) {
      speak(lang.done, 'All doses for today are logged', listen: false);
    } else {
      final (n, strength) = _nameAndStrength;
      speak(lang.say('remind', address: addr, name: n, strength: strength).replaceAll(' ,', ','), '${d.time} reminder');
    }
  }

  /// What the person answered, by a tap on one of the answer chips (or the voice, through [heardVoice]).
  void hear(String words, {bool log = true}) {
    if (log) {
      heard = words;
      events.add(Event(name.text, words));
    }
    if (words == lang.claim) {
        if (due == null) {
          alerts.insert(0, Alert(
            'DOUBLE DOSE FLAGGED · ${hhmm(DateTime.now())}',
            'Claimed again, not logged',
            '${name.text} said they took $medName again. Kaabil refused and told them it was already logged.',
          ));
          final last = doses.where((d) => d.state == DoseState.taken).lastOrNull;
          if (last?.medicineId != null) {
            _tell(() => api!.postAlert({'kind': 'double_dose', 'atMs': DateTime.now().millisecondsSinceEpoch, 'slotId': last!.slotId, 'medicineId': last.medicineId!}));
          }
          speak(lang.say('already_logged'), 'Already logged. Do not take it again.', listen: false);
        } else {
          speak(lang.say('confirm_log'), 'Asked to confirm before saving', then: Phase.confirm);
        }
    } else if (words == lang.later) {
      speak(lang.say('snooze'), 'OK, I will remind you again in 10 minutes', listen: false);
    } else {
      remind(); // "say it again", or anything else
    }
  }

  void confirm(bool yes) {
    final d = due;
    if (yes && d != null) {
      d.state = DoseState.taken;
      d.loggedAt = hhmm(DateTime.now());
      events.add(Event(name.text, 'Confirmed with Yes · dose saved'));
      if (d.medicineId != null) {
        _tell(() => api!.postDose({'slotId': d.slotId, 'medicineId': d.medicineId!, 'atMs': DateTime.now().millisecondsSinceEpoch, 'via': 'button'}));
      }
      speak(lang.say('logged'), 'Saved', listen: false);
    } else {
      speak(lang.say('not_logged'), 'OK, nothing saved', listen: false);
    }
  }

  void sos() => set(() {
        _turn++;
        voice.speak(lang.say('emergency'), lang.locale);
        phase = Phase.emergency;
        events.add(Event(name.text, 'SOS'));
        // The server keeps the family's consent: it decides whether this becomes an alert.
        if (paired) _tell(() => api!.postAlert({'kind': 'emergency', 'atMs': DateTime.now().millisecondsSinceEpoch}));
        if (alertEmergency) {
          alerts.insert(0, Alert('EMERGENCY · ${hhmm(DateTime.now())}', 'SOS pressed',
              '${name.text} pressed SOS. 112 is shown on their screen.'));
        }
      });

  void stop() => set(() {
        _turn++;
        voice.stop();
        voiceNote = '';
        phase = Phase.start;
      });
  void callFamily() => set(() {
        _turn++;
        voice.stop();
        phase = Phase.call;
      });

  // ---------------------------------------------------------------- the backend
  /// Where apps/api runs, as this phone reaches it (the computer's address on the same Wi-Fi).
  final server = TextEditingController(text: 'http://192.168.1.10:8080');
  final pairCode = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  Api? api;
  bool paired = false;
  String link = 'Not connected: this phone keeps everything to itself.';
  String linkError = '';
  int _linkRun = 0, _famRun = 0;

  /// The family's view from the server, when signed in.
  Map<String, dynamic>? group;
  List<dynamic> famDoses = [];
  List<dynamic> famAlerts = [];
  String? famCode;

  Api _api() {
    if (api == null || api!.base != server.text.trim().replaceAll(RegExp(r'/+$'), '')) {
      api?.close();
      api = Api(server.text);
    }
    return api!;
  }

  Future<bool> _try(Future<void> Function() f) async {
    try {
      await f();
      set(() => linkError = '');
      return true;
    } on ApiError catch (e) {
      set(() => linkError = e.toString());
      return false;
    }
  }

  /// Send one record; a failure shows on Settings. Doses and alerts are idempotent on the server.
  void _tell(Future<void> Function() f) => _try(f);

  /// Pair this phone with the family's code: from now on the plan comes from the server.
  Future<bool> pair() => _try(() async {
        final a = _api();
        await a.pair(pairCode.text, 'Kaabil app');
        pairCode.clear();
        paired = true;
        applyPlan(await a.plan());
        onboarded = true;
        _listen('/api/device/poll', device: true);
      });

  void unpair() => set(() {
        paired = false;
        api?.deviceToken = null;
        _linkRun++;
        link = 'Not connected: this phone keeps everything to itself.';
      });

  /// The server's plan replaces the local one. Doses already taken today stay taken.
  void applyPlan(Map<String, dynamic> plan) => set(() {
        final person = plan['person'] as Map<String, dynamic>;
        name.text = person['name'] as String;
        address.text = person['address'] as String;
        // The demo card must never describe someone else on her phone: drop its example facts.
        if (cardName.text == _demoCardName) {
          cardAge.clear();
          conditions.clear();
        }
        if (cardName.text.isEmpty || cardName.text == _demoCardName) cardName.text = name.text;
        lang = languages.firstWhere((l) => l.code == plan['lang'], orElse: () => lang);
        final consent = plan['consent'] as Map<String, dynamic>;
        alertMissed = consent['missedDose'] as bool;
        alertEmergency = consent['emergency'] as bool;
        final before = {for (final d in doses) d.slotId: d};
        doses = [
          for (final m in plan['medicines'] as List)
            for (final t in m['times'] as List)
              before[slotFor(m['id'] as String, t as String)] ??
                  Dose(t, medicineId: m['id'] as String, med: '${m['name']} ${m['strength']}'.trim()),
        ]..sort((a, b) => a.time.compareTo(b.time));
        link = 'Paired: ${name.text}\'s plan comes from the server, and every dose and alert goes to the family.';
      });

  Future<bool> signIn() => _try(() async {
        final a = _api();
        await a.signIn(email.text, password.text);
        password.clear();
        final groups = (await a.me())['groups'] as List;
        if (groups.isEmpty) throw ApiError(0, 'Signed in, but there is no care group yet. Create one in the web app.');
        await openGroup(groups.first['id'] as String);
      });

  Future<void> openGroup(String id) async {
    await _loadGroup(id);
    _listen('/api/care/groups/$id/poll');
  }

  Future<void> _loadGroup(String id) async {
    final a = api!;
    final r = await Future.wait([a.group(id), a.doses(id), a.alerts(id)]);
    set(() {
      group = r[0] as Map<String, dynamic>;
      famDoses = r[1] as List;
      famAlerts = r[2] as List;
    });
  }

  Future<void> signOut() async {
    await _try(() async => api?.signOut());
    set(() {
      _famRun++;
      group = null;
      famDoses = [];
      famAlerts = [];
      famCode = null;
    });
  }

  Future<void> acknowledge(String alertId) => _try(() async {
        await api!.acknowledge(group!['id'] as String, alertId);
        await _loadGroup(group!['id'] as String);
      });

  Future<void> makePairingCode() => _try(() async {
        final c = await api!.pairingCode(group!['id'] as String);
        set(() => famCode = '${c.substring(0, 4)} ${c.substring(4)}');
      });

  /// Live events by long polling, until unpaired, signed out or the app closes. Retries after a pause.
  Future<void> _listen(String path, {bool device = false}) async {
    final run = device ? ++_linkRun : ++_famRun;
    bool current() => device ? paired && run == _linkRun : group != null && run == _famRun;
    int? after;
    while (current()) {
      try {
        final (events, last) = await api!.poll(path, after, device: device);
        after = last;
        for (final e in events) {
          if (device && e['type'] == 'plan') applyPlan(await api!.plan());
          if (device && e['type'] == 'remind' && phase == Phase.start) remind();
          if (!device && current() && ['dose', 'alert', 'plan', 'device'].contains(e['type'])) await _loadGroup(group!['id'] as String);
        }
      } on ApiError catch (e) {
        if (!current()) return;
        if (e.status == 401) {
          if (device) unpair();
          set(() => linkError = device ? 'The family removed this phone. Pair again with a new code.' : 'Signed out by the server.');
          return;
        }
        await Future<void>.delayed(const Duration(seconds: 5));
      }
    }
  }

  void deleteAll() => set(() {
        // Forget the server links too: unpaired and signed out on this phone.
        paired = false;
        group = null;
        _linkRun++;
        _famRun++;
        api?.close();
        api = null;
        link = 'Not connected: this phone keeps everything to itself.';
        onboarded = false;
        helping = true;
        lang = languages.first;
        name.text = 'Amma';
        address.text = 'అమ్మ';
        photoFace = false;
        hard
          ..clear()
          ..addAll({'reading', 'hearing'});
        medicine.text = 'Metformin 500, 1-0-1';
        colour = MedColour.blue;
        alertMissed = alertEmergency = true;
        doses = [];
        alerts.clear();
        events.clear();
        for (final c in [cardName, cardAge, blood, conditions, allergies]) {
          c.clear();
        }
        contacts.clear();
        phase = Phase.start;
      });
}

final app = AppState();

/// Puts [app] above the whole UI. Screens call [watch] so they redraw on every change,
/// even when they were built as `const` (Flutter skips rebuilding an unchanged const widget).
class AppScope extends InheritedNotifier<AppState> {
  AppScope({super.key, required super.child}) : super(notifier: app);
}

/// Call at the top of a build that reads [app]: that widget then redraws whenever [app] changes.
AppState watch(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()?.notifier ?? app;
