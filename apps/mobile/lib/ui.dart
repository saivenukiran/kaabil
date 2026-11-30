// Design tokens and components from the Doop canvas kGad49jcIR (Mobile page).
// Names follow the canvas: Button, Card, ChoiceCard, Stepper, Tag, Chip, Field,
// DoseRow, ToggleRow, StatusRow, MedPhoto, Swatch, Mascot.
import 'dart:math' as math;

import 'package:flutter/scheduler.dart';
import 'package:material_ui/material_ui.dart';

/// The pastel direction (canvas guide "kaabil-pastel-direction"): warm off-white ground,
/// navy ink, lavender emphasis, mauve outlines, little or no shadow.
class K {
  static const ink = Color(0xFF23334B);
  static const white = Color(0xFFFFFFFF);
  static const ground = Color(0xFFFAF7F5);
  static const surfaceDark = Color(0xFF2C3D56);
  static const lineDark = Color(0xFF4B5B73);
  static const muted = Color(0xFF575366);
  static const mutedDark = Color(0xFFCFCFC8);
  static const accent = Color(0xFFECE3F1); // lavender
  static const line = Color(0xFFCBBDCE);
  static const outline = Color(0xFF8B7B8D);
  static const ring = Color(0xFFB5A1BD);
  static const okSoft = Color(0xFFE3F1E8);
  static const dangerSoft = Color(0xFFFBE4E7);
  static const ok = Color(0xFF187A43);
  static const okSolid = Color(0xFF17743F);
  static const danger = Color(0xFFD7263D);
  static const blush = Color(0xFFF7A48B);
  static const radius = 18.0;
  static const screen = 24.0;
  static const gap = 12.0;
}

enum MedColour {
  blue('Blue', Color(0xFF2F6FDE)),
  pink('Pink', Color(0xFFE0529C)),
  orange('Orange', Color(0xFFF0832A)),
  purple('Purple', Color(0xFF7B4FD1)),
  teal('Teal', Color(0xFF14968F));

  const MedColour(this.label, this.color);
  final String label;
  final Color color;
}

/// Baloo Tammudu 2 is a variable font: weight goes through the wght axis.
TextStyle display(double size, {FontWeight weight = FontWeight.w800, Color? color, double height = 1.3}) => TextStyle(
      fontFamily: 'Baloo Tammudu 2',
      fontSize: size,
      fontWeight: weight,
      fontVariations: [FontVariation('wght', weight.value.toDouble())],
      color: color,
      height: height,
    );

TextStyle body(double size, {FontWeight weight = FontWeight.w400, Color? color, double height = 1.35}) =>
    TextStyle(fontFamily: 'Hind Guntur', fontSize: size, fontWeight: weight, color: color, height: height);

TextStyle label({Color color = K.muted}) =>
    body(12, weight: FontWeight.w700, color: color, height: 1.3).copyWith(letterSpacing: 1.2);

/// A rounded box with a thin border. The pastel direction drops the old hard shadows.
BoxDecoration box({Color fill = K.white, Color border = K.line, double width = 1.5}) => BoxDecoration(
      color: fill,
      border: Border.all(color: border, width: width),
      borderRadius: BorderRadius.circular(K.radius),
    );

// ---------- Button ----------

enum Tone { accent, ink, ok, danger, outline, outlineDanger, outlineDark }

class Btn extends StatefulWidget {
  const Btn(this.label, {super.key, this.sub, this.tone = Tone.accent, required this.onTap, this.height = 72, this.size = 24});
  final double height;
  final double size;
  final String label;
  final String? sub;
  final Tone tone;
  final VoidCallback? onTap;

  @override
  State<Btn> createState() => _BtnState();
}

class _BtnState extends State<Btn> {
  bool down = false;

  @override
  Widget build(BuildContext context) {
    final (Color fill, Color fg, Color border) = switch (widget.tone) {
      Tone.accent => (K.accent, K.ink, K.line),
      Tone.ink => (K.ink, K.ground, K.ink),
      Tone.ok => (K.okSolid, K.white, K.okSolid),
      Tone.danger => (K.danger, K.white, K.danger),
      Tone.outline => (K.white, K.ink, K.line),
      Tone.outlineDanger => (K.white, K.danger, K.line),
      Tone.outlineDark => (Colors.transparent, K.white, K.white),
    };
    final reduce = MediaQuery.disableAnimationsOf(context);
    final pressed = down && !reduce;
    return Semantics(
      button: true,
      label: [widget.label, widget.sub].whereType<String>().join(', '),
      excludeSemantics: true,
      child: GestureDetector(
        onTapDown: (_) => setState(() => down = true),
        onTapUp: (_) => setState(() => down = false),
        onTapCancel: () => setState(() => down = false),
        onTap: widget.onTap,
        child: AnimatedContainer(
          duration: reduce ? Duration.zero : const Duration(milliseconds: 180),
          curve: const Cubic(.2, .8, .2, 1),
          transform: Matrix4.diagonal3Values(pressed ? .98 : 1, pressed ? .98 : 1, 1),
          transformAlignment: Alignment.center,
          constraints: BoxConstraints(minHeight: widget.height),
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
          decoration: box(fill: fill, border: border),
          alignment: Alignment.center,
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(widget.label, textAlign: TextAlign.center, style: display(widget.size, color: fg, height: 1.35)),
            if (widget.sub != null && widget.sub!.isNotEmpty)
              Text(widget.sub!, textAlign: TextAlign.center, style: body(14, color: fg, height: 1.3)),
          ]),
        ),
      ),
    );
  }
}

// ---------- Card ----------

enum CardTone { white, accent, dark, danger }

class KCard extends StatelessWidget {
  const KCard({super.key, this.eyebrow, required this.title, this.text, this.tone = CardTone.white});
  final String? eyebrow;
  final String title;
  final String? text;
  final CardTone tone;

  @override
  Widget build(BuildContext context) {
    final (Color fill, Color border, Color fg, Color eye, Color sub) = switch (tone) {
      CardTone.white => (K.white, K.line, K.ink, K.muted, K.muted),
      CardTone.accent => (K.accent, K.accent, K.ink, K.muted, K.ink),
      CardTone.dark => (K.surfaceDark, K.lineDark, K.white, K.accent, K.mutedDark),
      CardTone.danger => (K.white, K.danger, K.ink, K.danger, K.muted),
    };
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(18, 14, 18, 14),
      decoration: box(fill: fill, border: border),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (eyebrow != null) Text(eyebrow!, style: label(color: eye)),
        Padding(
          padding: EdgeInsets.only(top: eyebrow != null ? 8 : 0),
          child: Text(title, style: display(24, weight: FontWeight.w700, color: fg)),
        ),
        if (text != null && text!.isNotEmpty)
          Padding(padding: const EdgeInsets.only(top: 4), child: Text(text!, style: body(16, color: sub))),
      ]),
    );
  }
}

// ---------- ChoiceCard ----------

class ChoiceCard extends StatelessWidget {
  const ChoiceCard({super.key, required this.icon, required this.title, required this.hint, required this.on, this.check = false, required this.onTap});
  final IconData icon;
  final String title;
  final String hint;
  final bool on;
  final bool check;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      checked: on,
      inMutuallyExclusiveGroup: !check,
      label: '$title. $hint',
      excludeSemantics: true,
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          constraints: const BoxConstraints(minHeight: 76),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: box(fill: on ? K.accent : K.white, border: on ? K.ink : K.line, width: on ? 2 : 1.5),
          child: Row(children: [
            Icon(icon, size: 34, color: K.ink),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: display(20, weight: FontWeight.w700)),
                Text(hint, style: body(15, color: on ? K.ink : K.muted)),
              ]),
            ),
            const SizedBox(width: 14),
            Container(
              width: 30,
              height: 30,
              decoration: BoxDecoration(
                color: on ? K.ink : K.white,
                border: Border.all(color: K.ink, width: 2),
                borderRadius: BorderRadius.circular(check ? 8 : 15),
              ),
              child: on ? const Icon(Icons.check, size: 18, color: K.white, weight: 900) : null,
            ),
          ]),
        ),
      ),
    );
  }
}

// ---------- Stepper ----------

class StepBar extends StatelessWidget {
  const StepBar(this.step, this.text, {super.key});
  final int step;
  final String text;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(text, style: label()),
        const SizedBox(height: 6),
        Row(children: [
          for (var i = 1; i <= 4; i++) ...[
            if (i > 1) const SizedBox(width: 6),
            Expanded(
              child: Container(
                height: 10,
                decoration: BoxDecoration(
                  color: i <= step ? K.outline : K.white,
                  border: Border.all(color: K.outline, width: 1.5),
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
            ),
          ],
        ]),
      ]);
}

// ---------- Tag, Chip ----------

class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.accent = false});
  final String text;
  final bool accent;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(12, 5, 12, 3),
        decoration: BoxDecoration(
          color: accent ? K.accent : K.white,
          border: Border.all(color: accent ? K.accent : K.outline, width: 1.5),
          borderRadius: BorderRadius.circular(99),
        ),
        child: Text(text, style: label(color: K.ink)),
      );
}

class KChip extends StatelessWidget {
  const KChip(this.text, {super.key, this.color = K.accent, this.onTap});
  final String text;
  final Color color;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final chip = Container(
      padding: EdgeInsets.symmetric(horizontal: onTap == null ? 12 : 18, vertical: onTap == null ? 4 : 12),
      decoration: BoxDecoration(border: Border.all(color: color, width: 1.5), borderRadius: BorderRadius.circular(99)),
      child: Text(text, style: body(onTap == null ? 14 : 18, weight: FontWeight.w700, color: color, height: 1.3)),
    );
    return onTap == null ? chip : Semantics(button: true, child: GestureDetector(onTap: onTap, child: chip));
  }
}

// ---------- Field ----------

class Field extends StatelessWidget {
  const Field({super.key, required this.name, required this.hint, this.value, this.controller, this.obscure = false, this.keyboard});
  final bool obscure;
  final TextInputType? keyboard;
  final String name;
  final String hint;
  final String? value;
  final TextEditingController? controller;

  @override
  Widget build(BuildContext context) {
    final v = display(24, weight: FontWeight.w700, height: 1.4);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
      decoration: box(),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(name, style: label()),
        if (controller != null)
          TextField(
            controller: controller,
            obscureText: obscure,
            keyboardType: keyboard,
            autocorrect: !obscure,
            style: v,
            cursorColor: K.ink,
            decoration: const InputDecoration(isDense: true, border: InputBorder.none, contentPadding: EdgeInsets.only(top: 2)),
          )
        else
          Text(value ?? '', style: v),
        Text(hint, style: body(14, color: K.muted)),
      ]),
    );
  }
}

// ---------- DoseRow, ToggleRow, StatusRow ----------

enum DoseState { taken, pending, missed }

class DoseRow extends StatelessWidget {
  const DoseRow({super.key, required this.title, required this.sub, required this.state});
  final String title;
  final String sub;
  final DoseState state;

  @override
  Widget build(BuildContext context) {
    final c = switch (state) { DoseState.taken => K.ok, DoseState.missed => K.danger, DoseState.pending => K.muted };
    final word = switch (state) { DoseState.taken => 'Taken', DoseState.missed => 'Missed', DoseState.pending => 'Pending' };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: box(border: state == DoseState.missed ? K.danger : K.line),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: display(18, weight: FontWeight.w700)),
            Text(sub, style: body(14, color: K.muted, height: 1.3)),
          ]),
        ),
        Container(
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 2),
          decoration: BoxDecoration(
            color: switch (state) { DoseState.taken => K.okSoft, DoseState.missed => K.dangerSoft, DoseState.pending => null },
            border: Border.all(color: c, width: 1.5),
            borderRadius: BorderRadius.circular(99),
          ),
          child: Text(word, style: body(14, weight: FontWeight.w700, color: c, height: 1.3)),
        ),
      ]),
    );
  }
}

class ToggleRow extends StatelessWidget {
  const ToggleRow({super.key, required this.title, required this.hint, required this.on, required this.onChanged, this.plain = false});
  final String title;
  final String hint;
  final bool on;
  final ValueChanged<bool> onChanged;
  final bool plain; // no box: a line inside another box

  @override
  Widget build(BuildContext context) {
    final sw = AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      width: 56,
      height: 32,
      padding: const EdgeInsets.all(2),
      alignment: on ? Alignment.centerRight : Alignment.centerLeft,
      decoration: BoxDecoration(
        color: on ? K.okSolid : K.white,
        border: Border.all(color: K.ink, width: 2),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Container(
        width: 22,
        height: 22,
        decoration: BoxDecoration(color: K.white, shape: BoxShape.circle, border: Border.all(color: K.ink, width: 2)),
      ),
    );
    final row = Row(children: [
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: body(plain ? 16 : 18, weight: plain ? FontWeight.w600 : FontWeight.w700, height: 1.3)),
          if (hint.isNotEmpty) Text(hint, style: body(14, color: K.muted, height: 1.3)),
        ]),
      ),
      const SizedBox(width: 16),
      Text(on ? 'On' : 'Off', style: body(14, weight: FontWeight.w700)),
      const SizedBox(width: 8),
      sw,
    ]);
    return Semantics(
      toggled: on,
      label: title,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onChanged(!on),
        child: plain
            ? Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: row)
            : Container(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12), decoration: box(), child: row),
      ),
    );
  }
}

enum RowState { works, placeholder, key, data }

class StatusRow extends StatelessWidget {
  const StatusRow(this.text, {super.key, this.status = 'Works', this.state = RowState.works});
  final String text;
  final String status;
  final RowState state;

  @override
  Widget build(BuildContext context) {
    final c = switch (state) { RowState.works => K.ok, RowState.placeholder => K.muted, RowState.key => K.danger, RowState.data => K.ink };
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 9),
      decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: K.accent, width: 1.5))),
      child: Row(children: [
        Expanded(child: Text(text, style: body(16, height: 1.3))),
        Container(
          padding: const EdgeInsets.fromLTRB(12, 3, 12, 1),
          decoration: BoxDecoration(border: Border.all(color: c, width: 2.5), borderRadius: BorderRadius.circular(99)),
          child: Text(status, style: body(14, weight: FontWeight.w700, color: c, height: 1.3)),
        ),
      ]),
    );
  }
}

// ---------- MedPhoto, Swatch ----------

class MedPhoto extends StatelessWidget {
  const MedPhoto({super.key, required this.colour, this.size = 96});
  final MedColour colour;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
        image: true,
        label: 'Photo of the medicine pack, ${colour.label}',
        excludeSemantics: true,
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Container(
            width: size,
            height: size,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: colour.color, width: 7),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(15),
              child: Image.asset('assets/images/medicine.jpg', fit: BoxFit.cover),
            ),
          ),
          Transform.translate(
            offset: const Offset(0, -14),
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 2, 12, 0),
              decoration: BoxDecoration(
                color: colour.color,
                border: Border.all(color: K.white, width: 1.5),
                borderRadius: BorderRadius.circular(99),
              ),
              child: Text(colour.label.toUpperCase(), style: label(color: K.white).copyWith(fontSize: 13, height: 1.5)),
            ),
          ),
        ]),
      );
}

class Swatch extends StatelessWidget {
  const Swatch({super.key, required this.colour, required this.on, required this.onTap});
  final MedColour colour;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        checked: on,
        inMutuallyExclusiveGroup: true,
        label: colour.label,
        excludeSemantics: true,
        child: GestureDetector(
          onTap: onTap,
          child: SizedBox(
            width: 56,
            child: Column(children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: colour.color,
                  shape: BoxShape.circle,
                  border: Border.all(color: K.ink, width: 3),
                  boxShadow: on
                      ? const [BoxShadow(color: K.ink, spreadRadius: 6), BoxShadow(color: K.ground, spreadRadius: 3)]
                      : null,
                ),
                child: on ? const Icon(Icons.check, color: K.white, size: 22) : null,
              ),
              const SizedBox(height: 4),
              Text(colour.label, style: body(13, weight: on ? FontWeight.w800 : FontWeight.w600, height: 1.3)),
            ]),
          ),
        ),
      );
}

// ---------- Mascot ----------

enum MascotState { idle, listening, speaking }

/// Kaabil's eyes (the canvas Mascot): brows and two big eyes. The pupils glance and the eyes blink;
/// rings breathe on a 3.2s loop while listening; the brows lift while speaking. All motion stops with reduce-motion.
class Mascot extends StatefulWidget {
  const Mascot({super.key, this.state = MascotState.idle, this.size = 236, this.photo = false});
  final MascotState state;
  final double size;
  final bool photo;

  @override
  State<Mascot> createState() => _MascotState();
}

class _MascotState extends State<Mascot> with SingleTickerProviderStateMixin {
  late final Ticker _ticker;
  final _t = ValueNotifier<double>(0);

  @override
  void initState() {
    super.initState();
    _ticker = createTicker((e) => _t.value = e.inMicroseconds / 1e6)..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    _t.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.disableAnimationsOf(context);
    final s = widget.size;
    return Semantics(
      image: true,
      label: switch (widget.state) {
        MascotState.listening => 'Kaabil is listening',
        MascotState.speaking => 'Kaabil is speaking',
        MascotState.idle => 'Kaabil',
      },
      excludeSemantics: true,
      child: SizedBox(
        width: s,
        height: s,
        child: Stack(alignment: Alignment.center, children: [
          if (widget.state == MascotState.listening)
            ValueListenableBuilder(
              valueListenable: _t,
              builder: (_, t, _) => CustomPaint(size: Size(s, s), painter: _Rings(still ? 0 : t)),
            ),
          SizedBox(
            width: s * .78,
            height: s * .78,
            child: widget.photo
                ? Container(
                    foregroundDecoration:
                        BoxDecoration(shape: BoxShape.circle, border: Border.all(color: K.ink, width: 4)),
                    child: ClipOval(child: Image.asset('assets/images/family.jpg', fit: BoxFit.cover)),
                  )
                : ValueListenableBuilder(
                    valueListenable: _t,
                    builder: (_, t, _) => CustomPaint(
                      painter: _Eyes(still ? 0 : t, DefaultTextStyle.of(context).style.color ?? K.ink,
                          speaking: widget.state == MascotState.speaking),
                    ),
                  ),
          ),
        ]),
      ),
    );
  }
}

double _wave(double t, double period) => .5 - .5 * math.cos(2 * math.pi * (t % period) / period);

/// The eyes, drawn in the canvas's 280×170 box and scaled to fit. Brows take the text colour, so they show on light and dark screens.
class _Eyes extends CustomPainter {
  _Eyes(this.t, this.brow, {this.speaking = false});
  final double t;
  final Color brow;
  final bool speaking;

  @override
  void paint(Canvas c, Size size) {
    final k = size.width / 280;
    c.translate(0, (size.height - 170 * k) / 2);
    c.scale(k);
    final lift = speaking ? -8 * _wave(t, .8) : 0.0;
    c.drawPath(
        Path()
          ..moveTo(38, 35 + lift)
          ..quadraticBezierTo(63, 13 + lift, 90, 27 + lift)
          ..moveTo(190, 27 + lift)
          ..quadraticBezierTo(217, 13 + lift, 242, 35 + lift),
        Paint()
          ..color = brow
          ..style = PaintingStyle.stroke
          ..strokeWidth = 12
          ..strokeCap = StrokeCap.round);
    // A blink: a quick squeeze every 6 s.
    final p = (t % 6) / 6;
    final open = p > .94 && p < 1 ? (1 - math.sin((p - .94) / .06 * math.pi) * .9) : 1.0;
    final glance = 6 * _wave(t, 6);
    for (final cx in [76.0, 204.0]) {
      c.save();
      c.translate(cx, 104);
      c.scale(1, open);
      c.drawOval(Rect.fromCenter(center: Offset.zero, width: 104, height: 110), Paint()..color = const Color(0xFFFFFDFB));
      c.drawCircle(Offset(10 + glance, 6), 32, Paint()..color = const Color(0xFF23334B));
      c.drawCircle(Offset(glance, -5), 10, Paint()..color = const Color(0xFFFFFFFF));
      c.restore();
    }
  }

  @override
  bool shouldRepaint(_Eyes old) => old.t != t || old.brow != brow || old.speaking != speaking;
}

class _Rings extends CustomPainter {
  _Rings(this.t);
  final double t;

  @override
  void paint(Canvas c, Size size) {
    final r = size.width / 2;
    final center = size.center(Offset.zero);
    for (final (inset, o, delay) in [(0.0, .3, 0.0), (.08, .55, .4)]) {
      final w = _wave(t - delay, 3.2);
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..color = K.ring.withValues(alpha: (o * (1 + .6 * w)).clamp(0, 1));
      c.drawCircle(center, (r - 1.5) * (1 - inset * 2) * (1 + .05 * w), paint);
    }
  }

  @override
  bool shouldRepaint(_Rings old) => old.t != t;
}
