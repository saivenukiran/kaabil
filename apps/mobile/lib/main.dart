import 'package:material_ui/material_ui.dart';

import 'home_surfaces.dart';
import 'screens.dart';
import 'state.dart';
import 'ui.dart';

void main() => runApp(const KaabilApp());

class KaabilApp extends StatelessWidget {
  const KaabilApp({super.key});

  @override
  Widget build(BuildContext context) => AppScope(
        child: MaterialApp(
        title: 'Kaabil Hain Hum',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(seedColor: K.accent, surface: K.ground),
          fontFamily: 'Hind Guntur',
          scaffoldBackgroundColor: K.ground,
        ),
        home: const Root(),
        ),
      );
}

class Root extends StatefulWidget {
  const Root({super.key});
  @override
  State<Root> createState() => _RootState();
}

class _RootState extends State<Root> {
  bool splash = true;
  int tab = 0;
  bool _homeShown = false;

  /// Two flows, two homes: the person's phone (paired, or set up for themselves) opens on their screen;
  /// a caregiver opens on the family dashboard.
  int get home => app.paired || !app.helping ? 0 : 1;

  @override
  void initState() {
    super.initState();
    Future.delayed(const Duration(milliseconds: 2200), () => mounted ? setState(() => splash = false) : null);
    HomeSurfaces.action.addListener(_onAction);
    HomeSurfaces.attach(app);
  }

  @override
  void dispose() {
    HomeSurfaces.action.removeListener(_onAction);
    super.dispose();
  }

  /// A tap on a home-screen widget or the bubble.
  void _onAction() {
    final a = HomeSurfaces.action.value;
    if (a == null || !app.onboarded) return;
    HomeSurfaces.action.value = null;
    setState(() {
      splash = false;
      tab = a == 'family' ? 1 : 0;
    });
    if (a == 'sos') app.sos();
    if (a == 'call') app.callFamily();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: app,
        builder: (context, _) {
          final Widget page;
          if (splash) {
            page = const Splash();
          } else if (!app.onboarded) {
            tab = 0;
            _homeShown = false;
            page = const Onboarding();
          } else {
            if (!_homeShown) {
              _homeShown = true;
              tab = home;
            }
            page = Column(children: [
              Expanded(child: const [PersonTab(), M04(), M07(), M08()][tab]),
              _Tabs(tab, (i) => setState(() => tab = i)),
            ]);
          }
          return Scaffold(body: AnimatedSwitcher(duration: const Duration(milliseconds: 300), child: page));
        },
      );
}

/// Bottom version of the canvas NavBar: ink bar, the active tab an accent pill.
class _Tabs extends StatelessWidget {
  const _Tabs(this.active, this.onTap);
  final int active;
  final ValueChanged<int> onTap;

  static const items = [
    (Icons.record_voice_over, 'Amma'),
    (Icons.family_restroom, 'Family'),
    (Icons.settings, 'Settings'),
    (Icons.checklist, 'Roadmap'),
  ];

  @override
  Widget build(BuildContext context) => ColoredBox(
        color: K.ink,
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
            child: Row(children: [
              for (var i = 0; i < items.length; i++)
                Expanded(
                  child: Semantics(
                    selected: i == active,
                    button: true,
                    child: GestureDetector(
                      onTap: () => onTap(i),
                      child: Container(
                        height: 60,
                        margin: const EdgeInsets.symmetric(horizontal: 3),
                        decoration: BoxDecoration(
                          color: i == active ? K.accent : null,
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Icon(items[i].$1, color: i == active ? K.ink : K.white, size: 24),
                          Text(i == 0 ? app.name.text : items[i].$2,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: body(13,
                                  weight: i == active ? FontWeight.w700 : FontWeight.w600,
                                  color: i == active ? K.ink : K.white,
                                  height: 1.2)),
                        ]),
                      ),
                    ),
                  ),
                ),
            ]),
          ),
        ),
      );
}
