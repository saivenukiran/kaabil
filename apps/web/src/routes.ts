/**
 * The address of every view. Each view has its own path, so the browser's Back and Forward buttons step through the views the way
 * people expect, a view can be bookmarked or shared, and a reload stays where you were. `/` is the landing page.
 *
 * Older links used a hash (`#family`, `#invite/<id>`). They still work: the hash is turned into the path when the page opens.
 */
export type Tab = 'person' | 'family' | 'settings' | 'account' | 'split' | 'tests' | 'voice' | 'roadmap' | 'setup' | 'welcome' | 'report';

export const PATHS: Record<Tab, string> = {
  welcome: '/',
  person: '/person',
  family: '/family',
  report: '/report',
  settings: '/settings',
  account: '/account',
  setup: '/setup',
  roadmap: '/about',
  split: '/side-by-side',
  tests: '/test-panel',
  voice: '/voice-check',
};

const BY_PATH = new Map<string, Tab>((Object.entries(PATHS) as [Tab, string][]).map(([tab, path]) => [path, tab]));
const INVITE_PATH = /^\/invite\/([\w-]+)$/;

/**
 * The parts of a long view that a phone shows one at a time, each at its own address (/family/messages). On a wide screen the
 * whole view is shown and the part only says where to scroll.
 */
export const SUBS: Partial<Record<Tab, string[]>> = {
  family: ['medicines', 'everyday', 'messages', 'week'],
  person: ['messages', 'medicines', 'day', 'feeling'],
  settings: ['person', 'language', 'access', 'alerts', 'privacy'],
};
const SUB_PATH = /^(\/[\w-]+)\/([\w-]+)$/;

/** The part an address names ('' for the view itself). */
export function partFromPath(pathname: string): string {
  const m = SUB_PATH.exec(pathname.replace(/\/+$/, ''));
  const tab = m ? BY_PATH.get(m[1] as string) : undefined;
  return tab && m && SUBS[tab]?.includes(m[2] as string) ? (m[2] as string) : '';
}

/** The view an address belongs to, or null when it is none of ours (a deep link we do not know). */
export function tabFromPath(pathname: string): Tab | null {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/welcome') return 'welcome';
  if (INVITE_PATH.test(p)) return 'account'; // an invitation link: the account page, with the invitation on top
  const m = SUB_PATH.exec(p);
  if (m) {
    const tab = BY_PATH.get(m[1] as string);
    return tab && SUBS[tab]?.includes(m[2] as string) ? tab : null;
  }
  return BY_PATH.get(p) ?? null;
}

/** An old-style link: `#family`, `#welcome`, `#invite/<id>`. */
export function tabFromLegacyHash(hash: string): Tab | null {
  const h = hash.replace(/^#/, '');
  if (/^invite\/[\w-]+$/.test(h)) return 'account';
  return h in PATHS ? (h as Tab) : null;
}

/** The view this browser is showing now: the path first, then an old-style hash. */
export const currentTab = (): Tab | null => tabFromPath(window.location.pathname) ?? tabFromLegacyHash(window.location.hash);

/** The invitation id in `/invite/<id>` (or the old `#invite/<id>`), or ''. */
export const inviteIdFromLocation = (): string => INVITE_PATH.exec(window.location.pathname)?.[1] ?? /^#invite\/([\w-]+)$/.exec(window.location.hash)?.[1] ?? '';

/** The part of the view this browser is showing now ('' for the view itself). */
export const currentPart = (): string => partFromPath(window.location.pathname);

export const invitePath = (id: string): string => `/invite/${id}`;

/**
 * Show a view at its own address. `replace` swaps the current history entry (for a redirect), otherwise a new entry is added so Back
 * returns here. Anything after the path in the query (?demo) is kept.
 */
export function pushTab(tab: Tab, replace = false, part = ''): void {
  const url = PATHS[tab] + (part && SUBS[tab]?.includes(part) ? `/${part}` : '') + window.location.search;
  if (url === window.location.pathname + window.location.search && window.location.hash === '') return;
  window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
}

/** Once, as the page opens: an old-style `#family` link becomes `/family`, and `#invite/<id>` becomes `/invite/<id>`. */
export function normalizeLocation(): void {
  const legacy = tabFromLegacyHash(window.location.hash);
  if (!legacy) return;
  const onlyHash = tabFromPath(window.location.pathname) === null || window.location.pathname === '/';
  if (!onlyHash) return;
  const id = /^#invite\/([\w-]+)$/.exec(window.location.hash)?.[1];
  window.history.replaceState(null, '', (id ? invitePath(id) : PATHS[legacy]) + window.location.search);
}
