// One widget per canvas frame: M00 splash, O01–O03 + M01 onboarding, M06/M02/M03/M05
// person, M04/M07 family, M08 roadmap.
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import 'languages.g.dart';
import 'home_surfaces.dart';
import 'state.dart';
import 'ui.dart';

/// A screen: background, system bar style, scrolling content, buttons pinned at the bottom.
class Screen extends StatelessWidget {
  const Screen({super.key, this.dark = false, this.bg, required this.content, this.bottom = const []});
  final bool dark;
  final Color? bg;
  final List<Widget> content;
  final List<Widget> bottom;

  @override
  Widget build(BuildContext context) {
    final fg = dark ? K.white : K.ink;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: ColoredBox(
        color: bg ?? (dark ? K.ink : K.ground),
        child: SafeArea(
          child: DefaultTextStyle(
            style: body(16, color: fg),
            child: Column(children: [
              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(K.screen, 12, K.screen, 16),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: content),
                ),
              ),
              if (bottom.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.fromLTRB(K.screen, 0, K.screen, 16),
                  child: Column(mainAxisSize: MainAxisSize.min, children: bottom),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}

Widget gap(double h) => SizedBox(height: h);

Widget title(String t, {double size = 30}) => Text(t, style: display(size));

Widget backNext(VoidCallback back, String next, String sub, VoidCallback onNext) => Row(children: [
      SizedBox(width: 112, child: Btn('Back', tone: Tone.outline, onTap: back)),
      const SizedBox(width: K.gap),
      Expanded(child: Btn(next, sub: sub, tone: Tone.ink, onTap: onNext)),
    ]);

// ---------- M00 Splash ----------

class Splash extends StatelessWidget {
  const Splash({super.key});

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.dark,
        child: ColoredBox(
          color: K.ground,
          child: DecoratedBox(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFFFBE3DA), K.ground, Color(0xFFE6D7EE)],
            ),
          ),
          child: SafeArea(
            child: Column(children: [
              const Spacer(),
              const Mascot(size: 250),
              gap(30),
              Text('Kaabil', style: display(72, color: K.ink)),
              Transform.translate(
                offset: const Offset(0, -18),
                child: Text('Hain Hum', style: display(30, weight: FontWeight.w700, color: K.ink)),
              ),
              Text('Your medicine companion.\nIt speaks, and it listens.',
                  textAlign: TextAlign.center, style: body(16, color: K.ink)),
              const Spacer(),
              const _Dots(),
              gap(28),
              Text('NOT A MEDICAL DEVICE', style: label(color: K.ink)),
              gap(24),
            ]),
          ),
          ),
        ),
      );
}

class _Dots extends StatefulWidget {
  const _Dots();
  @override
  State<_Dots> createState() => _DotsState();
}

class _DotsState extends State<_Dots> with SingleTickerProviderStateMixin {
  late final c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200))..repeat();

  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.disableAnimationsOf(context);
    return Semantics(
      label: 'Loading',
      child: AnimatedBuilder(
        animation: c,
        builder: (_, _) => Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (var i = 0; i < 3; i++)
            Container(
              width: 10,
              height: 10,
              margin: const EdgeInsets.symmetric(horizontal: 4),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: K.ink.withValues(alpha: still ? .6 : .25 + .75 * (1 - ((c.value - i * .17) % 1 - .5).abs() * 2)),
              ),
            ),
        ]),
      ),
    );
  }
}

// ---------- Onboarding ----------

class Onboarding extends StatefulWidget {
  const Onboarding({super.key});
  @override
  State<Onboarding> createState() => _OnboardingState();
}

class _OnboardingState extends State<Onboarding> {
  int step = 1;

  @override
  Widget build(BuildContext context) {
    watch(context);
    void go(int s) => setState(() => step = s);
    return PopScope(
      canPop: step == 1,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) go(step - 1);
      },
      child: switch (step) {
        1 => O01(next: () => go(2)),
        2 => O02(back: () => go(1), next: () => go(3)),
        3 => O03(back: () => go(2), next: () => go(4)),
        _ => M01(back: () => go(3)),
      },
    );
  }
}

class O01 extends StatelessWidget {
  const O01({super.key, required this.next});
  final VoidCallback next;

  @override
  Widget build(BuildContext context) {
    watch(context);
    return Screen(
        content: [
          const StepBar(1, 'STEP 1 OF 4 · WHO IS SETTING UP'),
          gap(18),
          Row(children: [
            const Mascot(size: 96),
            const SizedBox(width: 12),
            Expanded(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: box(),
                child: Text("Hello, I'm Kaabil. Let's set things up together. It takes about 5 minutes.",
                    style: body(16, weight: FontWeight.w600)),
              ),
            ),
          ]),
          gap(18),
          title('Who is setting up Kaabil?'),
          gap(14),
          ChoiceCard(
            icon: Icons.volunteer_activism,
            title: "I'm helping a family member",
            hint: 'A son, daughter or carer sets it up for them',
            on: app.helping,
            onTap: () => app.set(() => app.helping = true),
          ),
          gap(12),
          ChoiceCard(
            icon: Icons.person,
            title: "I'm setting it up for myself",
            hint: 'Kaabil reads every step aloud and you can answer by voice',
            on: !app.helping,
            onTap: () => app.set(() => app.helping = false),
          ),
          gap(16),
          const KCard(
            eyebrow: 'BEST DONE TOGETHER',
            title: 'Sit beside Amma',
            text: 'Kaabil reads each answer aloud so they hear what is saved. You can stop and finish later.',
          ),
        ],
        bottom: [Btn('Next: about ${app.name.text}', tone: Tone.ink, onTap: next)],
      );
  }
}

class O02 extends StatelessWidget {
  const O02({super.key, required this.back, required this.next});
  final VoidCallback back, next;

  Widget face(bool photo, String t, String s) {
    final on = app.photoFace == photo;
    return Expanded(
      child: Semantics(
        checked: on,
        inMutuallyExclusiveGroup: true,
        label: '$t. $s',
        excludeSemantics: true,
        child: GestureDetector(
          onTap: () => app.set(() => app.photoFace = photo),
          child: Container(
            padding: const EdgeInsets.fromLTRB(8, 10, 8, 12),
            decoration: box(fill: on ? K.accent : K.white, border: on ? K.ink : K.line, width: on ? 2 : 1.5),
            child: Stack(children: [
              Column(children: [
                Mascot(size: 96, photo: photo),
                Text(t, style: display(18, weight: FontWeight.w700)),
                Text(s, textAlign: TextAlign.center, style: body(13, color: on ? K.ink : K.muted)),
              ]),
              Positioned(
                top: 0,
                right: 0,
                child: Container(
                  width: 26,
                  height: 26,
                  decoration: BoxDecoration(
                    color: on ? K.ink : K.white,
                    shape: BoxShape.circle,
                    border: Border.all(color: K.ink, width: 3),
                  ),
                  child: on ? const Icon(Icons.check, size: 15, color: K.white) : null,
                ),
              ),
            ]),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    watch(context);
    return Screen(
        content: [
          const StepBar(2, 'STEP 2 OF 4 · ABOUT AMMA'),
          gap(16),
          title('Who is Kaabil for?'),
          gap(10),
          Field(name: 'NAME', hint: 'Shown to the family', controller: app.name),
          gap(10),
          Field(name: 'HOW KAABIL ADDRESSES THE PERSON', hint: 'Used in every spoken sentence', controller: app.address),
          gap(10),
          const LanguagePicker(),
          gap(16),
          Text('WHO SPEAKS TO ${app.name.text.toUpperCase()}?', style: label()),
          gap(8),
          Row(children: [
            face(false, 'Kaabil', 'Our friendly face'),
            const SizedBox(width: K.gap),
            face(true, 'A family photo', 'Take or choose one'),
          ]),
        ],
        bottom: [backNext(back, 'Next', 'What is hard for ${app.name.text}', next)],
      );
  }
}

class O03 extends StatelessWidget {
  const O03({super.key, required this.back, required this.next});
  final VoidCallback back, next;

  static const items = [
    ('reading', Icons.menu_book, 'Reading labels', 'Medicines get photo + colour'),
    ('seeing', Icons.visibility, 'Seeing', 'Larger text and contrast'),
    ('hearing', Icons.hearing, 'Hearing', 'Louder voice, words on screen'),
    ('remembering', Icons.lightbulb, 'Remembering', 'Reminds again in 10 minutes'),
    ('touch', Icons.touch_app, 'Using a touchscreen', 'Answer by voice instead'),
    ('speaking', Icons.record_voice_over, 'Speaking clearly', 'Yes / No buttons always shown'),
  ];

  @override
  Widget build(BuildContext context) {
    watch(context);
    return Screen(
        content: [
          const StepBar(3, 'STEP 3 OF 4 · WHAT IS HARD'),
          gap(14),
          title('What is hard for ${app.name.text}?', size: 26),
          Text('Pick any. Only the family sees this.', style: body(15, color: K.muted)),
          gap(12),
          for (final (id, icon, t, h) in items) ...[
            ChoiceCard(
              icon: icon,
              title: t,
              hint: h,
              check: true,
              on: app.hard.contains(id),
              onTap: () => app.set(() => app.hard.contains(id) ? app.hard.remove(id) : app.hard.add(id)),
            ),
            gap(8),
          ],
        ],
        bottom: [backNext(back, 'Next', "${app.name.text}'s medicines", next)],
      );
  }
}

class M01 extends StatelessWidget {
  const M01({super.key, required this.back});
  final VoidCallback back;

  @override
  Widget build(BuildContext context) {
    watch(context);
    final p = parseMedicine(app.medicine.text);
    final understood = p == null
        ? const KCard(eyebrow: 'KAABIL DID NOT UNDERSTAND', title: 'Try: Metformin 500, 1-0-1', tone: CardTone.danger)
        : KCard(
            eyebrow: 'KAABIL UNDERSTOOD',
            title: '${p.name} · ${p.times.length} a day',
            text: '${p.times.map((t) => '${slotWord(t)} $t').join(' and ')}, 1 tablet each.',
            tone: CardTone.accent,
          );
    return Screen(
      content: [
        const StepBar(4, 'STEP 4 OF 4 · MEDICINES'),
        gap(12),
        title("${app.name.text}'s medicines"),
        gap(8),
        Container(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
          decoration: box(),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('TYPE OR DICTATE', style: label()),
            TextField(
              controller: app.medicine,
              onChanged: (_) => app.set(() {}),
              style: display(24, weight: FontWeight.w700),
              cursorColor: K.ink,
              decoration: const InputDecoration(isDense: true, border: InputBorder.none),
            ),
          ]),
        ),
        gap(10),
        understood,
        gap(10),
        Container(
          padding: const EdgeInsets.fromLTRB(14, 14, 14, 10),
          decoration: box(),
          child: Column(children: [
            Row(children: [
              MedPhoto(colour: app.colour),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('PHOTO AND COLOUR', style: label()),
                  Text('So ${app.name.text} can find it without reading the label.', style: body(15)),
                  gap(6),
                  GestureDetector(
                    onTap: () => ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('The camera is not connected in this prototype.'))),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      const Icon(Icons.photo_camera, size: 20),
                      const SizedBox(width: 6),
                      Text('Retake photo',
                          style: body(15, weight: FontWeight.w700).copyWith(decoration: TextDecoration.underline)),
                    ]),
                  ),
                ]),
              ),
            ]),
            gap(4),
            Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
              for (final c in MedColour.values)
                Swatch(colour: c, on: app.colour == c, onTap: () => app.set(() => app.colour = c)),
            ]),
          ]),
        ),
        gap(10),
        Container(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
          decoration: box(),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('TELL THE FAMILY WHEN', style: label()),
            ToggleRow(
                plain: true, title: 'A dose is missed', hint: '', on: app.alertMissed,
                onChanged: (v) => app.set(() => app.alertMissed = v)),
            ToggleRow(
                plain: true, title: 'An emergency phrase is heard', hint: '', on: app.alertEmergency,
                onChanged: (v) => app.set(() => app.alertEmergency = v)),
          ]),
        ),
      ],
      bottom: [
        backNext(back, 'Save and read back', 'Saves after you confirm', () async {
          if (p == null) return;
          final ok = await showDialog<bool>(
            context: context,
            builder: (c) => AlertDialog(
              backgroundColor: K.ground,
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(K.radius), side: const BorderSide(color: K.ink, width: 3)),
              title: Text('${p.name} · ${p.times.length} a day', style: display(24)),
              content: Text(
                '${app.addr}, ${p.name}: ${p.times.map((t) => '${slotWord(t)} $t').join(', ')}. ${app.colour.label} photo.',
                style: body(17),
              ),
              actions: [
                Btn('Change', tone: Tone.outline, onTap: () => Navigator.pop(c, false)),
                gap(12),
                Btn('Confirm', tone: Tone.ok, onTap: () => Navigator.pop(c, true)),
              ],
            ),
          );
          if (ok == true) app.finishSetup();
        }),
      ],
    );
  }
}

// ---------- Person ----------
//
// The person's screens change with what the family ticked on O03 (canvas AD00–AD06):
// reading → photo first, seeing → contrast and larger, hearing → captions that stay,
// remembering → today's doses and "Not yet", touch → larger buttons, speaking → Yes/No always.

bool get _contrast => app.need('seeing');
const _fg = K.white; // person screens are dark; contrast makes them pure black
Color get _personBg => _contrast ? Colors.black : K.ink;
double get _btnH => app.need('touch') ? 96 : 72;
double get _btnSize => app.need('touch') || _contrast ? 28 : 24;
double _t(double size) => _contrast ? size + 6 : size;

Widget brandRow() => Row(children: [
      // Shrinks before it overflows on narrow phones or large system font sizes.
      Expanded(
        child: Align(
          alignment: Alignment.centerLeft,
          child: FittedBox(fit: BoxFit.scaleDown, child: Text('kaabil', style: display(30, color: K.accent))),
        ),
      ),
      Semantics(
        button: true,
        label: 'Call family',
        child: GestureDetector(
          onTap: app.callFamily,
          child: Container(
            constraints: const BoxConstraints(minHeight: 44),
            padding: const EdgeInsets.symmetric(horizontal: 14),
            decoration: BoxDecoration(border: Border.all(color: K.accent, width: 1.5), borderRadius: BorderRadius.circular(99)),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              const Icon(Icons.call, size: 18, color: K.accent),
              const SizedBox(width: 6),
              Text('Family', style: body(15, weight: FontWeight.w700, color: K.accent)),
            ]),
          ),
        ),
      ),
      const SizedBox(width: 8),
      Builder(
        builder: (context) => KChip(app.lang.nativeName,
            onTap: () => ScaffoldMessenger.of(context).showSnackBar(SnackBar(
                content: Text('Kaabil speaks ${app.lang.name}. The family changes it in Settings.')))),
      ),
    ]);

Widget sosButton() => Btn('SOS', sub: 'Say help, or tap', tone: Tone.danger, onTap: app.sos, height: _btnH, size: _btnSize);

Widget footnote(String t, {Color color = K.mutedDark}) =>
    Padding(padding: const EdgeInsets.only(top: 10), child: Text(t, textAlign: TextAlign.center, style: body(12, color: color)));

/// Today's doses as words and shapes, for "remembering".
Widget todaySlots() => Row(children: [
      for (final (i, d) in app.doses.indexed) ...[
        if (i > 0) const SizedBox(width: 10),
        Expanded(
          child: Container(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
            decoration: box(
              fill: d == app.due ? K.accent : K.surfaceDark,
              border: d == app.due ? K.accent : K.lineDark,
              width: d == app.due ? 2.5 : 1.5,
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(slotWord(d.time), style: body(14, color: d == app.due ? K.muted : K.mutedDark)),
              Text(d.time, style: display(24, color: d == app.due ? K.ink : K.white, height: 1.2)),
              Text(
                switch (d.state) { DoseState.taken => '✓ Taken', DoseState.missed => '✕ Missed', _ => d == app.due ? '● Now' : '○ Later' },
                style: body(14, weight: FontWeight.w700, color: d == app.due ? K.ink : K.white),
              ),
            ]),
          ),
        ),
      ],
    ]);

/// What Kaabil said. With "hearing" it is a large caption that stays until she answers.
Widget saidCard() => app.need('hearing')
    ? Container(
        width: double.infinity,
        padding: const EdgeInsets.fromLTRB(18, 14, 18, 16),
        decoration: box(fill: _contrast ? Colors.black : K.ground, border: _contrast ? K.white : K.ground),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('KAABIL SAYS · WORDS STAY UNTIL YOU ANSWER', style: label(color: _contrast ? K.mutedDark : K.muted)),
          gap(6),
          Text(app.said, style: display(_t(30), color: _contrast ? K.white : K.ink, height: 1.35)),
          if (app.saidNote.isNotEmpty) Text(app.saidNote, style: body(15, color: _contrast ? K.mutedDark : K.muted)),
        ]),
      )
    : KCard(eyebrow: 'KAABIL SAID', title: app.said, text: app.saidNote, tone: CardTone.dark);

class PersonTab extends StatelessWidget {
  const PersonTab({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    return switch (app.phase) {
        Phase.start => const M06(),
        Phase.speaking || Phase.listening => const M02(),
        Phase.confirm => const M03(),
        Phase.emergency => const M05(),
        Phase.call => const E02(),
      };
  }
}

class M06 extends StatelessWidget {
  const M06({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    return Screen(
        dark: true,
        bg: _personBg,
        content: [
          brandRow(),
          gap(28),
          Center(
            child: Container(
              width: 210,
              height: 210,
              decoration: BoxDecoration(
                color: K.accent,
                shape: BoxShape.circle,
                border: Border.all(color: K.white, width: 5),
                boxShadow: [BoxShadow(color: K.ring.withValues(alpha: .25), spreadRadius: 12)],
              ),
              // The brows follow the text colour; on this light disc they need ink, not the dark screen's light text.
              child: DefaultTextStyle.merge(style: const TextStyle(color: K.ink), child: const Mascot(size: 200)),
            ),
          ),
          gap(26),
          Center(
            child: Text(
              app.due == null ? 'All of today\'s doses are answered.' : 'Kaabil will remind you at ${app.due!.time}',
              textAlign: TextAlign.center,
              style: body(_t(18), color: K.mutedDark),
            ),
          ),
          gap(16),
          Btn(app.lang.start, sub: 'Tap once so the phone can speak and listen', onTap: app.remind, height: _btnH, size: _btnSize),
          if (app.need('remembering') && app.doses.isNotEmpty) ...[gap(16), todaySlots()],
        ],
        bottom: [sosButton(), footnote('Not a medical device')],
      );
  }
}

class M02 extends StatelessWidget {
  const M02({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    final speaking = app.phase == Phase.speaking;
    final reminder = app.due != null && app.said.contains(app.medName);
    return Screen(
      dark: true,
      bg: _personBg,
      content: [
        brandRow(),
        gap(12),
        // A scheduled reminder rings as an alarm (canvas M26): a small Kaabil, the time, and the medicine with its photo.
        if (reminder) ...[alarmHead(speaking), gap(14), alarmMedicine(), gap(14)]
        else
          Center(
            child: Mascot(
              state: speaking ? MascotState.speaking : MascotState.listening,
              photo: app.photoFace,
              size: app.need('hearing') ? 150 : 236,
            ),
          ),
        if (!reminder) ...[
          gap(10),
          Center(
            child: Semantics(
              liveRegion: true,
              child: Text(speaking ? app.lang.thinking : app.lang.listening, style: display(_t(40), color: _fg, height: 1.3)),
            ),
          ),
          Center(child: Text(speaking ? 'Speaking' : 'Listening', style: body(16, color: K.mutedDark))),
          gap(16),
        ],
        if (app.need('remembering') && app.doses.isNotEmpty) ...[todaySlots(), gap(12)],
        saidCard(),
        voiceRow(),
        if (!app.need('speaking')) ...[
          gap(16),
          Text('YOU CAN SAY', style: label(color: K.mutedDark).copyWith(fontSize: 13)),
          gap(8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final w in [app.lang.claim, app.lang.later, app.lang.repeat]) KChip(w, onTap: () => app.hear(w)),
          ]),
          gap(6),
          Text(app.canListen ? 'Say it, or tap it.' : 'Tap what you would say.', style: body(13, color: K.mutedDark)),
        ],
      ],
      bottom: [
        // The alarm always has its two answers as buttons (M26); saying them works too.
        if (reminder) ...[
          Btn(app.lang.claim, sub: 'I took it · Kaabil asks to confirm', tone: Tone.ok, onTap: () => app.hear(app.lang.claim), height: _btnH, size: _btnSize),
          gap(12),
          Btn(app.lang.later, sub: 'Later · reminds again in 10 min', tone: Tone.outlineDark, onTap: () => app.hear(app.lang.later), height: _btnH, size: _btnSize),
          gap(12),
        ],
        // On the alarm, Later already stops it; SOS gets the full width as on M26.
        if (reminder)
          sosButton()
        else
          Row(children: [
            Expanded(child: Btn(app.lang.stop, sub: 'Stop', tone: Tone.outlineDark, onTap: app.stop, height: _btnH, size: _btnSize)),
            const SizedBox(width: K.gap),
            Expanded(child: sosButton()),
          ]),
        footnote('Not a medical device'),
      ],
    );
  }
}

class M03 extends StatelessWidget {
  const M03({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    final d = app.due!;
    final ink = _contrast ? K.white : K.ink;
    final muted = _contrast ? K.mutedDark : K.muted;
    return Screen(
      dark: _contrast,
      bg: _contrast ? Colors.black : null,
      content: [
        Tag('MEDICINE · ${d.time}', accent: true),
        gap(16),
        if (app.need('reading')) ...[
          Center(child: MedPhoto(colour: app.colour, size: 150)),
          Center(child: Text('${app.medName} · the ${app.colour.label.toLowerCase()} one', style: body(16, color: muted))),
        ] else
          Row(children: [
            MedPhoto(colour: app.colour),
            const SizedBox(width: 16),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(app.medName, style: display(24, weight: FontWeight.w700, color: ink)),
                Text('The ${app.colour.label.toLowerCase()} one, in the family photo. Kaabil does not check the pill.',
                    style: body(15, color: muted)),
              ]),
            ),
          ]),
        gap(8),
        Text('KAABIL ASKS', style: label(color: muted).copyWith(fontSize: 13)),
        FittedBox(fit: BoxFit.scaleDown, child: Text(app.lang.say('confirm_log'), style: display(_t(40), color: ink))),
        Text('Save this dose as taken?', style: body(17, color: muted)),
        gap(14),
        if (app.need('remembering')) ...[todaySlots(), gap(12)],
        KCard(eyebrow: 'YOU SAID', title: app.heard, text: '1 tablet · ${d.time}', tone: _contrast ? CardTone.dark : CardTone.accent),
        gap(16),
        voiceRow(),
        gap(8),
        Text('Nothing is saved until you say ${app.lang.yes}. A Yes on its own, or a Yes and a No together, does not count.',
            style: body(15, color: muted)),
      ],
      bottom: [
        Btn(app.lang.yes, sub: 'Yes, save it', tone: Tone.ok, onTap: () => app.confirm(true), height: _btnH, size: _btnSize),
        gap(14),
        app.need('remembering')
            ? Btn(app.lang.later, sub: 'Not yet · reminds again in 10 minutes', tone: Tone.outline,
                onTap: () => app.hear(app.lang.later), height: _btnH, size: _btnSize)
            : Btn(app.lang.no, sub: 'No, I have not taken it yet', tone: Tone.outlineDanger,
                onTap: () => app.confirm(false), height: _btnH, size: _btnSize),
        gap(14),
        sosButton(),
      ],
    );
  }
}

/// M26: a small Kaabil beside the alarm time, so the time is what she sees first.
Widget alarmHead(bool speaking) => Row(children: [
      Mascot(state: speaking ? MascotState.speaking : MascotState.listening, photo: app.photoFace, size: app.need('hearing') ? 90 : 110),
      const SizedBox(width: 16),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Semantics(
            label: 'Medicine alarm, ${app.due!.time}',
            child: FittedBox(fit: BoxFit.scaleDown, child: Text(app.due!.time, style: display(_t(56), color: _fg, height: 1.1))),
          ),
          Text('${slotWord(app.due!.time)} dose · on schedule', style: body(15, weight: FontWeight.w700, color: K.mutedDark)),
          Text(speaking ? 'Speaking' : 'Listening', style: body(14, color: K.mutedDark)),
        ]),
      ),
    ]);

/// M26: the medicine as the family set it up: photo in its colour, name, and the next dose after this one.
Widget alarmMedicine() {
  final i = app.doses.indexOf(app.due!);
  final next = i >= 0 && i + 1 < app.doses.length ? app.doses[i + 1].time : null;
  return Container(
    padding: const EdgeInsets.all(14),
    decoration: box(fill: _contrast ? Colors.black : K.ground, border: _contrast ? K.white : K.ground),
    child: Row(children: [
      MedPhoto(colour: app.colour, size: app.need('reading') ? 110 : 96),
      const SizedBox(width: 16),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(app.medName, style: display(_t(24), weight: FontWeight.w700, color: _contrast ? K.white : K.ink)),
          Text('${app.colour.label} pack${next == null ? '' : ' · next at $next'}', style: body(15, color: _contrast ? K.mutedDark : K.muted)),
        ]),
      ),
    ]),
  );
}

/// What the voice is doing when it cannot do its part (no voice installed, not heard, no microphone),
/// and a Speak button to listen again. Empty when all is well.
Widget voiceRow() => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (app.voiceNote.isNotEmpty) ...[gap(8), Text(app.voiceNote, style: body(15, weight: FontWeight.w600, color: _contrast ? K.white : K.ink))],
      if (app.canListen && app.voiceNote != 'Listening…') ...[
        gap(8),
        Btn('Speak', sub: 'Kaabil listens again', tone: Tone.outline, height: 56, size: 20, onTap: app.listenNow),
      ],
    ]);

/// A family number written out in full, so a helper can dial it; tapping opens the dialler.
Widget contactTile(Contact c, {bool big = false}) => Semantics(
      button: true,
      label: 'Call ${c.name.text}, ${c.relation.text}',
      excludeSemantics: true,
      child: GestureDetector(
        onTap: () => launchUrl(c.tel),
        child: Container(
          margin: const EdgeInsets.only(top: 8),
          constraints: BoxConstraints(minHeight: big ? 104 : 60),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          decoration: box(),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text([c.name.text, c.relation.text].where((x) => x.isNotEmpty).join(' · '),
                    style: big ? display(28, height: 1.2) : body(16, weight: FontWeight.w700)),
                Text(c.phone.text, style: display(big ? 18 : 17, weight: FontWeight.w800, color: big ? K.muted : K.ink)),
              ]),
            ),
            Container(
              width: big ? 60 : 48,
              height: big ? 60 : 48,
              decoration: const BoxDecoration(color: K.okSolid, shape: BoxShape.circle),
              child: const Icon(Icons.call, color: K.white),
            ),
          ]),
        ),
      ),
    );

class M05 extends StatelessWidget {
  const M05({super.key});

  Widget row(String k, String v) => Container(
        padding: const EdgeInsets.symmetric(vertical: 6),
        decoration: const BoxDecoration(border: Border(top: BorderSide(color: K.accent))),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: 96, child: Text(k, style: body(14, color: K.muted))),
          Expanded(child: Text(v, textAlign: TextAlign.right, style: body(16, weight: FontWeight.w700))),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    watch(context);
    return Screen(
        dark: true,
        bg: _personBg,
        content: [
          const Tag('SOS PRESSED', accent: true),
          gap(14),
          Text(app.lang.say('emergency'), style: display(_t(34), color: K.white)),
          gap(14),
          Semantics(
            button: true,
            label: 'Call 112. Opens the dialler',
            excludeSemantics: true,
            child: GestureDetector(
              onTap: () => launchUrl(Uri.parse('tel:112')),
              child: Container(
                width: double.infinity,
                height: 128,
                padding: const EdgeInsets.only(top: 12),
                decoration: BoxDecoration(
                  color: K.danger,
                  border: Border.all(color: K.white, width: 3),
                  borderRadius: BorderRadius.circular(K.radius),
                  boxShadow: [BoxShadow(color: K.danger.withValues(alpha: .25), spreadRadius: 8)],
                ),
                child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text('112', style: display(64, color: K.white, height: 1.1)),
                  Text('Opens the dialler · you press call', style: body(15, weight: FontWeight.w600, color: K.white)),
                ]),
              ),
            ),
          ),
          gap(16),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            decoration: box(fill: K.ground, border: K.ground),
            child: DefaultTextStyle(
              style: body(16, color: K.ink),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('FOR A HELPER · READ THIS IF THEY CANNOT SPEAK', style: label()),
                gap(4),
                if (app.cardName.text.isNotEmpty)
                  Text('${app.cardName.text}${app.cardAge.text.isEmpty ? '' : ' · ${app.cardAge.text}'}', style: display(22)),
                gap(4),
                row('Conditions', app.conditions.text.isEmpty ? 'Not recorded' : '${app.conditions.text} · as reported'),
                row('Medicines', app.medName),
                row('Allergies', app.allergies.text.isEmpty ? 'None recorded' : app.allergies.text),
                row('Blood group', app.blood.text.isEmpty ? 'Not recorded' : app.blood.text),
                for (final c in app.contacts.where((c) => c.phone.text.trim().isNotEmpty)) contactTile(c),
              ]),
            ),
          ),
          gap(12),
          Text(
            app.alertEmergency
                ? 'Family alert: in-app delivered · push not set up in this prototype.'
                : 'Emergency alerts are off in Settings, so the family was not told.',
            style: body(14, color: K.mutedDark),
          ),
        ],
        bottom: [
          Btn(app.lang.close, sub: 'I am OK · close', tone: Tone.outlineDark, onTap: app.stop),
          footnote('Kaabil does not diagnose or give medical advice. It never says a call was made.'),
        ],
      );
  }
}

/// E02: large photo-free tiles for the family on the card; the dialler opens, she presses call.
class E02 extends StatelessWidget {
  const E02({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    return Screen(
        content: [
          const Tag('CALL FAMILY', accent: true),
          gap(12),
          title('Who do you want to call?'),
          Text('Tap a name.', style: body(16, color: K.muted)),
          gap(8),
          if (app.contacts.every((c) => c.phone.text.trim().isEmpty))
            Text('No family numbers yet. The family adds them in Settings.', style: body(16, color: K.muted)),
          for (final c in app.contacts.where((c) => c.phone.text.trim().isNotEmpty)) contactTile(c, big: true),
          gap(12),
          Text("The phone's dialler opens with the number. Kaabil never says a call was made.", style: body(14, color: K.muted)),
        ],
        bottom: [
          Row(children: [
            Expanded(child: Btn(app.lang.stop, sub: 'Back', tone: Tone.outline, onTap: app.stop)),
            const SizedBox(width: K.gap),
            Expanded(child: Btn('112', sub: 'Emergency', tone: Tone.danger, onTap: () => launchUrl(Uri.parse('tel:112')))),
          ]),
        ],
      );
  }
}

// ---------- Family ----------
//
// The family can handle more: denser screens, history and actions (canvas M21, M22).

Future<void> confirmDelete(BuildContext context) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      backgroundColor: K.ground,
      title: Text('Delete all data?', style: display(26)),
      content: Text('Setup, the dose log, alerts and the emergency card are removed. This cannot be undone.', style: body(17)),
      actions: [
        Btn('Keep', tone: Tone.outline, onTap: () => Navigator.pop(c, false)),
        gap(12),
        Btn('Delete', tone: Tone.outlineDanger, onTap: () => Navigator.pop(c, true)),
      ],
    ),
  );
  if (ok == true) app.deleteAll();
}

Widget stat(String top, String big, String sub, {bool alert = false}) => Expanded(
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
        decoration: box(border: alert ? K.danger : K.line),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(top, style: body(13, color: K.muted)),
          Text(big, style: display(22, color: alert ? K.danger : K.ink, height: 1.2)),
          Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: body(13, color: K.muted)),
        ]),
      ),
    );

class M04 extends StatelessWidget {
  const M04({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    if (app.group != null) return const ServerDay();
    final taken = app.doses.where((d) => d.state == DoseState.taken).length;
    final next = app.due;
    return Screen(
      content: [
        Row(children: [
          Tag('${app.name.text.toUpperCase()} · TODAY'),
          const Spacer(),
          KChip('Now ${hhmm(DateTime.now())}', color: K.muted),
        ]),
        gap(10),
        title("${app.name.text}'s day", size: 34),
        gap(12),
        Row(children: [
          stat('Today', '$taken of ${app.doses.length}', 'answered'),
          const SizedBox(width: 8),
          stat('Next', next?.time ?? '—', next == null ? 'all answered' : app.medName),
          const SizedBox(width: 8),
          stat('Alerts', app.alerts.isEmpty ? 'None' : '${app.alerts.length} new',
              app.alerts.isEmpty ? 'all seen' : app.alerts.first.eyebrow.split(' ·').first.toLowerCase(),
              alert: app.alerts.isNotEmpty),
        ]),
        gap(18),
        Text('DOSES', style: label()),
        gap(8),
        if (app.doses.isEmpty) Text('No doses scheduled today.', style: body(16, color: K.muted)),
        for (final d in app.doses) ...[
          DoseRow(
            title: app.medName,
            sub: d.loggedAt == null ? '${d.time} · 1 tablet' : '${d.time} · logged by voice at ${d.loggedAt}',
            state: d.state,
          ),
          gap(10),
        ],
        if (app.doses.isNotEmpty && taken == app.doses.length)
          Text("All of today's doses are answered.", style: body(14, weight: FontWeight.w700, color: K.ok)),
        gap(8),
        Text('ALERTS', style: label()),
        gap(8),
        if (app.alerts.isEmpty) Text('No alerts.', style: body(16, color: K.muted)),
        for (final (i, a) in app.alerts.indexed) ...[
          KCard(eyebrow: a.eyebrow, title: a.title, text: '${a.body}\nIn-app: delivered · Push: not set up in this prototype', tone: CardTone.danger),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => app.set(() => app.alerts.removeAt(i)),
              child: Text('Acknowledge', style: body(15, weight: FontWeight.w700).copyWith(decoration: TextDecoration.underline)),
            ),
          ),
        ],
        gap(8),
        Text('TODAY, WHAT HAPPENED', style: label()),
        gap(8),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
          decoration: box(),
          child: app.events.isEmpty
              ? Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text('Nothing yet. Text only; audio is never stored.', style: body(14, color: K.muted)))
              : Column(children: [
                  for (final e in app.events.reversed.take(8))
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        SizedBox(width: 52, child: Text(e.at, style: body(14, weight: FontWeight.w700))),
                        Expanded(child: Text('${e.who}: ${e.text}', style: body(14))),
                      ]),
                    ),
                ]),
        ),
        gap(16),
        Text("${app.name.text.toUpperCase()}'S SCREEN IS SET FOR", style: label()),
        gap(8),
        Wrap(spacing: 6, runSpacing: 6, children: [
          if (app.hard.isEmpty) Text('Nothing ticked: the standard screen.', style: body(14, color: K.muted)),
          for (final (id, _, t, _) in O03.items) if (app.hard.contains(id)) KChip(t, color: K.ink),
        ]),
        gap(16),
        KCard(
          eyebrow: 'EMERGENCY CARD',
          title: app.blood.text.isEmpty ? 'Blood group missing' : 'Filled in',
          text: '${app.contacts.length} family number${app.contacts.length == 1 ? '' : 's'} plus 112 · edit in Settings',
          tone: CardTone.accent,
        ),
      ],
      bottom: [
        TextButton(
          onPressed: () => confirmDelete(context),
          child: Text('Delete all data',
              style: body(14, weight: FontWeight.w600, color: K.danger).copyWith(decoration: TextDecoration.underline)),
        ),
      ],
    );
  }
}

class M07 extends StatelessWidget {
  const M07({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    return Screen(
        content: [
          const Tag('SETTINGS'),
          gap(10),
          title('Settings and data', size: 32),
          gap(16),
          const Connect(),
          gap(16),
          Text("WHAT IS HARD FOR ${app.name.text.toUpperCase()}", style: label()),
          Text('Their screen changes at once. They are never asked to pick a mode.', style: body(14, color: K.muted)),
          gap(8),
          for (final (id, icon, t, h) in O03.items) ...[
            ChoiceCard(
              icon: icon,
              title: t,
              hint: h,
              check: true,
              on: app.hard.contains(id),
              onTap: () => app.set(() => app.hard.contains(id) ? app.hard.remove(id) : app.hard.add(id)),
            ),
            gap(8),
          ],
          gap(8),
          Text('LANGUAGE', style: label()),
          gap(8),
          const LanguagePicker(),
          gap(16),
          Text('ALERTS', style: label()),
          gap(10),
          ToggleRow(
              title: 'A dose is missed', hint: 'After the repeat is also unanswered', on: app.alertMissed,
              onChanged: (v) => app.set(() => app.alertMissed = v)),
          gap(10),
          ToggleRow(
              title: 'Emergency phrase heard', hint: "Also shows 112 on ${app.name.text}'s screen", on: app.alertEmergency,
              onChanged: (v) => app.set(() => app.alertEmergency = v)),
          gap(16),
          Text('OUTSIDE THE APP · ANDROID', style: label()),
          Text("Add Kaabil's widgets from the home screen's widget list: the next medicine with SOS, and the family's day.",
              style: body(14, color: K.muted)),
          gap(10),
          ValueListenableBuilder(
            valueListenable: HomeSurfaces.bubbleShown,
            builder: (context, on, _) => ToggleRow(
                title: 'Floating Kaabil button',
                hint: "On ${app.name.text}'s phone, over every app: SOS, call family, talk. Needs 'Display over other apps'.",
                on: on,
                onChanged: HomeSurfaces.bubble),
          ),
          gap(16),
          Text('EMERGENCY CARD', style: label()),
          Text('What a helper sees under 112. Fill only what you know; health facts show "as reported".',
              style: body(14, color: K.muted)),
          gap(8),
          Field(name: 'FULL NAME', hint: '', controller: app.cardName),
          gap(8),
          Row(children: [
            Expanded(child: Field(name: 'AGE', hint: '', controller: app.cardAge)),
            const SizedBox(width: 8),
            Expanded(child: Field(name: 'BLOOD GROUP', hint: 'Not recorded if empty', controller: app.blood)),
          ]),
          gap(8),
          Field(name: 'CONDITIONS', hint: 'Shown "as reported"', controller: app.conditions),
          gap(8),
          Field(name: 'ALLERGIES', hint: 'None recorded if empty', controller: app.allergies),
          gap(12),
          Text('CALL FAMILY · UP TO 2, PLUS 112', style: label()),
          gap(8),
          for (final (i, c) in app.contacts.indexed) ...[
            Field(name: 'CONTACT ${i + 1} · NAME', hint: '', controller: c.name),
            gap(6),
            Field(name: 'RELATION', hint: 'son, daughter, neighbour…', controller: c.relation),
            gap(6),
            Field(name: 'PHONE NUMBER', hint: 'Written out on the card', controller: c.phone),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => app.set(() => app.contacts.removeAt(i)),
                child: Text('Remove contact', style: body(14, weight: FontWeight.w700).copyWith(decoration: TextDecoration.underline)),
              ),
            ),
          ],
          if (app.contacts.length < 2)
            Btn('+ Add a contact', tone: Tone.outline, height: 56, size: 20,
                onTap: app.addContact),
          gap(16),
          Text('WHAT KAABIL KEEPS', style: label()),
          gap(6),
          Text("The dose log and the card, in this phone's memory until the app closes. Audio is never stored.",
              style: body(15, color: K.muted)),
        ],
        bottom: [
          Btn('Delete all data', sub: 'Cannot be undone', tone: Tone.outlineDanger, onTap: () => confirmDelete(context)),
        ],
      );
  }
}

class M08 extends StatelessWidget {
  const M08({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    return Screen(content: [
        const Tag('ROADMAP'),
        gap(8),
        title('What works', size: 32),
        Text("Speech uses the phone's own voice and recogniser. The server link needs a pairing code or a family sign-in (Settings).",
            style: body(15, color: K.muted)),
        gap(8),
        const StatusRow('Setup, medicine, photo colour'),
        const StatusRow('Yes/No confirm before saving'),
        const StatusRow('Double dose refused'),
        const StatusRow('SOS and 112'),
        const StatusRow("Speech in and out (the phone's engines)"),
        const StatusRow('Camera for the photo', status: 'Not yet', state: RowState.placeholder),
        const StatusRow('Sync with the family (server)'),
        const StatusRow('Pill check', status: 'Placeholder', state: RowState.placeholder),
        const StatusRow('Cloud speech, vision', status: 'Key not set', state: RowState.key),
        const StatusRow('9 more languages', status: 'Data only', state: RowState.data),
      ]);
  }
}

// ---------- Language picker ----------

/// The family picks the person's language (setup step 2 and Settings). Every word on her
/// screens and every sentence Kaabil says comes from it. She is never asked to choose.
class LanguagePicker extends StatelessWidget {
  const LanguagePicker({super.key});

  Future<void> _open(BuildContext context) => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        backgroundColor: K.ground,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
        builder: (c) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(K.screen, 16, K.screen, 16),
            child: SingleChildScrollView(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                title('Choose a language', size: 26),
                Text('For reminders, answers and every word on their screen.', style: body(15, color: K.muted)),
                gap(12),
                for (final l in languages) ...[
                  ChoiceCard(
                    icon: Icons.translate,
                    title: l.code == 'en' ? l.name : '${l.nativeName} · ${l.name}',
                    hint: l.draft ? 'Draft: needs native-speaker review' : 'Reviewed',
                    on: app.lang.code == l.code,
                    onTap: () {
                      app.set(() => app.lang = l);
                      Navigator.pop(c);
                    },
                  ),
                  gap(8),
                ],
                Text('Voice availability and accuracy vary by device.', style: body(13, color: K.muted)),
              ]),
            ),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final l = watch(context).lang;
    return Semantics(
      button: true,
      label: 'Language: ${l.name}. Tap to change',
      excludeSemantics: true,
      child: GestureDetector(
        onTap: () => _open(context),
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(16, 12, 12, 10),
          decoration: box(),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('LANGUAGE', style: label()),
                Text(l.code == 'en' ? l.name : '${l.name} · ${l.nativeName}', style: display(24, weight: FontWeight.w700, height: 1.4)),
                Text(l.draft ? 'Draft translation · tap to change' : 'Tap to change', style: body(14, color: K.muted)),
              ]),
            ),
            const Icon(Icons.expand_more, size: 32, color: K.ink),
          ]),
        ),
      ),
    );
  }
}

/// Settings: connect this phone to the Kaabil server, as her phone (pairing code) or as family (sign-in).
class Connect extends StatelessWidget {
  const Connect({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    Future<void> go(Future<bool> Function() f, String ok) async {
      if (await f() && context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ok)));
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('SERVER', style: label()),
      gap(8),
      Field(name: 'SERVER ADDRESS', hint: "Your computer's address on this Wi-Fi, port 8080", controller: app.server, keyboard: TextInputType.url),
      if (app.linkError.isNotEmpty) ...[gap(8), KCard(eyebrow: 'NOT CONNECTED', title: 'Could not do that', text: app.linkError, tone: CardTone.danger)],
      gap(12),
      Text("THIS IS ${app.name.text.toUpperCase()}'S PHONE", style: label()),
      gap(4),
      Text(app.link, style: body(14, color: app.paired ? K.ok : K.muted)),
      gap(8),
      if (app.paired)
        Btn('Unpair this phone', tone: Tone.outline, height: 56, size: 20, onTap: app.unpair)
      else ...[
        Field(name: 'PAIRING CODE', hint: 'A family member makes it in Kaabil on their phone or the web', controller: app.pairCode, keyboard: TextInputType.number),
        gap(8),
        Btn('Pair', sub: 'Their medicines come from the server', tone: Tone.ink, onTap: () => go(app.pair, 'Paired. The plan came from the server.')),
      ],
      gap(16),
      Text('FAMILY MEMBER', style: label()),
      gap(8),
      if (app.group != null) ...[
        Text('Signed in. The Family tab shows ${app.group!['personName']}\'s day from the server.', style: body(14, color: K.ok)),
        TextButton(onPressed: app.signOut, child: Text('Sign out', style: body(15, weight: FontWeight.w700).copyWith(decoration: TextDecoration.underline))),
      ] else ...[
        Field(name: 'EMAIL', hint: '', controller: app.email, keyboard: TextInputType.emailAddress),
        gap(8),
        Field(name: 'PASSWORD', hint: 'At least 10 characters', controller: app.password, obscure: true),
        gap(8),
        Btn('Sign in', sub: 'See their day, live', tone: Tone.outline, onTap: () => go(app.signIn, 'Signed in.')),
      ],
    ]);
  }
}

const _alertText = {
  'missed_dose': ('MISSED DOSE', 'No answer after two reminders'),
  'double_dose': ('DOUBLE DOSE FLAGGED', 'Claimed again, not logged'),
  'emergency': ('EMERGENCY', 'Emergency phrase or SOS'),
};

/// The Family tab when signed in: her day as the server has it, updated live.
class ServerDay extends StatelessWidget {
  const ServerDay({super.key});

  @override
  Widget build(BuildContext context) {
    watch(context);
    final g = app.group!;
    final slots = [
      for (final m in g['medicines'] as List)
        for (final t in m['times'] as List)
          (med: '${m['name']} ${m['strength']}'.trim(), time: t as String, dose: app.famDoses.cast<Map>().where((d) => d['slotId'] == slotFor(m['id'] as String, t)).firstOrNull),
    ]..sort((a, b) => a.time.compareTo(b.time));
    final open = app.famAlerts.cast<Map>().where((a) => a['acknowledgedAt'] == null).toList();
    final taken = slots.where((s) => s.dose != null).length;
    final devices = (g['devices'] as List).length;
    return Screen(content: [
      Row(children: [Tag('${(g['personName'] as String).toUpperCase()} · TODAY'), const Spacer(), KChip('Live', color: K.ok)]),
      gap(10),
      title("${g['personName']}'s day", size: 34),
      Text('From the server · $devices phone${devices == 1 ? '' : 's'} paired', style: body(14, color: K.muted)),
      gap(12),
      Row(children: [
        stat('Today', '$taken of ${slots.length}', 'answered'),
        const SizedBox(width: 8),
        stat('Alerts', open.isEmpty ? 'None' : '${open.length} new', open.isEmpty ? 'all seen' : _alertText[open.first['kind']]!.$1.toLowerCase(), alert: open.isNotEmpty),
      ]),
      gap(18),
      Text('DOSES', style: label()),
      gap(8),
      if (slots.isEmpty) Text('No medicines yet. Add them in the web app.', style: body(16, color: K.muted)),
      for (final s in slots) ...[
        DoseRow(
          title: s.med,
          sub: s.dose == null ? s.time : '${s.time} · logged at ${hhmm(DateTime.fromMillisecondsSinceEpoch(s.dose!['atMs'] as int))}',
          state: s.dose != null ? DoseState.taken : DoseState.pending,
        ),
        gap(10),
      ],
      gap(8),
      Text('ALERTS', style: label()),
      gap(8),
      if (app.famAlerts.isEmpty) Text('No alerts.', style: body(16, color: K.muted)),
      for (final a in app.famAlerts.cast<Map>().take(10)) ...[
        KCard(
          eyebrow: '${_alertText[a['kind']]!.$1} · ${hhmm(DateTime.fromMillisecondsSinceEpoch(a['atMs'] as int))}${a['acknowledgedAt'] != null ? ' · ACKNOWLEDGED' : ''}',
          title: _alertText[a['kind']]!.$2,
          text: 'In-app: ${a['delivery']['inApp']} · Push: not set up in this prototype',
          tone: a['acknowledgedAt'] == null ? CardTone.danger : CardTone.white,
        ),
        if (a['acknowledgedAt'] == null)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => app.acknowledge(a['id'] as String),
              child: Text('Acknowledge', style: body(15, weight: FontWeight.w700).copyWith(decoration: TextDecoration.underline)),
            ),
          ),
        gap(6),
      ],
      gap(12),
      Text("PAIR ${(g['personName'] as String).toUpperCase()}'S PHONE", style: label()),
      gap(8),
      if (app.famCode != null) ...[title(app.famCode!, size: 34), Text('One-time code. Type it on their phone under Settings → Pair.', style: body(14, color: K.muted)), gap(8)],
      Btn('Make a pairing code', tone: Tone.outline, height: 56, size: 20, onTap: app.makePairingCode),
    ]);
  }
}
