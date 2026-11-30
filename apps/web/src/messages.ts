/**
 * One conversation between the family and the person, kept in one of two places:
 *  - on the server, when this browser is a signed-in family member with a care group (family side) or the person's paired phone (person side);
 *  - on this browser alone, otherwise: the demo, where one browser plays both sides and no account is needed.
 * Text only. Nothing in a message is ever run or followed; it is shown as text.
 */
import { useSyncExternalStore } from 'react';
import type { MessageDto } from '@kaabil/contract';
import * as cloud from './cloud';
import { useAppState } from './store';

export type Side = 'family' | 'person';
export const MAX_MESSAGE = 300;

const KEY = 'kaabil.web.messages.v1';
const KEEP = 200;
const listeners = new Set<() => void>();
let local: MessageDto[] = readLocal();

function readLocal(): MessageDto[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as MessageDto[]).filter((m) => m && typeof m.id === 'string' && typeof m.text === 'string' && (m.from === 'family' || m.from === 'person')).slice(-KEEP) : [];
  } catch {
    return [];
  }
}
function writeLocal(next: MessageDto[]): void {
  local = next.slice(-KEEP);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(local));
  } catch {
    // Private mode: the thread lives in memory until the page closes.
  }
  listeners.forEach((l) => l());
}
window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    local = readLocal();
    listeners.forEach((l) => l());
  }
});
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const snapshot = () => local;

export interface Thread {
  messages: MessageDto[];
  /** Messages the OTHER side wrote that this side has not opened. */
  unread: number;
  /** Where the conversation lives: with the family on the server, or on this browser alone. */
  shared: boolean;
  canSend: boolean;
  send: (text: string) => Promise<string | undefined>;
  markRead: () => void;
}

/** Clean text for sending: trimmed, within the limit, and never empty. Returns an error in plain words, or the text. */
export function checkMessage(text: string): { ok: true; text: string } | { ok: false; error: string } {
  const t = text.trim();
  if (t === '') return { ok: false, error: 'Write or say something first.' };
  if (t.length > MAX_MESSAGE) return { ok: false, error: `That is too long. Keep it under ${MAX_MESSAGE} characters.` };
  if (t.includes('\u0000')) return { ok: false, error: 'That message has a character that cannot be sent.' };
  return { ok: true, text: t };
}

export function useThread(side: Side): Thread {
  const link = cloud.useCloud();
  const state = useAppState();
  const localMessages = useSyncExternalStore(subscribe, snapshot);
  const shared = side === 'family' ? !!link.group : link.paired !== null;
  const messages = shared ? link.messages : localMessages;
  const unread = messages.filter((m) => m.from !== side && !m.read).length;
  const canSend = side === 'family' ? link.group?.role !== 'viewer' : true;

  const send = async (text: string): Promise<string | undefined> => {
    const c = checkMessage(text);
    if (!c.ok) return c.error;
    if (!canSend) return 'You can read the messages, but a viewer cannot send one.';
    if (shared) {
      await cloud.sendMessage(side, c.text);
      return link.error || cloud.getCloud().error || undefined;
    }
    const by = side === 'family' ? 'Family' : state.person.name || 'Person';
    writeLocal([...local, { id: `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, from: side, by, text: c.text, at: Date.now(), read: false }]);
    return undefined;
  };
  const markRead = () => {
    if (unread === 0) return;
    if (shared) void cloud.markMessagesRead(side);
    else writeLocal(local.map((m) => (m.from !== side && !m.read ? { ...m, read: true } : m)));
  };
  return { messages, unread, shared, canSend, send, markRead };
}
