/**
 * The Sarvam voice agent ("Kaabil" on Sarvam Samvaad) phones the person at a dose time and calls these routes as its tools.
 *
 * Two checks on every tool call:
 * - `Authorization: Bearer <SARVAM_AGENT_TOOL_TOKEN>`: the token lives in Sarvam's secret store, never in the agent's prompt.
 * - `x-kaabil-call: <callRef>`: a reference this server signed when it placed the call. It names the group, the medicine and the
 *   dose slot, and runs out after CALL_REF_TTL_MS. The agent cannot pick another person or another slot.
 *
 * The agent's own rules (ask, then save only on a clear yes) live in its prompt on Sarvam. This server only does what a tool asks
 * when the reference is good, and says honestly what happened, so the agent never claims a save that did not happen.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { AgentCallInputSchema, AgentCheckinSchema, AgentMessageSchema, AgentNotifySchema } from '@kaabil/contract';
import { schema } from '@kaabil/db';
import { allowedOrigins, type AgentConfig } from '../config';
import { createAlert } from '../alertsService';
import { HttpError, parseBody, unauthorized } from '../http';
import { addMessage, listMessages, markRead } from '../messagesService';
import { listReminders } from '../remindersService';
import { doseDto, listDoses, listMedicines, loadGroupRow, requireEditor } from '../repo';
import { localParts, slotKey, slotTimeMs } from '../sweep';
import { bearer, newId, originAllowed, RateLimiter } from '../security';
import type { Deps } from '../types';

const { doseEvents } = schema;

/** A call lasts at most a few minutes (the agent caps it at 3); a reference older than this is refused. */
export const CALL_REF_TTL_MS = 30 * 60_000;
export const SNOOZE_MS = 10 * 60_000;
/** A person is rung again at most this often for one slot, so "not yet" cannot turn into a stream of calls. */
export const MAX_SNOOZES = 3;
/** How the family sees what came from a phone call, in the conversation. */
export const AGENT_BY = 'Kaabil (phone call)';

export interface CallRef {
  /** Unique per placed call. */
  c: string;
  g: string;
  m: string;
  /** The slot, `medicineId|YYYY-MM-DD|HH:MM`. */
  s: string;
  /** Expires, epoch ms. */
  e: number;
  /** How many times this slot was already snoozed. */
  n: number;
}

const sign = (secret: string, data: string) => createHmac('sha256', `kaabil-agent-call:${secret}`).update(data).digest('base64url');

export function makeCallRef(secret: string, ref: CallRef): string {
  const data = Buffer.from(JSON.stringify(ref)).toString('base64url');
  return `${data}.${sign(secret, data)}`;
}

export function readCallRef(secret: string, raw: string | undefined, now: number): CallRef | undefined {
  const [data, sig] = (raw ?? '').split('.');
  if (!data || !sig) return undefined;
  const want = Buffer.from(sign(secret, data));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return undefined;
  try {
    const ref = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as CallRef;
    return ref.e > now ? ref : undefined;
  } catch {
    return undefined;
  }
}

function sameToken(a: string | undefined, b: string): boolean {
  if (!a) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Ask Sarvam to ring the person now. Returns Sarvam's attempt id. The phone number is passed on, never stored here. */
async function placeCall(d: Deps, a: AgentConfig, phoneNumber: string, vars: Record<string, string>): Promise<string> {
  if (!a.apiKey || !a.orgId || !a.workspaceId || !a.connectionId || !a.agentNumber) throw new HttpError(503, 'not_set_up', 'Phone calls by the voice agent are not set up on this server');
  const url = `https://apps.sarvam.ai/api/outbounds/v1/orgs/${encodeURIComponent(a.orgId)}/workspaces/${encodeURIComponent(a.workspaceId)}/outbounds`;
  const res = await (d.fetch ?? fetch)(url, {
    method: 'POST',
    headers: { 'X-API-Key': a.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      app_config: { app_id: a.appId, app_version: a.appVersion, connection_config: { connection_id: a.connectionId, agent_phone_number: a.agentNumber }, agent_variables: vars },
      user_config: { user_phone_number: phoneNumber },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    d.log.warn({ status: res.status }, 'voice agent call not placed');
    throw new HttpError(502, 'call_failed', 'The call could not be placed. Try again in a minute.');
  }
  return ((await res.json()) as { attempt_id?: string }).attempt_id ?? '';
}

export function agentRoutes(d: Deps) {
  const a = d.config.agent;
  const app = new Hono<{ Variables: { ref: CallRef } }>();
  // A few calls a day per person; this only stops a mistake from ringing someone over and over.
  const callLimit = new RateLimiter(3, 10 * 60_000, d.now);
  // The agent calls a handful of tools per call.
  const toolLimit = new RateLimiter(20, 60_000, d.now);
  // ponytail: a snoozed re-call is a timer in this process; a restart forgets it (the missed-dose alert still fires). Move to a job table if that matters.
  /** The number to ring again after a snooze, by call reference, until the reference runs out. Never written to the database. */
  const pending = new Map<string, { phoneNumber: string; until: number }>();

  async function ring(groupId: string, medicineId: string, hhmm: string, phoneNumber: string, snoozes: number) {
    if (!a) throw new HttpError(503, 'not_set_up', 'Phone calls by the voice agent are not set up on this server');
    const group = await loadGroupRow(d.db, groupId);
    const med = (await listMedicines(d.db, groupId)).find((m) => m.id === medicineId);
    if (!med || !med.times.includes(hhmm)) throw new HttpError(400, 'unknown_slot', 'That medicine is not due at that time');
    const now = d.now();
    const slot = slotKey(med.id, slotTimeMs(now, hhmm, d.config.timeZone), hhmm, d.config.timeZone);
    const callRef = makeCallRef(a.toolToken, { c: newId(), g: groupId, m: med.id, s: slot, e: now + CALL_REF_TTL_MS, n: snoozes });
    // The agent's variables: what it says, and the reference its tools send back. No family phone number: the agent's call transfer stays off.
    const vars = { addressWord: group.address || group.personName, medicineName: med.name, strength: med.strength, doseTime: hhmm, callRef };
    const attemptId = await placeCall(d, a, phoneNumber, vars);
    for (const [k, p] of pending) if (p.until <= now) pending.delete(k);
    pending.set(callRef, { phoneNumber, until: now + CALL_REF_TTL_MS });
    d.log.info({ groupId, attemptId }, 'voice agent call placed');
    return attemptId;
  }
  // ---- the family starts a call (session, editors only, same origin as the rest of the family's routes)
  app.post('/api/care/groups/:id/agent-call', async (c) => {
    if (!originAllowed(c.req.header('origin'), c.req.header('sec-fetch-site'), allowedOrigins(d.config))) throw new HttpError(403, 'bad_origin', 'This request did not come from the app');
    const s = await d.auth.api.getSession({ headers: c.req.raw.headers });
    if (!s) throw unauthorized();
    const groupId = c.req.param('id');
    await requireEditor(d.db, s.user.id, groupId);
    const v = await parseBody(c, AgentCallInputSchema);
    if (!callLimit.take(groupId)) throw new HttpError(429, 'rate_limited', 'Kaabil called just now. Wait a few minutes.');
    return c.json({ attemptId: await ring(groupId, v.medicineId, v.time, v.phoneNumber, 0) }, 200);
  });

  // ---- the agent's tools
  app.use('/api/agent/*', async (c, next) => {
    if (!a || !sameToken(bearer(c.req.header('authorization')), a.toolToken)) throw unauthorized('Not the voice agent');
    const ref = readCallRef(a.toolToken, c.req.header('x-kaabil-call'), d.now());
    if (!ref) throw new HttpError(403, 'bad_call', 'This call is unknown or over');
    if (!toolLimit.take(ref.c)) throw new HttpError(429, 'rate_limited', 'Too many tries. Wait a minute.');
    c.set('ref', ref);
    await next();
  });

  // What the agent may say about today: the medicines and which doses are already taken (so it never suggests a second tablet),
  // and the everyday reminders. Names and times only; nothing about other days.
  app.get('/api/agent/today', async (c) => {
    const ref = c.get('ref');
    const now = d.now();
    const day = localParts(now, d.config.timeZone).day;
    const taken = new Set((await listDoses(d.db, ref.g, now - 2 * 86_400_000)).map((x) => x.slotId).filter((s) => s.split('|')[1] === day));
    const medicines = (await listMedicines(d.db, ref.g)).map((m) => ({ name: m.name, strength: m.strength, times: m.times, takenAt: m.times.filter((t) => taken.has(`${m.id}|${day}|${t}`)) }));
    const reminders = (await listReminders(d, ref.g)).reminders.filter((r) => r.date === null || r.date === day).map((r) => ({ title: r.title, times: r.times, note: r.note }));
    return c.json({ thisDoseTaken: taken.has(ref.s), medicines, reminders });
  });

  // The family's messages the person has not heard yet, oldest first, to read aloud. Reading them marks them read, as on the phone.
  app.post('/api/agent/family-messages', async (c) => {
    const ref = c.get('ref');
    const unread = (await listMessages(d, ref.g)).filter((m) => m.from === 'family' && !m.read).map((m) => ({ by: m.by, text: m.text }));
    if (unread.length) await markRead(d, ref.g, 'person');
    return c.json({ messages: unread });
  });

  app.post('/api/agent/doses', async (c) => {
    const ref = c.get('ref');
    const [row] = await d.db
      .insert(doseEvents)
      .values({ id: newId(), groupId: ref.g, medicineId: ref.m, slotId: ref.s, atMs: d.now(), via: 'voice', deviceId: null })
      .onConflictDoNothing({ target: [doseEvents.groupId, doseEvents.slotId] })
      .returning();
    if (row) {
      d.bus.publish(ref.g, 'family', { type: 'dose', dose: doseDto(row) });
      return c.json({ status: 'recorded' as const }, 201);
    }
    const [had] = await d.db.select({ id: doseEvents.id }).from(doseEvents).where(and(eq(doseEvents.groupId, ref.g), eq(doseEvents.slotId, ref.s))).limit(1);
    if (!had) throw new HttpError(500, 'dose_failed', 'Could not save the dose');
    return c.json({ status: 'already_recorded' as const }, 200);
  });

  app.post('/api/agent/snooze', async (c) => {
    const ref = c.get('ref');
    const raw = c.req.header('x-kaabil-call') ?? '';
    const phoneNumber = pending.get(raw)?.phoneNumber;
    pending.delete(raw);
    if (!phoneNumber || ref.n + 1 > MAX_SNOOZES) return c.json({ status: 'not_snoozed' as const, reason: 'Kaabil will not call again for this dose; the family is told if it is missed.' });
    const hhmm = ref.s.split('|')[2] ?? '';
    const timer = setTimeout(() => {
      ring(ref.g, ref.m, hhmm, phoneNumber, ref.n + 1).catch((e: unknown) => d.log.warn({ err: String(e) }, 'snoozed call not placed'));
    }, SNOOZE_MS);
    timer.unref?.();
    return c.json({ status: 'snoozed' as const, nextInMinutes: SNOOZE_MS / 60_000 });
  });

  app.post('/api/agent/checkin', async (c) => {
    const ref = c.get('ref');
    const v = await parseBody(c, AgentCheckinSchema);
    await addMessage(d, ref.g, 'person', AGENT_BY, `Check-in: ${v.note}`);
    return c.json({ status: 'logged' as const }, 201);
  });

  app.post('/api/agent/alerts', async (c) => {
    const ref = c.get('ref');
    const v = await parseBody(c, AgentNotifySchema);
    if (v.reason === 'emergency' || v.reason === 'missed_dose') {
      // An emergency once per call; a missed dose once per slot (the same slot the server's own check uses).
      const slotId = v.reason === 'emergency' ? `call:${ref.c}` : ref.s;
      const r = await createAlert(d, ref.g, { kind: v.reason, slotId, medicineId: ref.m, atMs: d.now() }, null);
      if (v.note) await addMessage(d, ref.g, 'person', AGENT_BY, `${v.reason === 'emergency' ? 'Emergency' : 'Missed dose'}: ${v.note}`);
      if (!r.created && r.reason === 'no_consent') return c.json({ status: 'not_sent' as const, reason: 'The family has not agreed to this alert' });
      return c.json({ status: 'family_notified' as const }, r.created ? 201 : 200);
    }
    // Feeling unwell and a possible scam are not alert kinds: the family reads them in the conversation.
    const label = v.reason === 'unwell' ? 'Not feeling well' : 'Possible scam call or message';
    await addMessage(d, ref.g, 'person', AGENT_BY, v.note ? `${label}: ${v.note}` : label);
    return c.json({ status: 'family_notified' as const }, 201);
  });

  app.post('/api/agent/messages', async (c) => {
    const ref = c.get('ref');
    const v = await parseBody(c, AgentMessageSchema);
    const group = await loadGroupRow(d.db, ref.g);
    await addMessage(d, ref.g, 'person', `${group.personName}, by phone call`, v.text);
    return c.json({ status: 'message_sent' as const }, 201);
  });

  return app;
}
