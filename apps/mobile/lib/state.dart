import 'package:material_ui/material_ui.dart';

import 'languages.g.dart';
import 'ui.dart';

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
  Dose(this.time);
  final String time;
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
  final cardName = TextEditingController(text: 'Saraswathi K.');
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

  String get medName => parseMedicine(medicine.text)?.name ?? medicine.text;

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

  // Kaabil speaks, then listens. Speaking time is a stand-in for real speech output.
  void speak(String text, String note) {
    set(() {
      said = text;
      saidNote = note;
      phase = Phase.speaking;
      events.add(Event('Kaabil', text));
    });
    Future.delayed(const Duration(milliseconds: 2400), () {
      if (phase == Phase.speaking) set(() => phase = Phase.listening);
    });
  }

  String get addr => address.text.trim().isEmpty ? name.text : address.text.trim();

  void remind() {
    final d = due;
    if (d == null) {
      speak(lang.done, 'All doses for today are logged');
    } else {
      final (n, strength) = _nameAndStrength;
      speak(lang.say('remind', address: addr, name: n, strength: strength).replaceAll(' ,', ','), '${d.time} reminder');
    }
  }

  /// What the person said (a chip tap stands in for speech recognition).
  void hear(String words) {
    heard = words;
    events.add(Event(name.text, words));
    if (words == lang.claim) {
        if (due == null) {
          alerts.insert(0, Alert(
            'DOUBLE DOSE FLAGGED · ${hhmm(DateTime.now())}',
            'Claimed again, not logged',
            '${name.text} said she took $medName again. Kaabil refused and told her it was already logged.',
          ));
          speak(lang.say('already_logged'), 'Already logged. Do not take it again.');
        } else {
          set(() => phase = Phase.confirm);
        }
    } else if (words == lang.later) {
      speak(lang.say('snooze'), 'OK, I will remind you again in 10 minutes');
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
      speak(lang.say('logged'), 'Saved');
    } else {
      speak(lang.say('not_logged'), 'OK, nothing saved');
    }
  }

  void sos() => set(() {
        phase = Phase.emergency;
        events.add(Event(name.text, 'SOS'));
        if (alertEmergency) {
          alerts.insert(0, Alert('EMERGENCY · ${hhmm(DateTime.now())}', 'SOS pressed',
              '${name.text} pressed SOS. 112 is shown on her screen.'));
        }
      });

  void stop() => set(() => phase = Phase.start);
  void callFamily() => set(() => phase = Phase.call);

  void deleteAll() => set(() {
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
