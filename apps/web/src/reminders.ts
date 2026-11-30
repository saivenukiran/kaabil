/**
 * The everyday reminders (a walk, water, a meal, an appointment, a bill) and the person's answers, kept in one of two places:
 *  - on the server, when this browser is a signed-in family member with a care group (family side) or the person's paired phone (person side);
 *  - on this browser alone, otherwise: the demo, where one browser plays both sides and no account is needed.
 * A reminder is not a dose: it has no confirm step and raises no alert. "Not today" is a choice, never a problem.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { dayKey, REMINDER_KINDS, todaySlots, type ReminderSlot } from '@kaabil/core';
import type { ReminderDto, ReminderInput, ReminderMarkDto } from '@kaabil/contract';
import * as cloud from './cloud';
import { useAppState } from './store';

export type Side = 'family' | 'person';
export const MAX_REMINDERS = 30;

const KEY = 'kaabil.web.reminders.v1';
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const listeners = new Set<() => void>();

interface Local {
  reminders: ReminderDto[];
  marks: ReminderMarkDto[];
}
const empty = (): Local => ({ reminders: [], marks: [] });

const okReminder = (r: unknown): r is ReminderDto => {
  const x = r as Partial<ReminderDto> | null;
  return !!x && typeof x.id === 'string' && typeof x.title === 'string' && (REMINDER_KINDS as readonly string[]).includes(x.kind as string) && Array.isArray(x.times) && x.times.every((t) => typeof t === 'string' && HHMM.test(t)) && (x.date === null || (typeof x.date === 'string' && DAY.test(x.date))) && typeof x.note === 'string';
};
const okMark = (m: unknown): m is ReminderMarkDto => {
  const x = m as Partial<ReminderMarkDto> | null;
  return !!x && typeof x.reminderId === 'string' && typeof x.day === 'string' && DAY.test(x.day) && typeof x.time === 'string' && HHMM.test(x.time) && (x.status === 'done' || x.status === 'skipped') && typeof x.at === 'number';
};

function readLocal(): Local {
  try {
    const raw = window.localStorage.getItem(KEY);
    const p = raw ? (JSON.parse(raw) as Partial<Local> | null) : null;
    if (!p) return empty();
    return { reminders: (Array.isArray(p.reminders) ? p.reminders : []).filter(okReminder).slice(0, MAX_REMINDERS), marks: (Array.isArray(p.marks) ? p.marks : []).filter(okMark) };
  } catch {
    return empty();
  }
}
let local = readLocal();
function writeLocal(next: Local): void {
  local = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(local));
  } catch {
    // Private mode: the reminders live in memory until the page closes.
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

/** Clean a new reminder for saving. Returns an error in plain words, or the input as it will be kept. */
export function checkReminder(input: { title: string; kind: string; times: string[]; date?: string | null; note?: string }): { ok: true; value: ReminderInput } | { ok: false; error: string } {
  const title = input.title.trim();
  if (title === '') return { ok: false, error: 'Write what the reminder is for.' };
  if (title.length > 60) return { ok: false, error: 'That title is too long. Keep it under 60 characters.' };
  if (!(REMINDER_KINDS as readonly string[]).includes(input.kind)) return { ok: false, error: 'Pick what kind of reminder this is.' };
  const times = [...new Set(input.times.filter((t) => t !== ''))];
  if (times.length === 0) return { ok: false, error: 'Add at least one time.' };
  if (times.length > 6) return { ok: false, error: 'At most six times a day.' };
  if (times.some((t) => !HHMM.test(t))) return { ok: false, error: 'A time is not valid. Use hours and minutes, like 17:00.' };
  const date = input.date ? input.date : null;
  if (date !== null && !DAY.test(date)) return { ok: false, error: 'The date is not valid.' };
  const note = (input.note ?? '').trim();
  if (note.length > 120) return { ok: false, error: 'That note is too long. Keep it under 120 characters.' };
  if ([title, note].some((s) => s.includes('\u0000'))) return { ok: false, error: 'That text has a character that cannot be saved.' };
  return { ok: true, value: { kind: input.kind as ReminderInput['kind'], title, times: times.sort(), date, note } };
}

export interface Board {
  reminders: ReminderDto[];
  /** Every slot of today with its status, earliest first. */
  slots: ReminderSlot[];
  /** The time this side is working to: the real clock when shared with a server, the demo clock otherwise. */
  nowMs: number;
  /** Kept on the server and shared with the other side, or on this browser alone. */
  shared: boolean;
  /** A signed-in viewer reads but does not change. */
  canEdit: boolean;
  add: (input: Parameters<typeof checkReminder>[0]) => Promise<string | undefined>;
  remove: (id: string) => Promise<void>;
  mark: (slot: ReminderSlot, status: 'done' | 'skipped') => Promise<void>;
}

export function useReminders(side: Side): Board {
  const link = cloud.useCloud();
  const state = useAppState();
  const mine = useSyncExternalStore(subscribe, () => local);
  const shared = side === 'family' ? !!link.group : link.paired !== null;
  // A server-side screen runs on the real clock, so give it a tick: a reminder becomes due while the page is open.
  const [, tick] = useState(0);
  useEffect(() => {
    if (!shared) return;
    const t = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, [shared]);
  const nowMs = shared ? Date.now() : state.clockMs;
  const reminders = shared ? link.reminders : mine.reminders;
  const marks = shared ? link.reminderMarks : mine.marks;
  const canEdit = side === 'family' ? link.group?.role !== 'viewer' : true;

  const add: Board['add'] = async (input) => {
    const c = checkReminder(input);
    if (!c.ok) return c.error;
    if (!canEdit) return 'You can read the reminders, but a viewer cannot add one.';
    if (reminders.length >= MAX_REMINDERS) return `Up to ${MAX_REMINDERS} reminders. Remove one first.`;
    if (shared) {
      await cloud.addReminder(c.value);
      return cloud.getCloud().error || undefined;
    }
    const id = `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    writeLocal({ ...local, reminders: [...local.reminders, { id, title: c.value.title, kind: c.value.kind, times: c.value.times, date: c.value.date ?? null, note: c.value.note ?? '' }] });
    return undefined;
  };
  const remove: Board['remove'] = async (id) => {
    if (!canEdit) return;
    if (shared) await cloud.removeReminder(id);
    else writeLocal({ reminders: local.reminders.filter((r) => r.id !== id), marks: local.marks.filter((m) => m.reminderId !== id) });
  };
  const mark: Board['mark'] = async (slot, status) => {
    const day = dayKey(nowMs);
    if (shared) {
      await cloud.markReminder(slot.reminderId, { day, time: slot.time, status });
      return;
    }
    // The first answer for a reminder, day and time stays, as on the server.
    if (local.marks.some((m) => m.reminderId === slot.reminderId && m.day === day && m.time === slot.time)) return;
    writeLocal({ ...local, marks: [...local.marks, { reminderId: slot.reminderId, day, time: slot.time, status, at: nowMs }] });
  };

  return { reminders, slots: todaySlots(reminders, marks, nowMs), nowMs, shared, canEdit, add, remove, mark };
}

/** Everything the demo kept on this browser, for "delete my data". */
export function clearLocalReminders(): void {
  writeLocal(empty());
}
