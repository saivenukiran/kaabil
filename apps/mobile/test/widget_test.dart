import 'package:flutter_test/flutter_test.dart';
import 'package:kaabil/languages.g.dart';
import 'package:kaabil/main.dart';
import 'package:kaabil/screens.dart';
import 'package:material_ui/material_ui.dart';
import 'package:kaabil/state.dart';
import 'package:kaabil/ui.dart';

void main() {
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
    expect(find.text('ప్రారంభించు'), findsOneWidget);

    // Person: start -> Kaabil speaks -> listens -> "I took it" -> confirm -> saved.
    await tap(find.text('ప్రారంభించు'));
    expect(app.phase, Phase.speaking);
    await tester.pump(const Duration(seconds: 3));
    expect(find.text('వింటున్నాను'), findsOneWidget);
    await tap(find.text('వేసుకున్నాను'));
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
    final hi = languages.firstWhere((l) => l.code == 'hi');
    expect(find.text(hi.start), findsOneWidget);
    await tap(find.text(hi.start));
    expect(app.said, contains('Metformin 500'));
    expect(app.said, contains('दवा लेने का समय है'));
    await tester.pump(const Duration(seconds: 3));
    expect(find.text(hi.listening), findsOneWidget);
    await tap(find.text(hi.claim));
    expect(find.text(hi.say('confirm_log')), findsOneWidget);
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
