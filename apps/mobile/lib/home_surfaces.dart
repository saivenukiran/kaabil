import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'state.dart';
import 'ui.dart';

/// Kaabil outside the app, on Android (android/.../HomeSurfaces.kt):
///   - two home-screen widgets: the person's next medicine with SOS, and the family's day;
///   - on the person's phone, a floating bubble over other apps with SOS, call family and talk.
/// Both show the last snapshot this app pushed: they say when it was taken and never guess past it.
/// Elsewhere (tests, other platforms) every call quietly does nothing.
class HomeSurfaces {
  static const _ch = MethodChannel('kaabil/home');

  /// What a widget or bubble tap asked for: 'sos', 'call', 'dose' or 'family'. Root acts on it.
  static final action = ValueNotifier<String?>(null);
  static String _last = '';

  static Future<void> attach(AppState a) async {
    _ch.setMethodCallHandler((c) async {
      if (c.method == 'action') action.value = c.arguments as String?;
      if (c.method == 'bubble') bubbleShown.value = c.arguments == true;
    });
    try {
      action.value = await _ch.invokeMethod<String>('initialAction');
      bubbleShown.value = await _ch.invokeMethod<bool>('bubbleOn') ?? false;
    } catch (_) {/* no native side */}
    a.addListener(() => push(a));
    push(a);
  }

  /// Everything the widgets and the bubble show, as plain strings.
  static Map<String, String> snapshot(AppState a) {
    final g = a.group;
    int total, taken, open;
    if (g != null) {
      // Signed in: the family widget shows the care group from the server, as M04 does.
      final slots = [
        for (final m in g['medicines'] as List)
          for (final t in m['times'] as List) slotFor(m['id'] as String, t as String),
      ];
      final logged = a.famDoses.cast<Map>().map((d) => d['slotId']).toSet();
      total = slots.length;
      taken = slots.where(logged.contains).length;
      open = a.famAlerts.cast<Map>().where((x) => x['acknowledgedAt'] == null).length;
    } else {
      total = a.doses.length;
      taken = a.doses.where((d) => d.state == DoseState.taken).length;
      open = a.alerts.length;
    }
    final due = a.due;
    final contact = a.contacts.where((c) => c.phone.text.trim().isNotEmpty).firstOrNull;
    return {
      'person': g?['personName'] as String? ?? a.name.text,
      'nextTime': due?.time ?? '',
      'nextMed': due == null ? '' : a.medName,
      'today': '$taken of $total taken',
      'alerts': open == 0 ? 'No new alerts' : open == 1 ? '1 new alert' : '$open new alerts',
      'callLabel': contact == null ? '' : 'Call ${contact.name.text}',
      'callTel': contact?.tel.toString() ?? '',
      'asOf': hhmm(DateTime.now()),
    };
  }

  static void push(AppState a) {
    final s = snapshot(a);
    final key = (Map.of(s)..remove('asOf')).toString();
    if (key == _last) return; // only when something the surfaces show has changed
    _last = key;
    _ch.invokeMethod('update', s).catchError((_) => null);
  }

  /// Whether the person's floating bubble is on (the switch in Settings shows it).
  static final bubbleShown = ValueNotifier(false);

  /// Turn the bubble on or off. On: opens Android's "display over other apps" page when that is
  /// not allowed yet; the switch turns on when the person comes back having allowed it.
  static Future<void> bubble(bool on) async {
    try {
      bubbleShown.value = await _ch.invokeMethod<bool>('bubble', {'on': on}) ?? false;
    } catch (_) {
      bubbleShown.value = false;
    }
  }
}
