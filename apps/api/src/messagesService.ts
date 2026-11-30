/**
 * The conversation between the family and the person: short text, both directions, kept per care group. One place for what both
 * sides do (send, list, mark as read), so the family's routes and the phone's routes cannot drift apart.
 */
import { and, desc, eq, isNull, lt, ne } from 'drizzle-orm';
import type { MessageDto } from '@kaabil/contract';
import { schema } from '@kaabil/db';
import { newId } from './security';
import type { Deps } from './types';

const { messages } = schema;

export type Side = 'family' | 'person';

/** How many messages a group keeps. The oldest go when a new one arrives. */
export const KEEP_MESSAGES = 200;
/** How many the lists return: the latest. */
export const LIST_MESSAGES = 60;

type Row = typeof messages.$inferSelect;

export const messageDto = (r: Row): MessageDto => ({
  id: r.id,
  from: r.fromSide === 'person' ? 'person' : 'family',
  by: r.byName,
  text: r.text,
  at: r.createdAt.getTime(),
  read: r.readAt !== null,
});

/** The latest messages, oldest first. */
export async function listMessages(d: Deps, groupId: string): Promise<MessageDto[]> {
  const rows = await d.db.select().from(messages).where(eq(messages.groupId, groupId)).orderBy(desc(messages.createdAt)).limit(LIST_MESSAGES);
  return rows.reverse().map(messageDto);
}

/** Save one, keep the group to its last KEEP_MESSAGES, and tell both screens. */
export async function addMessage(d: Deps, groupId: string, from: Side, by: string, text: string): Promise<MessageDto> {
  // Strictly increasing within a group, so two messages written in the same millisecond still keep their order.
  const [last] = await d.db.select({ at: messages.createdAt }).from(messages).where(eq(messages.groupId, groupId)).orderBy(desc(messages.createdAt)).limit(1);
  const at = new Date(Math.max(d.now(), last ? last.at.getTime() + 1 : 0));
  const [row] = await d.db.insert(messages).values({ id: newId(), groupId, fromSide: from, byName: by, text, createdAt: at }).returning();
  if (!row) throw new Error('message not saved');
  // Keep the group bounded: drop everything older than the KEEP_MESSAGES-th newest.
  const newest = await d.db.select({ at: messages.createdAt }).from(messages).where(eq(messages.groupId, groupId)).orderBy(desc(messages.createdAt)).limit(1).offset(KEEP_MESSAGES - 1);
  const cutoff = newest[0]?.at;
  if (cutoff) await d.db.delete(messages).where(and(eq(messages.groupId, groupId), lt(messages.createdAt, cutoff)));
  const dto = messageDto(row);
  // Both audiences: the other side reads it, and the sender's own other screens (a second family member, the phone) stay in step.
  d.bus.publish(groupId, 'family', { type: 'message', message: dto });
  d.bus.publish(groupId, 'device', { type: 'message', message: dto });
  return dto;
}

/** The reader has seen the messages the OTHER side wrote: mark them read, and tell both screens so the sender sees "seen". */
export async function markRead(d: Deps, groupId: string, reader: Side): Promise<number> {
  const other = reader === 'family' ? 'person' : 'family';
  const changed = await d.db
    .update(messages)
    .set({ readAt: new Date(d.now()) })
    .where(and(eq(messages.groupId, groupId), eq(messages.fromSide, other), isNull(messages.readAt), ne(messages.fromSide, reader)))
    .returning({ id: messages.id });
  if (changed.length > 0) {
    const all = await listMessages(d, groupId);
    for (const m of all.filter((x) => changed.some((c) => c.id === x.id))) {
      d.bus.publish(groupId, 'family', { type: 'message', message: m });
      d.bus.publish(groupId, 'device', { type: 'message', message: m });
    }
  }
  return changed.length;
}
