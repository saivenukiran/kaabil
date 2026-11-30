/**
 * Everyday reminders: the small things a family sets up beyond medicines, and the person's answer to each (Done, or Not today).
 * One place for what both sides do, so the family's routes and the phone's routes cannot drift apart. A reminder is not a dose:
 * it has no confirm step, and an answer raises no alert.
 */
import { and, asc, eq, gte } from 'drizzle-orm';
import type { ReminderDto, ReminderInput, ReminderMarkDto, ReminderMarkInput } from '@kaabil/contract';
import { schema } from '@kaabil/db';
import { HttpError, notFound } from './http';
import { MAX_REMINDERS_PER_GROUP } from './limits';
import { newId } from './security';
import type { Deps } from './types';

const { reminders, reminderMarks } = schema;

/** The answers the lists carry: the last three days. The screens show today's. */
const MARK_WINDOW_MS = 3 * 24 * 60 * 60_000;
/** A phone's local day may differ from the server's date by a day (time zones). More than that is a wrong clock or a mistake. */
const DAY_SLACK_MS = 48 * 60 * 60_000;

type ReminderRow = typeof reminders.$inferSelect;
type MarkRow = typeof reminderMarks.$inferSelect;

export const reminderDto = (r: ReminderRow): ReminderDto => ({
  id: r.id,
  title: r.title,
  kind: r.kind as ReminderDto['kind'],
  times: [...r.times].sort(),
  date: r.date,
  note: r.note,
});

const markDto = (m: MarkRow): ReminderMarkDto => ({ reminderId: m.reminderId, day: m.day, time: m.time, status: m.status === 'skipped' ? 'skipped' : 'done', at: m.atMs });

/** Tell every screen of the group to reload its list. */
function announce(d: Deps, groupId: string): void {
  const event = { type: 'reminder' as const, at: d.now() };
  d.bus.publish(groupId, 'family', event);
  d.bus.publish(groupId, 'device', event);
}

export async function listReminders(d: Deps, groupId: string): Promise<{ reminders: ReminderDto[]; marks: ReminderMarkDto[] }> {
  const rows = await d.db.select().from(reminders).where(eq(reminders.groupId, groupId)).orderBy(asc(reminders.createdAt));
  const marks = await d.db.select().from(reminderMarks).where(and(eq(reminderMarks.groupId, groupId), gte(reminderMarks.atMs, d.now() - MARK_WINDOW_MS)));
  return { reminders: rows.map(reminderDto), marks: marks.map(markDto) };
}

export async function addReminder(d: Deps, groupId: string, v: ReminderInput): Promise<ReminderDto> {
  const have = await d.db.select({ id: reminders.id }).from(reminders).where(eq(reminders.groupId, groupId));
  if (have.length >= MAX_REMINDERS_PER_GROUP) throw new HttpError(409, 'too_many_reminders', `A group keeps up to ${MAX_REMINDERS_PER_GROUP} reminders. Remove one first.`);
  const times = [...new Set(v.times)].sort();
  const [row] = await d.db
    .insert(reminders)
    .values({ id: newId(), groupId, title: v.title, kind: v.kind, times, date: v.date ?? null, note: v.note ?? '' })
    .returning();
  if (!row) throw new Error('reminder not saved');
  announce(d, groupId);
  return reminderDto(row);
}

export async function removeReminder(d: Deps, groupId: string, id: string): Promise<void> {
  const gone = await d.db.delete(reminders).where(and(eq(reminders.id, id), eq(reminders.groupId, groupId))).returning({ id: reminders.id });
  if (!gone.length) throw notFound('No such reminder');
  announce(d, groupId);
}

/**
 * Save the person's answer. The first answer for a reminder, day and time is kept: answering again returns it unchanged, so a retry
 * after a dropped connection is harmless and a later tap cannot rewrite what the family already saw.
 */
export async function markReminder(d: Deps, groupId: string, deviceId: string, id: string, v: ReminderMarkInput): Promise<{ mark: ReminderMarkDto; created: boolean }> {
  const [r] = await d.db.select().from(reminders).where(and(eq(reminders.id, id), eq(reminders.groupId, groupId)));
  if (!r) throw notFound('No such reminder');
  if (!r.times.includes(v.time)) throw new HttpError(400, 'invalid_mark', 'That is not one of this reminder’s times.');
  if (r.date !== null && r.date !== v.day) throw new HttpError(400, 'invalid_mark', 'That is not the day of this reminder.');
  if (Math.abs(Date.parse(`${v.day}T12:00:00Z`) - d.now()) > DAY_SLACK_MS) throw new HttpError(400, 'invalid_mark', 'That day is not today. Check the date on the phone.');
  const inserted = await d.db
    .insert(reminderMarks)
    .values({ id: newId(), groupId, reminderId: id, day: v.day, time: v.time, status: v.status, atMs: d.now(), deviceId })
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) {
    announce(d, groupId);
    return { mark: markDto(inserted[0]), created: true };
  }
  const [kept] = await d.db.select().from(reminderMarks).where(and(eq(reminderMarks.reminderId, id), eq(reminderMarks.day, v.day), eq(reminderMarks.time, v.time)));
  if (!kept) throw new Error('reminder answer lost');
  return { mark: markDto(kept), created: false };
}
