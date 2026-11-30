/**
 * Saving a medicine, for both who may add one: a family member (routes/care.ts) and the person on their own paired phone
 * (routes/device.ts). One place, so both read the line with the same parser, refuse the same bad input, and keep the same limit.
 */
import { and, eq } from 'drizzle-orm';
import { parseMedicineLine } from '@kaabil/core';
import type { MedicineInput } from '@kaabil/contract';
import { schema } from '@kaabil/db';
import { HttpError } from './http';
import { MAX_MEDICINES_PER_GROUP } from './limits';
import { newId } from './security';
import type { Deps } from './types';

const { medicines } = schema;

export type MedicineRow = typeof medicines.$inferSelect;

/** Add a medicine, or update the one with the same name. `created` is false for an update. */
export async function upsertMedicine(d: Deps, groupId: string, v: MedicineInput): Promise<{ row: MedicineRow; created: boolean }> {
  let med: { name: string; strength: string; times: string[] };
  if ('line' in v) {
    const parsed = parseMedicineLine(v.line);
    if (!parsed.ok) throw new HttpError(400, 'invalid_medicine', parsed.error);
    med = parsed.value;
  } else {
    med = v;
  }
  const all = await d.db.select().from(medicines).where(eq(medicines.groupId, groupId));
  const existing = all.find((m) => m.name.toLowerCase() === med.name.toLowerCase());
  // Updating a medicine is always allowed; only a new one counts against the cap.
  if (!existing && all.length >= MAX_MEDICINES_PER_GROUP) {
    throw new HttpError(409, 'too_many_medicines', `A person can have up to ${MAX_MEDICINES_PER_GROUP} medicines. Remove one first.`);
  }
  let row;
  if (existing) {
    [row] = await d.db.update(medicines).set({ strength: med.strength, times: med.times }).where(and(eq(medicines.id, existing.id), eq(medicines.groupId, groupId))).returning();
  } else {
    [row] = await d.db.insert(medicines).values({ id: newId(), groupId, name: med.name, strength: med.strength, times: med.times, createdAt: new Date(d.now()) }).returning();
  }
  if (!row) throw new HttpError(500, 'medicine_failed', 'Could not save the medicine');
  return { row, created: !existing };
}
