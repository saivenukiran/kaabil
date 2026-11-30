/** Routes for the family, behind a Better Auth session. Every route checks that the caller belongs to the group in the path. */
import { and, count, desc, eq, gt, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { CallSignalSchema, CreateGroupSchema, MedicineInputSchema, MessageInputSchema, ReminderInputSchema, UpdateGroupSchema, type Me, type SessionInfo } from '@kaabil/contract';
import { schema } from '@kaabil/db';
import { allowedOrigins } from '../config';
import { upsertMedicine } from '../medicinesService';
import { addMessage, listMessages, markRead } from '../messagesService';
import { addReminder, listReminders, removeReminder } from '../remindersService';
import { HttpError, notFound, parseBody, unauthorized } from '../http';
import { getIceServers } from '../iceServers';
import { MAX_GROUPS_PER_USER, MAX_STREAMS_PER_GROUP } from '../limits';
import { relaySignal } from './calls';
import { alertDto, doseDto, groupDto, listAlerts, listDoses, medicineDto, requireEditor, requireMember, toRole } from '../repo';
import { pollAnswer } from './poll';
import { newId, newPairingCode, originAllowed, RateLimiter, sha256 } from '../security';
import { deleteAllClips, deleteClip, getClipAudio, saveClip, voiceOverview } from '../voiceClips';
import type { Deps } from '../types';

const { careGroups, medicines, devices, pairingCodes, alerts, member, session } = schema;

type Vars = { user: { id: string; name: string; email: string }; sessionId: string };

export const PAIRING_CODE_TTL_MS = 10 * 60_000;
const PING_EVERY_MS = 15_000;

export function careRoutes(d: Deps) {
  const app = new Hono<{ Variables: Vars }>();

  // Cookie-authenticated requests that change data must come from our own origin.
  app.use('*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && !originAllowed(c.req.header('origin'), c.req.header('sec-fetch-site'), allowedOrigins(d.config))) {
      throw new HttpError(403, 'bad_origin', 'This request did not come from the app');
    }
    await next();
  });

  app.use('*', async (c, next) => {
    const s = await d.auth.api.getSession({ headers: c.req.raw.headers });
    if (!s) throw unauthorized();
    c.set('user', { id: s.user.id, name: s.user.name, email: s.user.email });
    c.set('sessionId', s.session.id);
    await next();
  });

  app.get('/me', async (c) => {
    const u = c.get('user');
    const rows = await d.db
      .select({ id: careGroups.id, personName: careGroups.personName, role: member.role })
      .from(member)
      .innerJoin(careGroups, eq(careGroups.id, member.organizationId))
      .where(eq(member.userId, u.id));
    const out: Me = { user: u, groups: rows.map((r) => ({ id: r.id, personName: r.personName, role: toRole(r.role) })) };
    return c.json(out);
  });

  // ---- the family member's own sessions (docs/fsd/09 FR-AUTH-02). Better Auth keeps them; the token stays here.
  app.get('/sessions', async (c) => {
    const rows = await d.db.select().from(session).where(and(eq(session.userId, c.get('user').id), gt(session.expiresAt, new Date(d.now())))).orderBy(desc(session.updatedAt));
    const sessions: SessionInfo[] = rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.getTime(),
      lastUsedAt: r.updatedAt.getTime(),
      expiresAt: r.expiresAt.getTime(),
      device: (r.userAgent ?? '').slice(0, 200),
      current: r.id === c.get('sessionId'),
    }));
    return c.json({ sessions });
  });

  app.delete('/sessions/:sid', async (c) => {
    const [row] = await d.db.select({ token: session.token }).from(session).where(and(eq(session.id, c.req.param('sid')), eq(session.userId, c.get('user').id))).limit(1);
    if (!row) throw notFound('No such session');
    await d.auth.api.revokeSession({ body: { token: row.token }, headers: c.req.raw.headers });
    return c.json({ ok: true as const });
  });

  app.delete('/sessions', async (c) => {
    await d.auth.api.revokeOtherSessions({ headers: c.req.raw.headers });
    return c.json({ ok: true as const });
  });

  app.post('/groups', async (c) => {
    const u = c.get('user');
    const input = await parseBody(c, CreateGroupSchema);
    const [mine] = await d.db.select({ n: count() }).from(member).where(eq(member.userId, u.id));
    if ((mine?.n ?? 0) >= MAX_GROUPS_PER_USER) throw new HttpError(409, 'too_many_groups', `You can look after up to ${MAX_GROUPS_PER_USER} people`);
    const org = await d.auth.api.createOrganization({ body: { name: `${input.personName} family`, slug: `g-${newId().slice(0, 12)}` }, headers: c.req.raw.headers });
    if (!org?.id) throw new HttpError(500, 'group_failed', 'Could not create the group');
    try {
      await d.db.insert(careGroups).values({
        id: org.id,
        personName: input.personName,
        address: input.address,
        lang: input.lang,
        consentMissedDose: input.consent.missedDose,
        consentEmergency: input.consent.emergency,
      });
    } catch (e) {
      await d.db.delete(schema.organization).where(eq(schema.organization.id, org.id));
      throw e;
    }
    d.log.info({ groupId: org.id, userId: u.id }, 'care group created');
    return c.json(await groupDto(d.db, org.id, 'owner'), 201);
  });

  app.get('/groups/:id', async (c) => {
    const role = await requireMember(d.db, c.get('user').id, c.req.param('id'));
    return c.json(await groupDto(d.db, c.req.param('id'), role));
  });

  app.patch('/groups/:id', async (c) => {
    const id = c.req.param('id');
    const role = await requireEditor(d.db, c.get('user').id, id);
    const v = await parseBody(c, UpdateGroupSchema);
    // docs/fsd/09: consent is the owner's. A family member edits medicines and the person's details, not the alert switches.
    if (v.consent && role !== 'owner') throw new HttpError(403, 'owner_only', 'Only the owner can change the alert switches.');
    const set: Partial<typeof careGroups.$inferInsert> = {};
    if (v.personName !== undefined) set.personName = v.personName;
    if (v.address !== undefined) set.address = v.address;
    if (v.lang !== undefined) set.lang = v.lang;
    if (v.consent) {
      set.consentMissedDose = v.consent.missedDose;
      set.consentEmergency = v.consent.emergency;
    }
    if (Object.keys(set).length) await d.db.update(careGroups).set(set).where(eq(careGroups.id, id));
    publishPlan(d, id);
    return c.json(await groupDto(d.db, id, role));
  });

  app.post('/groups/:id/medicines', async (c) => {
    const id = c.req.param('id');
    await requireEditor(d.db, c.get('user').id, id);
    const v = await parseBody(c, MedicineInputSchema);
    const { row, created } = await upsertMedicine(d, id, v);
    publishPlan(d, id);
    return c.json(medicineDto(row), created ? 201 : 200);
  });

  app.delete('/groups/:id/medicines/:mid', async (c) => {
    const id = c.req.param('id');
    await requireEditor(d.db, c.get('user').id, id);
    const gone = await d.db.delete(medicines).where(and(eq(medicines.id, c.req.param('mid')), eq(medicines.groupId, id))).returning({ id: medicines.id });
    if (!gone.length) throw notFound('No such medicine');
    publishPlan(d, id);
    return c.json({ ok: true as const });
  });

  app.post('/groups/:id/pairing-codes', async (c) => {
    const id = c.req.param('id');
    const u = c.get('user');
    await requireEditor(d.db, u.id, id);
    // One live code at a time: a new code replaces any unused one.
    await d.db.delete(pairingCodes).where(and(eq(pairingCodes.groupId, id), isNull(pairingCodes.usedAt)));
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newPairingCode();
      const expiresAt = new Date(d.now() + PAIRING_CODE_TTL_MS);
      try {
        await d.db.insert(pairingCodes).values({ id: newId(), groupId: id, codeHash: sha256(code), expiresAt, createdBy: u.id });
        return c.json({ code, expiresAt: expiresAt.getTime() }, 201);
      } catch {
        /* the hash was already in use: draw another code */
      }
    }
    throw new HttpError(500, 'code_failed', 'Could not make a pairing code, try again');
  });

  app.delete('/groups/:id/devices/:did', async (c) => {
    const id = c.req.param('id');
    await requireEditor(d.db, c.get('user').id, id);
    const did = c.req.param('did');
    const gone = await d.db.update(devices).set({ revokedAt: new Date(d.now()) }).where(and(eq(devices.id, did), eq(devices.groupId, id), isNull(devices.revokedAt))).returning({ id: devices.id });
    if (!gone.length) throw notFound('No such phone');
    d.bus.publish(id, 'family', { type: 'device', device: null, removedId: did });
    return c.json({ ok: true as const });
  });

  app.get('/groups/:id/doses', async (c) => {
    const id = c.req.param('id');
    await requireMember(d.db, c.get('user').id, id);
    const since = Number(c.req.query('since') ?? 0);
    return c.json({ doses: (await listDoses(d.db, id, Number.isFinite(since) ? since : 0)).map(doseDto) });
  });

  app.get('/groups/:id/alerts', async (c) => {
    const id = c.req.param('id');
    await requireMember(d.db, c.get('user').id, id);
    return c.json({ alerts: (await listAlerts(d.db, id)).map(alertDto) });
  });

  // The conversation with the person. A family member writes at most 20 a minute; a viewer reads but does not write.
  const messageLimit = new RateLimiter(20, 60_000, d.now);
  app.get('/groups/:id/messages', async (c) => {
    const id = c.req.param('id');
    await requireMember(d.db, c.get('user').id, id);
    return c.json({ messages: await listMessages(d, id) });
  });
  app.post('/groups/:id/messages', async (c) => {
    const id = c.req.param('id');
    const user = c.get('user');
    await requireEditor(d.db, user.id, id);
    if (!messageLimit.take(user.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    const v = await parseBody(c, MessageInputSchema);
    return c.json(await addMessage(d, id, 'family', user.name, v.text), 201);
  });
  app.post('/groups/:id/messages/read', async (c) => {
    const id = c.req.param('id');
    await requireMember(d.db, c.get('user').id, id);
    await markRead(d, id, 'family');
    return c.json({ ok: true });
  });

  // Everyday reminders. A viewer reads but does not change them.
  const reminderLimit = new RateLimiter(20, 60_000, d.now);
  app.get('/groups/:id/reminders', async (c) => {
    const id = c.req.param('id');
    await requireMember(d.db, c.get('user').id, id);
    return c.json(await listReminders(d, id));
  });
  app.post('/groups/:id/reminders', async (c) => {
    const id = c.req.param('id');
    const user = c.get('user');
    await requireEditor(d.db, user.id, id);
    if (!reminderLimit.take(user.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    const v = await parseBody(c, ReminderInputSchema);
    return c.json(await addReminder(d, id, v), 201);
  });
  app.delete('/groups/:id/reminders/:rid', async (c) => {
    const id = c.req.param('id');
    const user = c.get('user');
    await requireEditor(d.db, user.id, id);
    if (!reminderLimit.take(user.id)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    await removeReminder(d, id, c.req.param('rid'));
    return c.json({ ok: true as const });
  });

  app.post('/groups/:id/alerts/:aid/ack', async (c) => {
    const id = c.req.param('id');
    const u = c.get('user');
    await requireEditor(d.db, u.id, id);
    const [row] = await d.db
      .update(alerts)
      .set({ acknowledgedAt: new Date(d.now()), acknowledgedBy: u.id })
      .where(and(eq(alerts.id, c.req.param('aid')), eq(alerts.groupId, id)))
      .returning();
    if (!row) throw notFound('No such alert');
    return c.json(alertDto(row));
  });

  app.get('/groups/:id/events', async (c) => {
    const id = c.req.param('id');
    const u = c.get('user');
    await requireMember(d.db, u.id, id);
    const release = d.bus.reserveStream(id, 'family', MAX_STREAMS_PER_GROUP);
    if (!release) throw new HttpError(429, 'too_many_streams', 'Too many screens are open for this family. Close one and try again.');
    c.header('Cache-Control', 'no-store');
    c.header('X-Accel-Buffering', 'no');
    return streamSSE(c, async (stream) => {
      const off = d.bus.subscribe(id, 'family', (e) => void stream.writeSSE({ data: JSON.stringify(e) }));
      stream.onAbort(() => {
        off();
        release();
      });
      try {
        while (!stream.aborted) {
          await stream.writeSSE({ data: JSON.stringify({ type: 'ping', at: d.now() }) });
          await stream.sleep(PING_EVERY_MS);
          // A signed-out or removed user must not keep listening.
          const s = await d.auth.api.getSession({ headers: c.req.raw.headers });
          if (!s || !(await requireMember(d.db, s.user.id, id).catch(() => undefined))) break;
        }
      } finally {
        off();
        release();
      }
    });
  });

  // The same events as the stream, for a client behind a proxy that holds streams back.
  app.get('/groups/:id/poll', async (c) => {
    const id = c.req.param('id');
    await requireMember(d.db, c.get('user').id, id);
    c.header('Cache-Control', 'no-store');
    return c.json(await pollAnswer(d, id, 'family', c.req.query(), c.req.raw.signal));
  });

  // ---- Calls: this server only passes the setup messages and says which servers to use
  app.post('/groups/:id/call', async (c) => {
    const id = c.req.param('id');
    await requireEditor(d.db, c.get('user').id, id);
    await relaySignal(d, id, 'family', await parseBody(c, CallSignalSchema));
    return c.json({ ok: true });
  });

  app.get('/groups/:id/ice', async (c) => {
    await requireMember(d.db, c.get('user').id, c.req.param('id'));
    c.header('Cache-Control', 'no-store');
    return c.json(await getIceServers(d));
  });

  // ---- Custom voice: the family member's own recordings of Kaabil's fixed sentences
  app.get('/groups/:id/voice', async (c) => {
    const id = c.req.param('id');
    await requireMember(d.db, c.get('user').id, id);
    return c.json(await voiceOverview(d, id));
  });

  app.put('/groups/:id/voice/:hash', async (c) => {
    const id = c.req.param('id');
    const u = c.get('user');
    await requireEditor(d.db, u.id, id);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    await saveClip(d, id, u.id, c.req.param('hash'), c.req.header('content-type'), c.req.header('x-voice-consent'), bytes);
    return c.body(null, 204);
  });

  app.get('/groups/:id/voice/:hash/audio', async (c) => {
    const id = c.req.param('id');
    await requireMember(d.db, c.get('user').id, id);
    const clip = await getClipAudio(d, id, c.req.param('hash'));
    return new Response(clip.bytes as unknown as ConstructorParameters<typeof Response>[0], { status: 200, headers: { 'Content-Type': clip.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });
  });

  app.delete('/groups/:id/voice/:hash', async (c) => {
    const id = c.req.param('id');
    await requireEditor(d.db, c.get('user').id, id);
    await deleteClip(d, id, c.req.param('hash'));
    return c.json({ ok: true as const });
  });

  app.delete('/groups/:id/voice', async (c) => {
    const id = c.req.param('id');
    await requireEditor(d.db, c.get('user').id, id);
    await deleteAllClips(d, id);
    return c.json({ ok: true as const });
  });

  return app;
}

export function publishPlan(d: Deps, groupId: string): void {
  const e = { type: 'plan' as const, at: d.now() };
  d.bus.publish(groupId, 'device', e);
  d.bus.publish(groupId, 'family', e);
}
