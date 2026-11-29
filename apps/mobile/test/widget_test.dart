import 'package:flutter_test/flutter_test.dart';
import 'package:kaabil/main.dart';
import 'package:kaabil/screens.dart';
import 'package:material_ui/material_ui.dart';
import 'package:kaabil/state.dart';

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
    expect(find.text('ఇంకా లేదు'), findsWidgets);
    expect(find.text('వద్దు'), findsNothing);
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
