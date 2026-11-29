import 'package:material_ui/material_ui.dart';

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
  final contacts = <Contact>[Contact('Ravi', 'son', '+91 98480 12345')];

  // Day
  List<Dose> doses = [];
  final alerts = <Alert>[];
  final events = <Event>[];

  // Person screen
  Phase phase = Phase.start;
  String said = '';
  String saidNote = '';
  String heard = '';

  String get medName => parseMedicine(medicine.text)?.name ?? medicine.text;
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
      speak('$addr, ఈ రోజు మాత్రలు అన్నీ అయిపోయాయి.', 'All doses for today are logged');
    } else {
      speak('$addr, $medName, ఒక మాత్ర వేసుకునే సమయం.', '${d.time} reminder');
    }
  }

  /// What the person said (a chip tap stands in for speech recognition).
  void hear(String words) {
    heard = words;
    events.add(Event(name.text, words));
    switch (words) {
      case 'వేసుకున్నాను':
        if (due == null) {
          alerts.insert(0, Alert(
            'DOUBLE DOSE FLAGGED · ${hhmm(DateTime.now())}',
            'Claimed again, not logged',
            '${name.text} said she took $medName again. Kaabil refused and told her it was already logged.',
          ));
          speak('ఇప్పటికే నమోదు అయింది. మళ్ళీ వేసుకోవద్దు.', 'Already logged. Do not take it again.');
        } else {
          set(() => phase = Phase.confirm);
        }
      case 'ఇంకా లేదు':
        speak('సరే, 10 నిమిషాల్లో మళ్ళీ గుర్తు చేస్తాను.', 'OK, I will remind you again in 10 minutes');
      default:
        remind();
    }
  }

  void confirm(bool yes) {
    final d = due;
    if (yes && d != null) {
      d.state = DoseState.taken;
      d.loggedAt = hhmm(DateTime.now());
      events.add(Event(name.text, 'Confirmed with Yes · dose saved'));
      speak('నమోదు చేశాను. ధన్యవాదాలు, $addr.', 'Saved. Thank you.');
    } else {
      speak('సరే, నమోదు చేయలేదు.', 'OK, nothing saved');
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
