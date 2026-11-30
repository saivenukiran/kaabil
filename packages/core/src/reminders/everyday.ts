/**
 * Everyday reminders: the small things a family sets up beyond medicines (a walk, water, a meal, a doctor's visit, a bill).
 * Pure logic: it takes the time and the marks in, and says what today looks like. It knows nothing about the screen or the server.
 *
 * A reminder is not a dose. It has no confirm step and no alert: the person presses Done or Not today, and the family sees which.
 * "Not today" is a choice, never a problem, so it raises nothing.
 */
import { atTimeOfDay, dayKey, MINUTE } from '../time';

export const REMINDER_KINDS = ['walk', 'water', 'meal', 'appointment', 'bill', 'other'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** Plain labels for the family's screens. The person's own words come from the title the family typed. */
export const KIND_LABEL: Record<ReminderKind, string> = {
  walk: 'Walk',
  water: 'Water',
  meal: 'Meal',
  appointment: 'Appointment',
  bill: 'Bill',
  other: 'Other',
};

export interface EverydayReminder {
  id: string;
  title: string;
  kind: ReminderKind;
  /** "HH:MM", at most six. */
  times: string[];
  /** "YYYY-MM-DD" for a one-off (a doctor's visit); null for every day. */
  date: string | null;
  /** A short line the person sees under the title. May be empty. */
  note: string;
}

export type MarkStatus = 'done' | 'skipped';

export interface ReminderMark {
  reminderId: string;
  /** The local day, "YYYY-MM-DD". */
  day: string;
  time: string;
  status: MarkStatus;
  at: number;
}

/** done, skipped: the person answered. due: its time came and it is still open. later: not yet. missed: its window passed unanswered. */
export type SlotStatus = 'done' | 'skipped' | 'due' | 'later' | 'missed';

export interface ReminderSlot {
  reminderId: string;
  title: string;
  kind: ReminderKind;
  note: string;
  time: string;
  /** Epoch ms of this slot today. */
  at: number;
  status: SlotStatus;
}

/** A reminder stays "due" for this long after its time; after that it shows as not done. */
export const DUE_WINDOW_MS = 60 * MINUTE;

/** Does this reminder fall on the day `ms` is in? Every-day reminders always do; a one-off only on its date. */
export const appliesOn = (r: EverydayReminder, ms: number): boolean => r.date === null || r.date === dayKey(ms);

/** Every slot of today, earliest first, each with its status. */
export function todaySlots(reminders: readonly EverydayReminder[], marks: readonly ReminderMark[], nowMs: number): ReminderSlot[] {
  const day = dayKey(nowMs);
  const slots: ReminderSlot[] = [];
  for (const r of reminders) {
    if (!appliesOn(r, nowMs)) continue;
    for (const time of r.times) {
      const at = atTimeOfDay(nowMs, time);
      const mark = marks.find((m) => m.reminderId === r.id && m.day === day && m.time === time);
      const status: SlotStatus = mark ? mark.status : nowMs < at ? 'later' : nowMs < at + DUE_WINDOW_MS ? 'due' : 'missed';
      slots.push({ reminderId: r.id, title: r.title, kind: r.kind, note: r.note, time, at, status });
    }
  }
  return slots.sort((a, b) => a.at - b.at || a.title.localeCompare(b.title));
}

/** The slot to put in front of the person right now: the earliest one that is due and open. */
export const dueNow = (slots: readonly ReminderSlot[]): ReminderSlot | undefined => slots.find((s) => s.status === 'due');

/** The next slot still to come today, for "next: …" lines. */
export const nextSlot = (slots: readonly ReminderSlot[]): ReminderSlot | undefined => slots.find((s) => s.status === 'later');

/** The family's one-line summary of a reminder's times: "17:00 · every day" or "10:30 · Tue 2 Dec". */
export function describeWhen(r: EverydayReminder): string {
  const times = r.times.join(', ');
  if (r.date === null) return `${times} · every day`;
  const [y, m, d] = r.date.split('-').map(Number);
  const when = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return `${times} · ${when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

/** What the family sees for one reminder today: its slots in words, e.g. "Done today", "Next 15:00", "Not today". */
export function todayWord(slots: readonly ReminderSlot[]): string {
  if (slots.length === 0) return 'Not today';
  if (slots.every((s) => s.status === 'done')) return 'Done today';
  if (slots.every((s) => s.status === 'skipped')) return 'Skipped today';
  const due = slots.find((s) => s.status === 'due');
  if (due) return `Due ${due.time}`;
  const next = slots.find((s) => s.status === 'later');
  if (next) return `Next ${next.time}`;
  return slots.some((s) => s.status === 'missed') ? 'Not done' : 'Done today';
}
