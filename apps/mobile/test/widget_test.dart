import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:kaabil/home_surfaces.dart';
import 'package:kaabil/languages.g.dart';
import 'package:kaabil/main.dart';
import 'package:kaabil/screens.dart';
import 'package:material_ui/material_ui.dart';
import 'package:kaabil/state.dart';
import 'package:kaabil/ui.dart';
import 'package:kaabil/voice.dart';

import 'interpret_cases.g.dart';

/// Stands in for the phone's speech engines: speaks at once and "hears" the queued answers.
class FakeVoice extends Voice {
  FakeVoice(this.answers, {this.hasVoice = true});
  final List<String> answers;
  final bool hasVoice;
  final spoken = <String>[];
  @override
  Future<VoiceResult> speak(String text, String locale) async {
    spoken.add(text);
    return hasVoice ? VoiceResult.ok : VoiceResult.noVoice;
  }

  @override
  Future<(VoiceResult, String)> listen(String locale) async =>
      answers.isEmpty ? (VoiceResult.notHeard, '') : (VoiceResult.ok, answers.removeAt(0));
  @override
  Future<void> stop() async {}
}

void main() {
  test('the home-screen widgets and the bubble show the next dose, the day and the family number', () {
    app.deleteAll();
    app.finishSetup(); // Metformin 500, 1-0-1: 08:00 and 21:00
    var s = HomeSurfaces.snapshot(app);
    expect(s['nextTime'], '08:00');
    expect(s['nextMed'], contains('Metformin'));
    expect(s['today'], '0 of 2 taken');
    expect(s['alerts'], 'No new alerts');
    expect(s['callLabel'], ''); // no family number yet: the bubble shows no call button
    app.addContact();
    app.contacts.last
      ..name.text = 'Ravi'
      ..phone.text = '+91 98480 12345';
    s = HomeSurfaces.snapshot(app);
    expect(s['callLabel'], 'Call Ravi');
    expect(s['callTel'], 'tel:+919848012345');
    app.doses.first.state = DoseState.taken;
    s = HomeSurfaces.snapshot(app);
    expect(s['nextTime'], '21:00');
    expect(s['today'], '1 of 2 taken');
  });

  test('parses a prescription line', () {
    final m = parseMedicine('Metformin 500, 1-0-1')!;
    expect(m.name, 'Metformin 500');
    expect(m.times, ['08:00', '21:00']);
    expect(parseMedicine('Amlodipine 5 1-1-1')?.times, ['08:00', '14:00', '21:00']);
    expect(parseMedicine('Metformin 500'), isNull);
    expect(parseMedicine('X, 0-0-0'), isNull);
  });

  test('a dose is saved only after Yes, and a second claim is refused', () {
    app.deleteAll();
    app.finishSetup();
    app.hear('వేసుకున్నాను');
    expect(app.phase, Phase.confirm);
    app.confirm(true);
    app.hear('వేసుకున్నాను');
    app.confirm(true);
    expect(app.doses.where((d) => d.loggedAt != null).length, 2);
    app.hear('వేసుకున్నాను');
    expect(app.alerts.first.title, 'Claimed again, not logged');
  });

  test('what she says means the same on the phone as in packages/core (every word, every language)', () {
    for (final (text, intent) in interpretCases) {
      expect(interpret(text), intent, reason: '"$text"');
    }
  });

  test('a spoken conversation: Kaabil speaks, hears "I took it", asks, and saves only on a clear Yes', () async {
    app.deleteAll();
    app.finishSetup();
    final te = app.lang;
    final v = FakeVoice([te.claim, '${te.yes} ${te.no}', te.yes]);
    app.voice = v;
    await app.speak(te.say('remind', address: 'అమ్మ', name: 'Metformin', strength: '500'), 'test');
    await pumpEventQueue();
    expect(v.spoken, contains(te.say('confirm_log')));
    expect(v.spoken, contains(te.say('clarify')), reason: 'Yes and No together asks again');
    expect(app.doses.first.state, DoseState.taken);
    expect(v.spoken.last, te.say('logged'));
    expect(app.events.map((e) => e.text), containsAllInOrder([te.claim, '${te.yes} ${te.no}', te.yes]));

    // Nothing heard: no save, a note says so; no voice installed: the note says that too.
    app.deleteAll();
    app.finishSetup();
    app.voice = FakeVoice([]);
    await app.speak('x', 'test');
    expect(app.voiceNote, contains('did not catch'));
    app.voice = FakeVoice([], hasVoice: false);
    await app.speak('x', 'test', listen: false);
    expect(app.voiceNote, contains('no Telugu voice'));
    expect(app.doses.first.state, DoseState.pending);
    app.voice = Voice();
  });

  test('a contact number becomes a dialler link with digits only', () {
    expect(Contact('Ravi', 'son', '+91 98480-12345').tel.toString(), 'tel:+919848012345');
  });

  testWidgets('"remembering" turns No into Not yet on the confirm screen', (tester) async {
    app.deleteAll();
    app.finishSetup();
    app.hear('వేసుకున్నాను');
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: M03())));
    expect(find.text('వద్దు'), findsOneWidget);
    app.hard.add('remembering');
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: M03(key: ValueKey(1)))));
    expect(find.text(app.lang.later), findsWidgets);
    expect(find.text('వద్దు'), findsNothing);
    await tester.pump(const Duration(seconds: 3)); // Kaabil finishes asking
  });

  testWidgets('tapping an option redraws the screen (choices, steps, settings)', (tester) async {
    app.deleteAll();
    await tester.pumpWidget(const KaabilApp());
    await tester.pump(const Duration(seconds: 3));
    await tester.pump(const Duration(milliseconds: 400));
    Finder tick(String card) => find.descendant(of: find.widgetWithText(ChoiceCard, card), matching: find.byIcon(Icons.check));

    // O01: the radio choice moves.
    expect(tick("I'm helping a family member"), findsOneWidget);
    await tester.tap(find.text("I'm setting it up for myself"));
    await tester.pump();
    expect(tick("I'm setting it up for myself"), findsOneWidget);
    expect(tick("I'm helping a family member"), findsNothing);

    // O02, O03: a check choice toggles.
    await tester.tap(find.textContaining('Next'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.tap(find.textContaining('Next'));
    await tester.pump(const Duration(milliseconds: 400));
    expect(tick('Seeing'), findsNothing);
    await tester.tap(find.text('Seeing'));
    await tester.pump();
    expect(tick('Seeing'), findsOneWidget);
  });

  testWidgets('every main button leads somewhere: a walk through the whole app', (tester) async {
    app.deleteAll();
    await tester.binding.setSurfaceSize(const Size(400, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const KaabilApp());
    await tester.pump(const Duration(seconds: 3));
    await tester.pump(const Duration(milliseconds: 400));
    Future<void> tap(Finder f) async {
      await tester.ensureVisible(f.first);
      await tester.pump();
      await tester.tap(f.first);
      await tester.pump(const Duration(milliseconds: 400));
    }

    // Setup: four steps, then the read-back dialog.
    await tap(find.textContaining('Next: about'));
    await tap(find.text('Next'));
    await tap(find.text('Next'));
    await tap(find.text('Teal'));
    expect(app.colour, MedColour.teal);
    await tap(find.text('Save and read back'));
    await tap(find.text('Confirm'));
    expect(app.onboarded, isTrue);
    // A family member set this up, so their home is the family dashboard; the person's screen is one tab away.
    expect(find.text("${app.name.text}'s day"), findsOneWidget);
    await tap(find.byIcon(Icons.record_voice_over));
    expect(find.text('ప్రారంభించు'), findsOneWidget);

    // Person: start -> Kaabil speaks -> listens -> "I took it" -> confirm -> saved.
    await tap(find.text('ప్రారంభించు'));
    expect(app.phase, Phase.speaking);
    await tester.pump(const Duration(seconds: 3));
    // The reminder rings as an alarm (M26): the time first, and its answers as buttons.
    expect(app.phase, Phase.listening);
    expect(find.text('Morning dose · on schedule'), findsOneWidget);
    await tap(find.text('వేసుకున్నాను').last);
    expect(find.text('నమోదు చేయనా?'), findsOneWidget);
    await tap(find.text('అవును'));
    expect(app.doses.first.state, DoseState.taken);
    await tester.pump(const Duration(seconds: 3));
    await tap(find.text('ఆపు'));
    expect(app.phase, Phase.start);

    // Call family and back; SOS and close.
    await tap(find.byIcon(Icons.call));
    expect(find.text('Who do you want to call?'), findsOneWidget);
    await tap(find.text('ఆపు'));
    await tap(find.text('SOS'));
    expect(find.text('అత్యవసరం కావచ్చు. 112కి కాల్ చేయండి.'), findsOneWidget);
    await tap(find.text('మూసివేయండి'));
    expect(app.phase, Phase.start);

    // Family: the SOS alert shows and can be acknowledged.
    await tap(find.byIcon(Icons.family_restroom));
    expect(find.text("Amma's day"), findsOneWidget);
    expect(find.text('SOS pressed'), findsOneWidget);
    await tap(find.text('Acknowledge'));
    expect(find.text('No alerts.'), findsOneWidget);

    // Settings: a need, a toggle and a new contact all take effect.
    await tap(find.byIcon(Icons.settings));
    await tap(find.text('Seeing'));
    expect(app.need('seeing'), isTrue);
    await tap(find.text('A dose is missed'));
    expect(app.alertMissed, isFalse);
    await tap(find.text('+ Add a contact'));
    // "Delete all data" at the start removed the example contact, so this is the first one.
    expect(app.contacts.length, 1);
    expect(find.text('CONTACT 1 · NAME'), findsOneWidget);
  });

  testWidgets('the language picked at setup is the one Kaabil speaks', (tester) async {
    app.deleteAll();
    await tester.binding.setSurfaceSize(const Size(400, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const KaabilApp());
    await tester.pump(const Duration(seconds: 3));
    await tester.pump(const Duration(milliseconds: 400));
    Future<void> tap(Finder f) async {
      await tester.ensureVisible(f.first);
      await tester.pump();
      await tester.tap(f.first);
      await tester.pump(const Duration(milliseconds: 400));
    }

    await tap(find.textContaining('Next: about'));
    expect(find.text('Telugu · తెలుగు'), findsOneWidget);
    await tap(find.text('Telugu · తెలుగు'));
    await tester.pump(const Duration(seconds: 1)); // the sheet slides up
    await tap(find.text('हिन्दी · Hindi'));
    await tester.pump(const Duration(seconds: 1)); // and down
    expect(app.lang.code, 'hi');
    expect(find.text('Hindi · हिन्दी'), findsOneWidget);

    app.finishSetup();
    await tester.pump(const Duration(milliseconds: 400));
    await tap(find.byIcon(Icons.record_voice_over)); // a caregiver's home is the family dashboard
    final hi = languages.firstWhere((l) => l.code == 'hi');
    expect(find.text(hi.start), findsOneWidget);
    await tap(find.text(hi.start));
    expect(app.said, contains('Metformin 500'));
    expect(app.said, contains('दवा लेने का समय है'));
    await tester.pump(const Duration(seconds: 3));
    expect(app.phase, Phase.listening);
    await tap(find.text(hi.claim).last);
    expect(find.text(hi.say('confirm_log')), findsOneWidget);
    await tester.pump(const Duration(seconds: 3)); // Kaabil finishes asking
  });

  test('paired with the server: its plan drives the app, and a dose and an SOS reach it', () async {
    HttpOverrides.global = null; // real sockets, to a stand-in for apps/api on this machine
    final posted = <String, Map<String, dynamic>>{};
    final auth = <String?>[];
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((req) async {
      final body = await utf8.decoder.bind(req).join();
      Object out = {};
      switch ('${req.method} ${req.uri.path}') {
        case 'POST /api/device/pair':
          expect(jsonDecode(body)['code'], '12345678');
          out = {'deviceToken': 't' * 40, 'groupId': 'g1'};
        case 'GET /api/device/plan':
          out = {
            'groupId': 'g1',
            'person': {'name': 'Lakshmi', 'address': 'Lakshmi garu'},
            'lang': 'en',
            'consent': {'missedDose': true, 'emergency': true},
            'medicines': [{'id': 'm1', 'name': 'Metformin', 'strength': '500', 'times': ['21:00', '08:00']}],
          };
        case 'GET /api/device/poll':
          await Future<void>.delayed(const Duration(milliseconds: 100));
          out = {'events': [], 'last': 0};
        default:
          posted[req.uri.path] = jsonDecode(body) as Map<String, dynamic>;
          auth.add(req.headers.value('authorization'));
      }
      req.response.headers.contentType = ContentType.json;
      req.response.write(jsonEncode(out));
      await req.response.close();
    });

    app.deleteAll();
    app.server.text = 'http://127.0.0.1:${server.port}/';
    app.pairCode.text = '1234 5678';
    expect(await app.pair(), isTrue, reason: app.linkError);
    expect(app.onboarded, isTrue);
    expect(app.name.text, 'Lakshmi');
    expect(app.lang.code, 'en');
    expect([for (final d in app.doses) d.time], ['08:00', '21:00']);
    expect(app.medName, 'Metformin 500');
    expect(app.cardName.text, 'Lakshmi', reason: "the demo's emergency card must not describe someone else");
    expect(app.conditions.text, isEmpty);

    app.hear(app.lang.claim);
    app.confirm(true);
    app.sos();
    await Future<void>.delayed(const Duration(milliseconds: 500));
    expect(posted['/api/device/doses']?['slotId'], slotFor('m1', '08:00'));
    expect(posted['/api/device/doses']?['medicineId'], 'm1');
    expect(posted['/api/device/alerts']?['kind'], 'emergency');
    expect(auth, everyElement('Bearer ${'t' * 40}'));

    app.deleteAll();
    await server.close(force: true);
  });

  testWidgets('splash, then onboarding step 1', (tester) async {
    app.deleteAll();
    await tester.pumpWidget(const KaabilApp());
    expect(find.text('Kaabil'), findsOneWidget);
    await tester.pump(const Duration(seconds: 3));
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Who is setting up Kaabil?'), findsOneWidget);
  });
}
