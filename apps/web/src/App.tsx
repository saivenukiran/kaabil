import { useEffect, useState } from 'react';
import { advance, fmtTime, getLanguage, initialState, jumpTo, LANGUAGES, setLang } from '@kaabil/core';
import { FamilyScreen } from './ui/FamilyScreen';
import { PersonScreen } from './ui/PersonScreen';
import { Roadmap } from './ui/Roadmap';
import { TestPanel } from './ui/TestPanel';
import { VoiceCheck } from './ui/VoiceCheck';
import { SettingsScreen } from './ui/SettingsScreen';
import { Onboarding } from './ui/Onboarding';
import { AccountScreen } from './ui/AccountScreen';
import { Landing } from './ui/Landing';
import { SiteFooter } from './ui/SiteFooter';
import { ReportScreen } from './ui/ReportScreen';
import { useThread } from './messages';
import { isPairedDevice, useCloud } from './cloud';
import { Icon } from './ui/parts';
import { resetDemo, update, useAppState } from './store';
import { getExtras, homeTab, resetExtras, updateExtras, useExtras } from './extras';
import { currentPart, currentTab, normalizeLocation, partFromPath, PATHS, pushTab, tabFromLegacyHash, tabFromPath, type Tab } from './routes';

// An old-style #family link becomes /family before anything is shown.
normalizeLocation();

const MAIN: { id: Tab; label: string; icon: string }[] = [
  { id: 'person', label: 'Person', icon: 'person' },
  { id: 'family', label: 'Family', icon: 'family' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];
const MORE_ALL: { id: Tab; label: string }[] = [
  { id: 'account', label: 'Account and sync' },
  { id: 'report', label: 'Weekly report' },
  { id: 'split', label: 'Side by side' },
  { id: 'tests', label: 'Test panel' },
  { id: 'voice', label: 'Voice check' },
  { id: 'roadmap', label: 'About this prototype' },
  { id: 'setup', label: 'Run setup again' },
];
/** Developer and judge views: listed only in demo mode (PR #33 UI-15). Settings still links to Voice check. */
const DEV_ONLY: Tab[] = ['split', 'tests', 'voice'];

export function App() {
  const state = useAppState();
  const extras = useExtras();
  const link = useCloud();
  const [tab, setTab] = useState<Tab>(() => currentTab() ?? (isPairedDevice() ? 'person' : 'welcome'));
  const [part, setPart] = useState(currentPart);
  const [navKey, setNavKey] = useState(0); // counts moves made by tapping a tab or a link, so each one can start at the top
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false); // the "More" menu in the top bar (wide screens)
  const familyUnread = useThread('family').unread;
  const go = (t: Tab, replace = false, p = '') => {
    pushTab(t, replace, p); // a new history entry, so the Back button returns here
    setTab(t);
    setPart(p);
    setNavKey((k) => k + 1);
    setMenuOpen(false);
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    // Back and Forward: show the view the address now names (the browser puts the scroll position back itself).
    const onPop = () => {
      setTab(currentTab() ?? (isPairedDevice() ? 'person' : 'welcome'));
      setPart(currentPart());
      setMoreOpen(false);
    };
    // Someone sets an old-style hash on a page that is already open: turn it into the path and show that view.
    const onHash = () => {
      const t = tabFromLegacyHash(window.location.hash); // the hash names the view; the path alone cannot (/ is the landing page)
      if (!t) return;
      normalizeLocation(); // #family becomes /family (and #invite/<id> becomes /invite/<id>)
      setTab(t);
      setPart('');
      setMoreOpen(false);
      window.scrollTo({ top: 0 });
    };
    // A link to another view (the brand, the footer, a guide card) is a normal link with a real address; open it without a page load.
    // A link that only points at a spot on this page (#how) is left to the browser.
    const onClick = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.('.more-menu')) setMenuOpen(false);
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.origin !== window.location.origin) return;
      if (a.hash && a.pathname === window.location.pathname) return;
      const t = tabFromPath(a.pathname);
      if (!t) return;
      e.preventDefault();
      go(t, false, partFromPath(a.pathname));
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onHash);
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('click', onClick);
    };
  }); // bound again on each render so the click handler always has the current go()
  // One tap to see Kaabil work: the sample medicine, the clock at 08:00, her screen. Only for someone who has not set up yet (it replaces the saved plan).
  const startDemo = () => {
    updateExtras((e) => ({ ...e, demo: true }));
    update(() => jumpTo(initialState(), '08:00'));
    go('person');
  };
  // Every tab or link starts its screen at the top. This runs after the new screen has drawn, so nothing it does on arrival can leave the
  // page halfway down. Back and Forward are not counted: the browser puts those back where they were.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [navKey]);
  // On a wide screen the whole view is on the page; a part in the address (/family/messages) says where to scroll to.
  useEffect(() => {
    if (part && window.matchMedia('(min-width: 900px)').matches) document.getElementById(part)?.scrollIntoView({ block: 'start' });
  }, [part, tab]);
  const home = homeTab(extras, isPairedDevice());
  // Each home leads its own tab bar: the dashboard first for a caregiver, the person's screen first on their phone.
  const tabs = home === 'family' ? [MAIN[1]!, MAIN[0]!, MAIN[2]!] : MAIN;
  const name = state.person.name || 'Person';
  const MORE = MORE_ALL.filter((t) => extras.demo || !DEV_ONLY.includes(t.id));
  const label = (t: { id: Tab; label: string }) => (t.id === 'person' ? name : t.label);

  // The first page everyone sees, except the person's own paired phone. "Try Kaabil" goes to the setup the app always started with;
  // someone who has already set up gets "Open Kaabil" instead, which continues where they left off.
  if (tab === 'welcome') return <Landing returning={extras.onboarded} onTry={() => go('setup')} onOpen={() => go(home)} onAccount={() => go('account')} onDemo={startDemo} />;

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <a className="brand" href={PATHS.welcome} title="Back to the main page">kaabil<small>PROTOTYPE</small></a>
          <nav className="top-nav" aria-label="Views">
            {tabs.map((t) => (
              <button key={t.id} type="button" data-view={t.id} className={`pill-btn ${tab === t.id ? 'active' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>{label(t)}</button>
            ))}
            <div className="more-menu">
              <button type="button" data-view="more" className={`pill-btn ${MORE.some((m) => m.id === tab) ? 'active' : ''}`} aria-haspopup="menu" aria-expanded={menuOpen} aria-current={MORE.some((m) => m.id === tab) ? "page" : undefined} onClick={() => setMenuOpen(!menuOpen)}>More <span aria-hidden="true">▾</span></button>
              {menuOpen && (
                <div className="more-pop" role="menu" aria-label="More views">
                  {MORE.map((t) => (
                    <button key={t.id} type="button" role="menuitem" data-view={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>{label(t)}</button>
                  ))}
                </div>
              )}
            </div>
          </nav>
          {extras.demo && <span className="clock" title="Demo clock">{fmtTime(state.clockMs)}</span>}
        </div>
        {/* Test material, off for real use: ?demo or the switch on About this prototype turns it on (PR #33 UI-14, UI-21). */}
        {extras.demo && <details className="demo">
          <summary>Demo controls and language{getLanguage(state.lang).review === 'draft' ? ' · draft language' : ''}</summary>
          {link.paired && <p className="notice">This browser is paired as the person's device: it runs on the real clock and the plan comes from the server.</p>}
          <div className="demo-body" role="group" aria-label="Demo controls" hidden={!!link.paired}>
            <button type="button" className="pill-btn" onClick={() => update((s) => advance(s, 1))}>+1 min</button>
            <button type="button" className="pill-btn" onClick={() => update((s) => advance(s, 10))}>+10 min</button>
            <button type="button" className="pill-btn" onClick={() => update((s) => jumpTo(s, '08:00'))}>Jump to 08:00</button>
            <button type="button" className="pill-btn" onClick={() => update((s) => jumpTo(s, '21:00'))}>Jump to 21:00</button>
            <button type="button" className="pill-btn" onClick={() => { resetDemo(); resetExtras(); go('setup'); }}>Reset demo</button>
          </div>
          <div className="demo-body" role="group" aria-label="Language">
            {LANGUAGES.map((l) => (
              <button key={l.code} type="button" lang={l.code} className={`pill-btn ${state.lang === l.code ? 'active' : ''}`} onClick={() => update((s) => setLang(s, l.code))}>{l.nativeName}</button>
            ))}
          </div>
          {getLanguage(state.lang).review === 'draft' && <p className="notice">This language is a draft and needs native-speaker review. Voice availability and accuracy vary by device.</p>}
        </details>}
      </header>

      <main key={tab} className={`view ${tab === 'split' ? 'split' : ''}`.trim()}>
        {/* One page title per view for screen readers (PR #33 UI-02); the screens keep their visible h2s. */}
        <h1 className="sr-only">Kaabil · {tab === 'person' ? `${name}'s screen` : tab === 'setup' ? 'Setup' : [...MAIN, ...MORE_ALL].find((t) => t.id === tab)?.label}</h1>
        {tab === 'setup' && <Onboarding done={() => go(homeTab(getExtras(), isPairedDevice()), true)} openAccount={() => go('account')} />}
        {(tab === 'person' || tab === 'split') && <PersonScreen part={tab === 'split' ? '' : part} />}
        {(tab === 'family' || tab === 'split') && <FamilyScreen part={tab === 'split' ? '' : part} openPerson={() => go('person')} openSettings={() => go('settings')} openVoice={() => go('voice')} openAccount={() => go('account')} openReport={() => go('report')} />}
        {tab === 'account' && <AccountScreen openFamily={() => go('family')} openPerson={() => go('person')} />}
        {tab === 'settings' && <SettingsScreen part={part} openFamily={() => go('family')} openVoice={() => go('voice')} openSetup={() => go('setup')} />}
        {tab === 'tests' && <TestPanel />}
        {tab === 'voice' && <VoiceCheck />}
        {tab === 'report' && <ReportScreen openFamily={() => go('family')} />}
        {tab === 'roadmap' && <Roadmap />}
      </main>

      <SiteFooter />

      {moreOpen && (
        <div className="more-sheet" role="menu" aria-label="More views">
          {MORE.map((t) => <button key={t.id} type="button" role="menuitem" data-view={t.id} className="btn outline" style={{ minHeight: 56 }} onClick={() => go(t.id)}><b style={{ fontSize: 20 }}>{t.label}</b></button>)}
        </div>
      )}
      <nav className="tabbar" aria-label="Views">
        {tabs.map((t) => (
          <button key={t.id} type="button" data-view={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}><Icon name={t.icon} />{label(t)}{t.id === 'family' && familyUnread > 0 && <span className="tab-badge" aria-label={`${familyUnread} new messages`}>{familyUnread}</span>}</button>
        ))}
        <button type="button" data-view="more" aria-expanded={moreOpen} aria-current={MORE_ALL.some((m) => m.id === tab) ? 'page' : undefined} onClick={() => setMoreOpen(!moreOpen)}><Icon name="more" />More</button>
      </nav>
    </div>
  );
}
