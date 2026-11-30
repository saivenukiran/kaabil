import { useThread } from '../messages';

const FAMILY_TABS = [
  { part: '', label: 'Today', href: '/family' },
  { part: 'medicines', label: 'Medicines', href: '/family/medicines' },
  { part: 'everyday', label: 'Everyday', href: '/family/everyday' },
  { part: 'messages', label: 'Messages', href: '/family/messages' },
  { part: 'week', label: 'History', href: '/family/week' },
];

/**
 * On a phone the family's dashboard is four short pages instead of one long one. These are real links (the app opens them without a
 * page load), so Back and Forward step through them. On a wide screen the whole dashboard is shown and this strip is hidden.
 */
export function FamilySubNav({ part }: { part: string }) {
  const unread = useThread('family').unread;
  return (
    <nav className="subnav family-subnav" aria-label="Family sections">
      {FAMILY_TABS.map((t) => (
        <a key={t.part} href={t.href} aria-current={part === t.part ? 'page' : undefined}>
          {t.label}
          {t.part === 'messages' && unread > 0 && <span className="tab-badge inline">{unread}</span>}
        </a>
      ))}
    </nav>
  );
}

const PERSON_TITLE: Record<string, string> = { messages: 'Messages', medicines: 'My medicines', day: 'My day', feeling: 'How I feel today' };

/**
 * The person's home stays one simple screen: the tiles on it (PersonTiles) open the pages. A page has a clear way back. Hidden on a
 * wide screen, where everything is on the page.
 */
export function PersonSubNav({ part }: { part: string }) {
  if (part) {
    return (
      <nav className="subnav person-subnav" aria-label="Back to home">
        <a className="subnav-back" href="/person">‹ Back</a>
        <b>{PERSON_TITLE[part] ?? ''}</b>
      </nav>
    );
  }
  return null;
}

const SETTINGS_ROWS = [
  { part: 'person', title: 'Person and medicines', text: 'Name, how Kaabil addresses them, the medicine plan' },
  { part: 'language', title: 'Language and voice', text: 'The language of their screen, voice check' },
  { part: 'access', title: 'Accessibility and screen', text: 'What is hard for them, the theme of their screen' },
  { part: 'alerts', title: 'Alerts and emergency card', text: 'When to tell the family, who to call, the card for a helper' },
  { part: 'privacy', title: 'Privacy and data', text: 'What is kept, and deleting it from this browser' },
];

/** Settings on a phone: a menu of rows, each opening one short page with a way back. Hidden on a wide screen, where every card is on the page. */
export function SettingsMenu({ part }: { part: string }) {
  if (part) {
    const row = SETTINGS_ROWS.find((r) => r.part === part);
    return (
      <nav className="subnav person-subnav settings-back" aria-label="Back to settings">
        <a className="subnav-back" href="/settings">‹ Settings</a>
        <b>{row?.title}</b>
      </nav>
    );
  }
  return (
    <nav className="settings-menu" aria-label="Settings sections">
      {SETTINGS_ROWS.map((r) => (
        <a key={r.part} href={`/settings/${r.part}`}>
          <span><b>{r.title}</b><small>{r.text}</small></span>
          <span aria-hidden="true">›</span>
        </a>
      ))}
    </nav>
  );
}
