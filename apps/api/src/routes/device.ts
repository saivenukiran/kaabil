/**
 * Routes for the person's phone. Pairing needs no credential but a one-time code that the family
 * member types; after that the phone sends its device token. A device can only act for its own
 * group, and a revoked device is refused at once.
 */
import { and, count, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { AlertInputSchema, CallSignalSchema, DoseInputSchema, MedicineInputSchema, MessageInputSchema, PairRequestSchema, ReminderMarkInputSchema } from '@kaabil/contract';
import { schema } from '@kaabil/db';
import { createAlert } from '../alertsService';
import { HttpError, parseBody, unauthorized } from '../http';
import { upsertMedicine } from '../medicinesService';
import { addMessage, listMessages, markRead } from '../messagesService';
import { listReminders, markReminder } from '../remindersService';
import { deviceDto, doseDto, listMedicines, loadGroupRow, medicineDto, planFor } from '../repo';
import { getIceServers } from '../iceServers';
import { MAX_CLOCK_AHEAD_MS, MAX_PHONES_PER_GROUP, MAX_STREAMS_PER_GROUP } from '../limits';
import { pollAnswer } from './poll';
import { relaySignal } from './calls';
import { publishPlan } from './care';
import { bearer, newDeviceToken, newId, RateLimiter, sha256 } from '../security';
import { deviceClips, getClipAudio } from '../voiceClips';
import type { Deps } from '../types';

const { devices, pairingCodes, doseEvents } = schema;

type Vars = { device: { id: string; groupId: string } };
const PING_EVERY_MS = 15_000;
const SEEN_EVERY_MS = 60_000;

function notFarAhead(d: Deps, atMs: number): void {
  if (atMs > d.now() + MAX_CLOCK_AHEAD_MS) throw new HttpError(400, 'invalid_time', 'That time is in the future. Check the date and time on the phone.');
}

export function deviceRoutes(d: Deps) {
  const app = new Hono<{ Variables: Vars }>();
  // 10 pairing attempts a minute per address: an 8-digit code that lives 10 minutes cannot be guessed at that rate.
  const pairLimit = new RateLimiter(10, 60_000, d.now);
  // A phone logs a few doses and alerts a day. A generous per-phone limit stops a leaked token or a stuck loop from flooding the
  // family with alerts (an emergency alert is not unique per slot) or filling the database. The phone retries after a 429.
  const doseLimit = new RateLimiter(30, 60_000, d.now);
  const alertLimit = new RateLimiter(10, 60_000, d.now);
  // A person adds a medicine now and then. 10 a minute is plenty and keeps a stuck loop from filling the list and the family's alerts.
  const medicineLimit = new RateLimiter(10, 60_000, d.now);
  // The person writes to the family now and then: 10 a minute is plenty and keeps a stuck loop from filling the conversation.
  const messageLimit = new RateLimiter(10, 60_000, d.now);
  const markLimit = new RateLimiter(30, 60_000, d.now);

  app.post('/pair', async (c) => {
    const ip = (c.req.header('x-forwarded-for') ?? 'local').split(',')[0]?.trim() ?? 'local';
    if (!pairLimit.take(ip)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute and try again.');
    const v = await parseBody(c, PairRequestSchema);
    const token = newDeviceToken();
    const now = new Date(d.now());

    const result = await d.db.transaction(async (tx) => {
      const [code] = await tx
        .update(pairingCodes)
        .set({ usedAt: now })
        .where(and(eq(pairingCodes.codeHash, sha256(v.code)), isNull(pairingCodes.usedAt)))
        .returning();
      if (!code || code.expiresAt.getTime() < now.getTime()) return undefined;
      // Throwing here undoes the update above, so a full group does not use up the code: it works again once a phone is removed.
      const [phones] = await tx.select({ n: count() }).from(devices).where(and(eq(devices.groupId, code.groupId), isNull(devices.revokedAt)));
      if ((phones?.n ?? 0) >= MAX_PHONES_PER_GROUP) throw new HttpError(409, 'too_many_phones', `Up to ${MAX_PHONES_PER_GROUP} phones can be paired. Remove one in the family app first.`);
      const id = newId();
      await tx.insert(devices).values({ id, groupId: code.groupId, name: v.deviceName, tokenHash: sha256(token) });
      return { id, groupId: code.groupId };
    });
    // The same message for a wrong, used or expired code, so a guess learns nothing.
    if (!result) throw new HttpError(400, 'invalid_code', 'That code is not right or has run out. Ask your family for a new one.');

    const [row] = await d.db.select().from(devices).where(eq(devices.id, result.id)).limit(1);
    if (row) d.bus.publish(result.groupId, 'family', { type: 'device', device: deviceDto(row) });
    d.log.info({ groupId: result.groupId, deviceId: result.id }, 'phone paired');
    return c.json({ deviceToken: token, groupId: result.groupId }, 201);
  });

  app.use('*', async (c, next) => {
    const token = bearer(c.req.header('authorization'));
    if (!token) throw unauthorized('This phone is not paired');
    const [dev] = await d.db.select().from(devices).where(and(eq(devices.tokenHash, sha256(token)), isNull(devices.revokedAt))).limit(1);
    if (!dev) throw unauthorized('This phone is not paired');
    c.set('device', { id: dev.id, groupId: dev.groupId });
    if (!dev.lastSeenAt || d.now() - dev.lastSeenAt.getTime() > SEEN_EVERY_MS) {
      await d.db.update(devices).set({ lastSeenAt: new Date(d.now()) }).where(eq(devices.id, dev.id));
    }
    await next();
  });

  app.get('/plan', async (c) => c.json(await planFor(d.db, c.get('device').groupId)));

  app.post('/doses', async (c) => {
    const dev = c.get('device');
    if (!doseLimit.take(dev.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    const v = await parseBody(c, DoseInputSchema);
    notFarAhead(d, v.atMs);
    const meds = await listMedicines(d.db, dev.groupId);
    if (!meds.some((m) => m.id === v.medicineId)) throw new HttpError(400, 'unknown_medicine', 'That medicine is not on this phone\'s plan');
    if (!v.slotId.startsWith(`${v.medicineId}|`)) throw new HttpError(400, 'invalid_slot', 'The slot does not belong to that medicine');

    const [inserted] = await d.db
      .insert(doseEvents)
      .values({ id: newId(), groupId: dev.groupId, medicineId: v.medicineId, slotId: v.slotId, atMs: v.atMs, via: v.via, deviceId: dev.id })
      .onConflictDoNothing({ target: [doseEvents.groupId, doseEvents.slotId] })
      .returning();
    if (inserted) {
      const dto = doseDto(inserted);
      d.bus.publish(dev.groupId, 'family', { type: 'dose', dose: dto });
      return c.json(dto, 201);
    }
    // A retry: the first record stands.
    const [existing] = await d.db.select().from(doseEvents).where(and(eq(doseEvents.groupId, dev.groupId), eq(doseEvents.slotId, v.slotId))).limit(1);
    if (!existing) throw new HttpError(500, 'dose_failed', 'Could not save the dose');
    return c.json(doseDto(existing), 200);
  });

  app.post('/alerts', async (c) => {
    const dev = c.get('device');
    if (!alertLimit.take(dev.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    const v = await parseBody(c, AlertInputSchema);
    notFarAhead(d, v.atMs);
    const r = await createAlert(d, dev.groupId, v, dev.id);
    return c.json(r, r.created ? 201 : 200);
  });

  // The person adds a medicine on their own phone, by voice, typing or buttons. It is saved exactly as when the family adds it,
  // and the family is told: every add or change is a new `medicine_added` alert (the slot id carries the time, so none is lost as a duplicate).
  // The person cannot remove a medicine or change the alert switches; the family keeps those.
  app.post('/medicines', async (c) => {
    const dev = c.get('device');
    if (!medicineLimit.take(dev.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    const v = await parseBody(c, MedicineInputSchema);
    const { row, created } = await upsertMedicine(d, dev.groupId, v);
    publishPlan(d, dev.groupId);
    const at = d.now();
    await createAlert(d, dev.groupId, { kind: 'medicine_added', slotId: `med:${row.id}:${at}`, medicineId: row.id, atMs: at }, dev.id);
    return c.json(medicineDto(row), created ? 201 : 200);
  });

  // The conversation with the family. Text only: it never changes a plan, an alert or a dose.
  app.get('/messages', async (c) => c.json({ messages: await listMessages(d, c.get('device').groupId) }));
  app.post('/messages', async (c) => {
    const dev = c.get('device');
    if (!messageLimit.take(dev.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    const v = await parseBody(c, MessageInputSchema);
    const group = await loadGroupRow(d.db, dev.groupId);
    return c.json(await addMessage(d, dev.groupId, 'person', group.personName, v.text), 201);
  });
  app.post('/messages/read', async (c) => {
    await markRead(d, c.get('device').groupId, 'person');
    return c.json({ ok: true });
  });

  // Everyday reminders: the phone reads the same list the family sees, and answers Done or Not today. An answer raises no alert.
  app.get('/reminders', async (c) => c.json(await listReminders(d, c.get('device').groupId)));
  app.post('/reminders/:rid/mark', async (c) => {
    const dev = c.get('device');
    if (!markLimit.take(dev.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    const v = await parseBody(c, ReminderMarkInputSchema);
    const r = await markReminder(d, dev.groupId, dev.id, c.req.param('rid'), v);
    return c.json(r.mark, r.created ? 201 : 200);
  });

  app.get('/events', async (c) => {
    const dev = c.get('device');
    const release = d.bus.reserveStream(dev.groupId, 'device', MAX_STREAMS_PER_GROUP);
    if (!release) throw new HttpError(429, 'too_many_streams', 'Too many screens are open on this phone. Close one and try again.');
    c.header('Cache-Control', 'no-store');
    c.header('X-Accel-Buffering', 'no');
    return streamSSE(c, async (stream) => {
      const off = d.bus.subscribe(dev.groupId, 'device', (e) => void stream.writeSSE({ data: JSON.stringify(e) }));
      stream.onAbort(() => {
        off();
        release();
      });
      try {
        while (!stream.aborted) {
          await stream.writeSSE({ data: JSON.stringify({ type: 'ping', at: d.now() }) });
          await stream.sleep(PING_EVERY_MS);
          const [still] = await d.db.select({ id: devices.id }).from(devices).where(and(eq(devices.id, dev.id), isNull(devices.revokedAt))).limit(1);
          if (!still) break; // a revoked phone stops listening
        }
      } finally {
        off();
        release();
      }
    });
  });

  // The same events as the stream, for a phone behind a proxy that holds streams back.
  app.get('/poll', async (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(await pollAnswer(d, c.get('device').groupId, 'device', c.req.query(), c.req.raw.signal));
  });

  // Calls: pass the setup messages to the family, and say which servers to use.
  app.post('/call', async (c) => {
    await relaySignal(d, c.get('device').groupId, 'person', await parseBody(c, CallSignalSchema));
    return c.json({ ok: true });
  });

  app.get('/ice', async (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(await getIceServers(d));
  });

  // The family's recordings: the phone lists them (with the sentence each one says) and fetches the audio.
  app.get('/voice', async (c) => c.json({ clips: await deviceClips(d, c.get('device').groupId) }));

  app.get('/voice/:hash/audio', async (c) => {
    const groupId = c.get('device').groupId;
    const hash = c.req.param('hash');
    // Only a recording of a sentence Kaabil still says can be fetched.
    if (!(await deviceClips(d, groupId)).some((k) => k.textHash === hash)) throw new HttpError(404, 'not_found', 'No such recording');
    const clip = await getClipAudio(d, groupId, hash);
    return new Response(clip.bytes as unknown as ConstructorParameters<typeof Response>[0], { status: 200, headers: { 'Content-Type': clip.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });
  });

  return app;
}
