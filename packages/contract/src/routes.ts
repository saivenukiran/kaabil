/**
 * Every endpoint of the API, described once. The reference documentation (`docs/api/endpoints.md`) and the
 * OpenAPI file (`docs/api/openapi.json`) are generated from this list and the schemas, and tests check it
 * against the real server: an endpoint that is added without an entry here, or listed here but missing from
 * the server, fails the build. Better Auth's own sign-in endpoints are not listed here (see `AUTH_ENDPOINTS`).
 */
import { z } from 'zod';
import {
  AlertInputSchema,
  AlertListSchema,
  AlertResultSchema,
  AlertSchema,
  CallSignalSchema,
  CreateGroupSchema,
  IceServersSchema,
  DeviceClipListSchema,
  DoseInputSchema,
  DoseListSchema,
  DoseSchema,
  GroupSchema,
  HealthSchema,
  MeSchema,
  SessionListSchema,
  MedicineInputSchema,
  MedicineSchema,
  MessageInputSchema,
  MessageListSchema,
  MessageSchema,
  PairRequestSchema,
  PairResponseSchema,
  PairingCodeSchema,
  PlanSchema,
  PollResultSchema,
  ReminderInputSchema,
  ReminderListSchema,
  ReminderMarkInputSchema,
  ReminderMarkSchema,
  ReminderSchema,
  RemindNowSchema,
  UpdateGroupSchema,
  VoiceOverviewSchema,
  SttResultSchema,
  VoiceStatusSchema,
  AgentCallInputSchema,
  AgentCallResultSchema,
  AgentCheckinSchema,
  AgentFamilyMessagesSchema,
  AgentTodaySchema,
  AgentMessageSchema,
  AgentNotifySchema,
  AgentToolResultSchema,
} from './schemas';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type Area = 'system' | 'family' | 'phone' | 'live' | 'voice' | 'calls' | 'agent' | 'dev';
/** none: anyone. session: a signed-in family member. device: the person's paired phone. agent: the Sarvam voice agent during a call Kaabil placed. dev: a family session, only when the console is on. */
export type Auth = 'none' | 'session' | 'device' | 'agent' | 'dev';

export interface RouteDoc {
  method: Method;
  /** Hono style: `:id` marks a path parameter. */
  path: string;
  area: Area;
  auth: Auth;
  summary: string;
  description?: string;
  params?: Record<string, string>;
  query?: Record<string, string>;
  /** A JSON body: its schema and a valid example. Or `raw`: a body that is not JSON. */
  request?: { schema: z.ZodType; example: unknown } | { raw: string; contentType: string };
  /** A JSON answer, or `raw` for audio, a page or a stream. */
  response: { schema: z.ZodType } | { raw: string; contentType: string };
  status: number;
  errors?: { status: number; when: string }[];
  /** Extra headers the caller must send. */
  headers?: Record<string, string>;
}

const E = {
  noSession: { status: 401, when: 'There is no signed-in session' },
  badToken: { status: 401, when: 'The device token is missing, malformed, revoked or unknown' },
  notYours: { status: 404, when: "The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing)" },
  badBody: { status: 400, when: 'The body is not valid JSON or does not match the schema (unknown fields are refused)' },
  badOrigin: { status: 403, when: 'The request did not come from the app: the Origin header is not an allowed one' },
  tooBig: { status: 413, when: 'The body is larger than allowed' },
  readOnly: { status: 403, when: 'The caller is a viewer in this group: viewers only read (code `read_only`)' },
  badAgent: { status: 401, when: 'The agent token is missing or wrong, or the voice agent is not set up on this server' },
  badCall: { status: 403, when: 'The `x-kaabil-call` reference is missing, altered or more than 30 minutes old (`bad_call`)' },
} as const;
const CALL_HEADER = { 'x-kaabil-call': '$CALL_REF' };
const AGENT_NOTE = 'The Sarvam voice agent calls this as a tool during a phone call that Kaabil placed. It sends the agent token and the call reference it was given at the start of the call; the reference fixes the person, the medicine and the dose slot.';

const GROUP = { id: 'The care group id: from POST /api/care/groups or GET /api/care/me' };
const OK = z.object({ ok: z.literal(true) }).strict();

export const ROUTES: RouteDoc[] = [
  // ---- system
  { method: 'GET', path: '/api/health', area: 'system', auth: 'none', summary: 'Is the backend up?',
    description: 'Answers 200 only when the database answers too (it asks it a trivial question, waiting at most 2 seconds). The container health check uses it.',
    response: { schema: HealthSchema }, status: 200, errors: [{ status: 503, when: 'The database is not answering (code `db_unavailable`)' }] },

  // ---- family: the account's view
  {
    method: 'GET', path: '/api/care/me', area: 'family', auth: 'session', summary: 'Who is signed in, and which care groups do they belong to',
    response: { schema: MeSchema }, status: 200, errors: [E.noSession],
  },
  {
    method: 'GET', path: '/api/care/sessions', area: 'family', auth: 'session', summary: "The family member's signed-in sessions, newest use first",
    description: 'Each session with when it was made and last used, the browser that made it, and which one is this one. Session tokens are never sent (Better Auth\'s own `/api/auth/list-sessions` would send them, so it is turned off).',
    response: { schema: SessionListSchema }, status: 200, errors: [E.noSession],
  },
  {
    method: 'DELETE', path: '/api/care/sessions/:sid', area: 'family', auth: 'session', summary: 'Sign out one session',
    description: 'The session is ended on the server; its next request is refused. Ending the current one signs this browser out.',
    params: { sid: 'A session id from GET /api/care/sessions' }, response: { schema: OK }, status: 200,
    errors: [E.noSession, { status: 404, when: 'No such session, or it belongs to someone else' }, E.badOrigin],
  },
  {
    method: 'DELETE', path: '/api/care/sessions', area: 'family', auth: 'session', summary: 'Sign out every other session',
    description: 'Keeps the current session and ends all the others, for example after a lost phone.',
    response: { schema: OK }, status: 200, errors: [E.noSession, E.badOrigin],
  },
  {
    method: 'POST', path: '/api/care/groups', area: 'family', auth: 'session', summary: 'Create a care group for one person',
    description: 'The caller becomes its owner. A care group is one person and their family; every record belongs to exactly one. It is created through Better Auth\'s organization plugin, so roles and membership are the library\'s.',
    request: { schema: CreateGroupSchema, example: { personName: 'Amma', address: 'అమ్మ', lang: 'te', consent: { missedDose: true, emergency: true } } },
    response: { schema: GroupSchema }, status: 201,
    errors: [E.noSession, E.badBody, { status: 409, when: 'This person already looks after 10 care groups (code `too_many_groups`)' }, E.badOrigin],
  },
  {
    method: 'GET', path: '/api/care/groups/:id', area: 'family', auth: 'session', summary: 'One care group: person, language, consent, medicines, paired phones',
    params: GROUP, response: { schema: GroupSchema }, status: 200, errors: [E.noSession, E.notYours],
  },
  {
    method: 'PATCH', path: '/api/care/groups/:id', area: 'family', auth: 'session', summary: 'Change the person, language or consent',
    description: 'Any field may be left out. Phones are told with a `plan` event, so they pick up the change at once.',
    params: GROUP, request: { schema: UpdateGroupSchema, example: { consent: { missedDose: true, emergency: false } } },
    response: { schema: GroupSchema }, status: 200, errors: [E.noSession, E.notYours, E.badBody, E.badOrigin],
  },
  {
    method: 'POST', path: '/api/care/groups/:id/medicines', area: 'family', auth: 'session', summary: 'Add (or update) a medicine',
    description: 'Send the typed line the family writes (`Metformin 500, 1-0-1`: morning, noon, night; or `OD`, `BD`, `TDS`) or the fields. A line is read by the same parser the app uses and is refused with a plain message if it cannot be read. A medicine with the same name (ignoring case) is updated, and answers 200 instead of 201. Phones get a `plan` event.',
    params: GROUP, request: { schema: MedicineInputSchema, example: { line: 'Metformin 500, 1-0-1' } },
    response: { schema: MedicineSchema }, status: 201,
    errors: [E.noSession, E.notYours, { status: 400, when: 'The line cannot be read (code `invalid_medicine`, with the reason in `message`), or the body is invalid' }, { status: 409, when: 'The group already has 60 medicines and this one is new (code `too_many_medicines`). Updating an existing medicine is always allowed' }, E.badOrigin],
  },
  {
    method: 'DELETE', path: '/api/care/groups/:id/medicines/:mid', area: 'family', auth: 'session', summary: 'Remove a medicine',
    params: { ...GROUP, mid: 'The medicine id' }, response: { schema: OK }, status: 200,
    errors: [E.noSession, E.notYours, { status: 404, when: 'No such medicine in this group' }, E.badOrigin],
  },
  {
    method: 'POST', path: '/api/care/groups/:id/pairing-codes', area: 'family', auth: 'session', summary: "Make a one-time code to pair the person's phone",
    description: 'Eight digits, valid 10 minutes, works once, one live code per group (a new code replaces an unused one). Only its hash is stored. The family member types it on the person\'s phone; the person never says or types it.',
    params: GROUP, response: { schema: PairingCodeSchema }, status: 201, errors: [E.noSession, E.notYours, E.badOrigin],
  },
  {
    method: 'DELETE', path: '/api/care/groups/:id/devices/:did', area: 'family', auth: 'session', summary: "Revoke a paired phone",
    description: 'The phone is refused on its next request, and its live streams close at the next check.',
    params: { ...GROUP, did: 'The device id, from the group\'s `devices` list' }, response: { schema: OK }, status: 200,
    errors: [E.noSession, E.notYours, { status: 404, when: 'No such phone, or it was already revoked' }, E.badOrigin],
  },
  {
    method: 'GET', path: '/api/care/groups/:id/doses', area: 'family', auth: 'session', summary: 'The dose log, newest first (at most 500)',
    params: GROUP, query: { since: 'Optional. Epoch milliseconds: only doses at or after this time' },
    response: { schema: DoseListSchema }, status: 200, errors: [E.noSession, E.notYours],
  },
  {
    method: 'GET', path: '/api/care/groups/:id/alerts', area: 'family', auth: 'session', summary: 'The alerts, newest first (at most 200)',
    params: GROUP, response: { schema: AlertListSchema }, status: 200, errors: [E.noSession, E.notYours],
  },
  {
    method: 'GET', path: '/api/care/groups/:id/messages', area: 'family', auth: 'session', summary: 'The conversation with the person: the latest 60 messages, oldest first',
    params: GROUP, response: { schema: MessageListSchema }, status: 200, errors: [E.noSession, E.notYours],
  },
  {
    method: 'POST', path: '/api/care/groups/:id/messages', area: 'family', auth: 'session', summary: 'Send a message to the person',
    description: 'Short text (up to 300 characters). It is shown as text on the person\x27s phone and sent to the other family members live as a `message` event. The group keeps its last 200 messages. A viewer can read but not send.',
    params: GROUP, request: { schema: MessageInputSchema, example: { text: 'Did you take your tablet?' } },
    response: { schema: MessageSchema }, status: 201,
    errors: [E.noSession, E.notYours, E.readOnly, E.badBody, { status: 429, when: 'More than 20 messages in a minute from this person (`rate_limited`)' }, E.badOrigin],
  },
  {
    method: 'POST', path: '/api/care/groups/:id/messages/read', area: 'family', auth: 'session', summary: 'Mark the person\x27s messages as read',
    description: 'The person sees them as "seen". Only messages the person wrote are marked.',
    params: GROUP, response: { schema: OK }, status: 200, errors: [E.noSession, E.notYours, E.badOrigin],
  },
  {
    method: 'POST', path: '/api/care/groups/:id/alerts/:aid/ack', area: 'family', auth: 'session', summary: 'Acknowledge an alert',
    params: { ...GROUP, aid: 'The alert id' }, response: { schema: AlertSchema }, status: 200,
    errors: [E.noSession, E.notYours, { status: 404, when: 'No such alert in this group' }, E.badOrigin],
  },

  // ---- phone
  {
    method: 'POST', path: '/api/device/pair', area: 'phone', auth: 'none', summary: "Pair the person's phone with the family's code",
    description: 'No other credential is needed: the code is the proof. The answer carries a long random device token, shown once; keep it on the phone and send it as `Authorization: Bearer <token>`. Only its hash is stored. A wrong, used or expired code all give the same 400, so a guess learns nothing. Limited to 10 tries a minute per address.',
    request: { schema: PairRequestSchema, example: { code: '12345678', deviceName: 'Amma phone' } },
    response: { schema: PairResponseSchema }, status: 201,
    errors: [{ status: 400, when: 'The code is wrong, used or expired (code `invalid_code`), or the body is invalid' }, { status: 409, when: 'The group already has 10 paired phones (code `too_many_phones`). The code is not used up: remove a phone and it works' }, { status: 429, when: 'More than 10 tries a minute from this address' }],
  },
  {
    method: 'GET', path: '/api/device/plan', area: 'phone', auth: 'device', summary: 'What the phone needs to run the dose dialogue: person, language, consent, medicines',
    description: 'Medicine ids are the server\'s; the phone uses them in slot ids (`medicineId|YYYY-MM-DD|HH:MM`).',
    response: { schema: PlanSchema }, status: 200, errors: [E.badToken],
  },
  {
    method: 'POST', path: '/api/device/doses', area: 'phone', auth: 'device', summary: 'Record that a dose was taken',
    description: 'Idempotent: one record per slot. The first call answers 201 and tells the family live; a retry answers 200 with the same record and changes nothing. The medicine must be on the phone\'s plan and the slot must belong to it.',
    request: { schema: DoseInputSchema, example: { slotId: 'MEDICINE_ID|2026-11-28|08:00', medicineId: 'MEDICINE_ID', atMs: 1795800000000, via: 'voice' } },
    response: { schema: DoseSchema }, status: 201,
    errors: [E.badToken, { status: 400, when: 'The medicine is not on this phone\'s plan (`unknown_medicine`), the slot does not belong to the medicine (`invalid_slot`), the time is more than 24 hours ahead of the server (`invalid_time`), or the body is invalid' }, { status: 429, when: 'More than 30 doses in a minute from this phone (`rate_limited`); the phone tries again' }, E.tooBig],
  },
  {
    method: 'POST', path: '/api/device/alerts', area: 'phone', auth: 'device', summary: 'Raise an alert for the family',
    description: 'Kinds: `missed_dose`, `double_dose`, `emergency`. `missed_dose` and `emergency` are created only if the family consented; the answer says why not (`created: false`, `reason: no_consent`). A missed or repeated-dose alert is unique per slot (`reason: duplicate` on a retry); every emergency is recorded. Answers 201 when created, 200 otherwise.',
    request: { schema: AlertInputSchema, example: { kind: 'emergency', atMs: 1795800000000 } },
    response: { schema: AlertResultSchema }, status: 201,
    errors: [E.badToken, { status: 400, when: 'The time is more than 24 hours ahead of the server (`invalid_time`), or the body is invalid' }, { status: 429, when: 'More than 10 alerts in a minute from this phone (`rate_limited`); the phone tries again' }],
  },
  {
    method: 'GET', path: '/api/device/messages', area: 'phone', auth: 'device', summary: 'The conversation with the family: the latest 60 messages, oldest first',
    response: { schema: MessageListSchema }, status: 200, errors: [E.badToken],
  },
  {
    method: 'POST', path: '/api/device/messages', area: 'phone', auth: 'device', summary: 'The person sends a message to the family',
    description: 'Short text (up to 300 characters), by voice, typing or a quick reply: the phone puts it in the box and the person presses Send. The family sees it live as a `message` event. It never changes a plan, an alert or a dose.',
    request: { schema: MessageInputSchema, example: { text: 'I am fine' } },
    response: { schema: MessageSchema }, status: 201,
    errors: [E.badToken, { status: 400, when: 'The text is empty, longer than 300 characters or invalid (`invalid_body`)' }, { status: 429, when: 'More than 10 messages in a minute from this phone (`rate_limited`)' }]
  },
  {
    method: 'POST', path: '/api/device/messages/read', area: 'phone', auth: 'device', summary: 'Mark the family\x27s messages as read',
    description: 'The family sees them as "seen". Only messages the family wrote are marked.',
    response: { schema: OK }, status: 200, errors: [E.badToken],
  },
  {
    method: 'POST', path: '/api/device/medicines', area: 'phone', auth: 'device', summary: 'The person adds a medicine to their own list',
    description: 'The same body as the family\x27s add: the typed line (`Aspirin 75, OD`) or the fields. The server saves it exactly as when the family adds it, sends the new plan to every screen, and tells the family with a `medicine_added` alert (every add or change is a new alert). A medicine with the same name is updated. The person cannot remove a medicine or change the alert switches; the family keeps those.',
    request: { schema: MedicineInputSchema, example: { line: 'Aspirin 75, OD' } },
    response: { schema: MedicineSchema }, status: 201,
    errors: [E.badToken, { status: 400, when: 'The line cannot be read (code `invalid_medicine`, with the reason in `message`), or the body is invalid' }, { status: 409, when: 'The group already has 60 medicines and this one is new (code `too_many_medicines`)' }, { status: 429, when: 'More than 10 medicines in a minute from this phone (`rate_limited`); the phone tries again' }]
  },

  {
    method: 'GET', path: '/api/care/groups/:id/reminders', area: 'family', auth: 'session', summary: 'The everyday reminders and what the person answered in the last three days',
    description: 'Everyday reminders are small things beyond medicines: a walk, water, a meal, an appointment, a bill. `marks` holds the person\x27s answers (Done, or Not today) by reminder, local day and time; the screens show today\x27s.',
    params: GROUP, response: { schema: ReminderListSchema }, status: 200, errors: [E.noSession, E.notYours],
  },
  {
    method: 'POST', path: '/api/care/groups/:id/reminders', area: 'family', auth: 'session', summary: 'Add an everyday reminder',
    description: 'A title (up to 60 characters), a kind (`walk`, `water`, `meal`, `appointment`, `bill`, `other`), one to six times (`HH:MM`), an optional `date` (`YYYY-MM-DD`) for a one-off such as a doctor\x27s visit (leave it out or null for every day) and an optional note (up to 120 characters). Phones get a `reminder` event. A group keeps up to 30.',
    params: GROUP, request: { schema: ReminderInputSchema, example: { title: 'Evening walk', kind: 'walk', times: ['17:00'], note: '15 minutes' } },
    response: { schema: ReminderSchema }, status: 201,
    errors: [E.noSession, E.notYours, E.readOnly, E.badBody, { status: 409, when: 'The group already has 30 reminders (code `too_many_reminders`)' }, { status: 429, when: 'More than 20 changes in a minute from this person (`rate_limited`)' }, E.badOrigin],
  },
  {
    method: 'DELETE', path: '/api/care/groups/:id/reminders/:rid', area: 'family', auth: 'session', summary: 'Remove an everyday reminder',
    description: 'Its answers go with it. Phones get a `reminder` event.',
    params: { ...GROUP, rid: 'The reminder id' }, response: { schema: OK }, status: 200,
    errors: [E.noSession, E.notYours, E.readOnly, { status: 404, when: 'No such reminder in this group' }, E.badOrigin],
  },
  {
    method: 'GET', path: '/api/device/reminders', area: 'phone', auth: 'device', summary: 'The everyday reminders and the answers of the last three days',
    description: 'The same list the family sees. The phone works out what is due from its own clock.',
    response: { schema: ReminderListSchema }, status: 200, errors: [E.badToken],
  },
  {
    method: 'POST', path: '/api/device/reminders/:rid/mark', area: 'phone', auth: 'device', summary: 'The person answers a reminder: Done, or Not today',
    description: 'One answer for each reminder, local day and time: answering again keeps the first answer and returns it (still 201 the first time, 200 after). The family sees it live as a `reminder` event. It raises no alert: Not today is a choice, never a problem. `day` must be within a day of the server\x27s date.',
    params: { rid: 'The reminder id' }, request: { schema: ReminderMarkInputSchema, example: { day: '2026-11-30', time: '17:00', status: 'done' } },
    response: { schema: ReminderMarkSchema }, status: 201,
    errors: [E.badToken, { status: 400, when: 'The body is invalid, the time is not one of the reminder\x27s times, or the day is not today (`invalid_mark`)' }, { status: 404, when: 'No such reminder in this group' }, { status: 429, when: 'More than 30 answers in a minute from this phone (`rate_limited`)' }],
  },

  // ---- live
  {
    method: 'GET', path: '/api/care/groups/:id/events', area: 'live', auth: 'session', summary: 'Live events for the family: a server-sent-events stream',
    description: 'Each frame is `data: {json}` followed by a blank line. Types: `dose`, `alert`, `plan`, `device`, `voice`, `ping` (every 15 seconds). The server sends a `ping` the moment the stream opens. The stream closes at the next check if the session or the membership ends. Some proxies hold streams back (a Cloudflare quick tunnel does): then use the poll endpoint, or the client in `@kaabil/contract`, which switches by itself.',
    params: GROUP, response: { raw: 'A stream of events (see `ServerEvent`)', contentType: 'text/event-stream' }, status: 200,
    errors: [E.noSession, E.notYours, { status: 429, when: '20 streams are already open for this family (code `too_many_streams`). The client retries by itself' }],
  },
  {
    method: 'GET', path: '/api/care/groups/:id/poll', area: 'live', auth: 'session', summary: 'The same events by long polling',
    description: 'Ask what happened after event id `after`; the answer waits up to `wait` milliseconds for news. Without `after` the answer has no events and `last` is where to start. Keep the newest `last` and send it as `after` next time. The server keeps the last 100 events per group.',
    params: GROUP, query: { after: 'The id of the last event seen. Leave out to get the starting point', wait: 'Milliseconds to wait for news, 0 to 10000. Default 0' },
    response: { schema: PollResultSchema }, status: 200, errors: [E.noSession, E.notYours],
  },
  {
    method: 'GET', path: '/api/device/events', area: 'live', auth: 'device', summary: "Live events for the person's phone: a server-sent-events stream",
    description: 'Types: `plan` (the plan changed), `remind` (start a reminder now: from the developer console), `voice` (the family\'s recordings changed), `ping`. Send the device token in the `Authorization` header (so use `fetch`, not `EventSource`, which cannot set headers).',
    response: { raw: 'A stream of events', contentType: 'text/event-stream' }, status: 200,
    errors: [E.badToken, { status: 429, when: '20 streams are already open for the phones of this group (code `too_many_streams`). The client retries by itself' }],
  },
  {
    method: 'GET', path: '/api/device/poll', area: 'live', auth: 'device', summary: "The phone's events by long polling",
    description: 'Same as the family poll, for the person\'s phone.',
    query: { after: 'The id of the last event seen. Leave out to get the starting point', wait: 'Milliseconds to wait for news, 0 to 10000. Default 0' },
    response: { schema: PollResultSchema }, status: 200, errors: [E.badToken],
  },

  // ---- voice
  {
    method: 'GET', path: '/api/voice/status', area: 'voice', auth: 'none', summary: 'Is cloud speech or voice available?',
    description: '`stt` is `ready` when at least one speech provider is set up on the server, else `key not set`. `providers` lists the ones that are set up, in the order they are tried, never a key. `tts` is `key not set`: cloud voice is not wired. See `docs/api/voice.md`.',
    response: { schema: VoiceStatusSchema }, status: 200,
  },
  {
    method: 'POST', path: '/api/device/stt', area: 'voice', auth: 'device', summary: 'Turn one short spoken answer into text (cloud speech)',
    description: 'The body is the audio itself, up to 1.5 MB, one short answer (a few seconds). Needs the header `x-speech-consent: yes`: the app has asked and the person (or family) agreed that this audio goes to a speech provider. The server tries its providers in order (Sarvam, then a speech service of our own if set, OpenAI only as the last resort) and returns **text only**: Kaabil\'s word rules decide what it means, never the provider. The audio is not stored and not logged. Limits: 12 calls a minute and a daily cap per phone, and a daily cap for the server.',
    query: { lang: 'One of te, en, hi, ta, kn, ml, bn' },
    headers: { 'x-speech-consent': 'yes', 'content-type': 'audio/wav' },
    request: { raw: 'The audio bytes', contentType: 'audio/wav (or webm, ogg, mp4, mpeg)' },
    response: { schema: SttResultSchema }, status: 200,
    errors: [E.badToken, { status: 400, when: 'No consent (`consent_required`), an unknown language (`invalid_lang`), empty or too short audio (`too_short`), or bytes that are not the audio they claim to be (`not_audio`: the first bytes must match the type, so junk never reaches a paid provider)' }, { status: 413, when: 'Over 1.5 MB' }, { status: 415, when: 'An audio type that is not accepted (`unsupported_audio`)' }, { status: 429, when: 'Too many calls a minute (`rate_limited`) or the daily cap is reached (`speech_limit`)' }, { status: 502, when: 'Every provider failed or was too slow (`speech_unavailable`): use the buttons or type' }, { status: 503, when: 'No speech provider is set up on this server (`speech_not_configured`)' }],
  },
  {
    method: 'GET', path: '/api/care/groups/:id/voice', area: 'voice', auth: 'session', summary: "The sentences Kaabil says to this person, and which have your recording",
    description: 'Custom voice. Every fixed message, with the person\'s name and the medicines filled in, each with a `textHash` (its name for upload and delete) and `clip` (null when there is no recording).',
    params: GROUP, response: { schema: VoiceOverviewSchema }, status: 200, errors: [E.noSession, E.notYours],
  },
  {
    method: 'PUT', path: '/api/care/groups/:id/voice/:hash', area: 'voice', auth: 'session', summary: 'Save your recording of one sentence',
    description: 'The body is the audio itself. Needs the header `x-voice-consent: yes`: the person recording agrees it is stored and played to the person. Accepted types: `audio/wav`, `audio/x-wav`, `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg`, and the first bytes must match the type. 200 bytes to 1.5 MB. Only a sentence in the list above can be recorded. Replaces an earlier recording. In the browser, process it first (`processRecording` in `@kaabil/voice`: trim, even out, mono 16 kHz WAV).',
    params: { ...GROUP, hash: 'The sentence\'s `textHash`' },
    headers: { 'x-voice-consent': 'yes', 'content-type': 'audio/wav' },
    request: { raw: 'The audio bytes', contentType: 'audio/wav (or another accepted type)' },
    response: { raw: 'No body', contentType: '-' }, status: 204,
    errors: [E.noSession, E.notYours, { status: 400, when: 'No consent (`consent_required`), empty or too short (`too_short`), or not the audio it claims (`not_audio`)' }, { status: 404, when: 'Kaabil does not say that sentence to this person' }, { status: 413, when: 'Over 1.5 MB' }, { status: 415, when: 'An audio type that is not accepted (`unsupported_audio`)' }, E.badOrigin],
  },
  {
    method: 'GET', path: '/api/care/groups/:id/voice/:hash/audio', area: 'voice', auth: 'session', summary: 'Play back a saved recording (family)',
    params: { ...GROUP, hash: 'The sentence\'s `textHash`' }, response: { raw: 'The audio, with its stored type and `nosniff`', contentType: 'audio/*' }, status: 200,
    errors: [E.noSession, E.notYours, { status: 404, when: 'No such recording' }],
  },
  {
    method: 'DELETE', path: '/api/care/groups/:id/voice/:hash', area: 'voice', auth: 'session', summary: 'Delete one recording',
    params: { ...GROUP, hash: 'The sentence\'s `textHash`' }, response: { schema: OK }, status: 200,
    errors: [E.noSession, E.notYours, { status: 404, when: 'No such recording' }, E.badOrigin],
  },
  {
    method: 'DELETE', path: '/api/care/groups/:id/voice', area: 'voice', auth: 'session', summary: 'Delete all recordings of this group',
    params: GROUP, response: { schema: OK }, status: 200, errors: [E.noSession, E.notYours, E.badOrigin],
  },
  {
    method: 'GET', path: '/api/device/voice', area: 'voice', auth: 'device', summary: 'The recordings the phone may play, with the sentence each one says',
    description: 'Only recordings whose sentence Kaabil still says (a renamed medicine retires its old recording). The phone plays a recording only when it is about to say exactly that sentence.',
    response: { schema: DeviceClipListSchema }, status: 200, errors: [E.badToken],
  },
  {
    method: 'GET', path: '/api/device/voice/:hash/audio', area: 'voice', auth: 'device', summary: 'Fetch a recording (phone)',
    params: { hash: 'The recording\'s `textHash`, from the list above' }, response: { raw: 'The audio, with its stored type and `nosniff`', contentType: 'audio/*' }, status: 200,
    errors: [E.badToken, { status: 404, when: 'No such recording, or its sentence is no longer said' }],
  },

  // ---- calls
  {
    method: 'POST', path: '/api/care/groups/:id/call', area: 'calls', auth: 'session', summary: "Send a call message to the person's phone",
    description: 'Voice and video calls go directly between the two phones (WebRTC); this server only carries the setup messages. The body is one signal: `ring`, `accept`, `decline`, `offer`, `answer`, `ice` or `hangup`, with a `callId` (8 to 64 letters, digits or dashes, the same for the whole call) and `from` (it must match who is sending). The other side receives it as a live `call` event. Limits: 300 messages a minute and 6 `ring`s in 5 minutes for each care group.',
    params: GROUP,
    request: { schema: CallSignalSchema, example: { kind: 'ring', callId: 'call-4f7a9c21', from: 'family', withVideo: false } },
    response: { schema: OK }, status: 200,
    errors: [E.noSession, E.notYours, E.badBody, { status: 400, when: '`from` is not `family` (`wrong_sender`)' }, { status: 409, when: 'A `ring` when no phone is paired (`no_phone`)' }, { status: 429, when: 'Too many messages (`rate_limited`) or too many calls (`too_many_calls`)' }, E.badOrigin],
  },
  {
    method: 'POST', path: '/api/device/call', area: 'calls', auth: 'device', summary: 'Send a call message to the family',
    description: 'Voice and video calls go directly between the two phones (WebRTC); this server only carries the setup messages. The body is one signal: `ring`, `accept`, `decline`, `offer`, `answer`, `ice` or `hangup`, with a `callId` (8 to 64 letters, digits or dashes, the same for the whole call) and `from` (it must match who is sending). The other side receives it as a live `call` event. Limits: 300 messages a minute and 6 `ring`s in 5 minutes for each care group.',
    request: { schema: CallSignalSchema, example: { kind: 'ring', callId: 'call-8b21d3e0', from: 'person', withVideo: false } },
    response: { schema: OK }, status: 200,
    errors: [E.badToken, E.badBody, { status: 400, when: '`from` is not `person` (`wrong_sender`)' }, { status: 429, when: 'Too many messages (`rate_limited`) or too many calls (`too_many_calls`)' }],
  },
  {
    method: 'GET', path: '/api/care/groups/:id/ice', area: 'calls', auth: 'session', summary: 'Which servers to use to connect a call (family)',
    description: 'Pass the answer as `iceServers` to `RTCPeerConnection`. Always a public STUN server. When a Cloudflare Realtime TURN key is configured (`CF_TURN_KEY_ID`, `CF_TURN_API_TOKEN`), short-lived relay credentials are added so a call still connects when a network blocks the direct path. If the relay cannot be reached the answer is STUN only. Never cached.',
    params: GROUP, response: { schema: IceServersSchema }, status: 200, errors: [E.noSession, E.notYours],
  },
  {
    method: 'GET', path: '/api/device/ice', area: 'calls', auth: 'device', summary: 'Which servers to use to connect a call (phone)',
    description: 'The same answer as the family\'s. Pass it as `iceServers` to `RTCPeerConnection`.',
    response: { schema: IceServersSchema }, status: 200, errors: [E.badToken],
  },

  // ---- the Sarvam voice agent
  {
    method: 'POST', path: '/api/care/groups/:id/agent-call', area: 'agent', auth: 'session', summary: 'Ask the voice agent to phone the person now about one dose',
    description: 'Sarvam\'s voice agent rings the number given, reminds the person of this dose in their language, and can record it after a clear yes, snooze it, take a message or tell the family. The number is passed to Sarvam for this call and not stored by Kaabil. Needs the agent settings on the server (`SARVAM_AGENT_*`); without them the answer is 503 `not_set_up`. At most 3 calls in 10 minutes per care group.',
    params: GROUP,
    request: { schema: AgentCallInputSchema, example: { medicineId: 'MEDICINE_ID', time: '08:00', phoneNumber: '+910000000000' } },
    response: { schema: AgentCallResultSchema }, status: 200,
    errors: [E.noSession, E.notYours, E.badBody, { status: 400, when: 'The medicine is not due at that time (`unknown_slot`)' }, { status: 429, when: 'Called too often (`rate_limited`)' }, { status: 502, when: 'Sarvam did not place the call (`call_failed`)' }, { status: 503, when: 'The voice agent is not set up on this server (`not_set_up`)' }, E.badOrigin],
  },
  {
    method: 'GET', path: '/api/agent/today', area: 'agent', auth: 'agent', summary: "Today's medicines, which doses are taken, and today's everyday reminders",
    description: `${AGENT_NOTE} \`thisDoseTaken\` is true when the call's dose is already recorded, so the agent says so and never suggests another tablet. Reminders are those for every day and for today.`,
    headers: CALL_HEADER, response: { schema: AgentTodaySchema }, status: 200, errors: [E.badAgent, E.badCall],
  },
  {
    method: 'POST', path: '/api/agent/family-messages', area: 'agent', auth: 'agent', summary: "The family's unread messages, to read aloud",
    description: `${AGENT_NOTE} Oldest first. Returning them marks them read, as when the person opens them on the phone.`,
    headers: CALL_HEADER, response: { schema: AgentFamilyMessagesSchema }, status: 200, errors: [E.badAgent, E.badCall],
  },
  {
    method: 'POST', path: '/api/agent/doses', area: 'agent', auth: 'agent', summary: 'Record the dose of this call (after a clear yes)',
    description: `${AGENT_NOTE} Saves the dose as taken by voice. A second call for the same slot changes nothing and answers \`already_recorded\`.`,
    headers: CALL_HEADER, response: { schema: AgentToolResultSchema }, status: 201, errors: [E.badAgent, E.badCall],
  },
  {
    method: 'POST', path: '/api/agent/snooze', area: 'agent', auth: 'agent', summary: 'Ring the person again in 10 minutes',
    description: `${AGENT_NOTE} At most 3 snoozes per dose; after that the answer is \`not_snoozed\` and the missed-dose check takes over. A server restart forgets a pending re-call.`,
    headers: CALL_HEADER, response: { schema: AgentToolResultSchema }, status: 200, errors: [E.badAgent, E.badCall],
  },
  {
    method: 'POST', path: '/api/agent/checkin', area: 'agent', auth: 'agent', summary: 'Tell the family how the person is (a check-in note)',
    description: `${AGENT_NOTE} The note appears in the family's conversation, from "Kaabil (phone call)".`,
    headers: CALL_HEADER, request: { schema: AgentCheckinSchema, example: { note: 'Feeling fine, has had breakfast' } },
    response: { schema: AgentToolResultSchema }, status: 201, errors: [E.badAgent, E.badCall, E.badBody],
  },
  {
    method: 'POST', path: '/api/agent/alerts', area: 'agent', auth: 'agent', summary: 'Tell the family: emergency, missed dose, unwell or a possible scam',
    description: `${AGENT_NOTE} \`emergency\` and \`missed_dose\` raise the same alerts as the phone (and need the same consent from the family; without it the answer is \`not_sent\`). \`unwell\` and \`scam_alert\` arrive as a message in the family's conversation.`,
    headers: CALL_HEADER, request: { schema: AgentNotifySchema, example: { reason: 'unwell', note: 'Says her knee hurts today' } },
    response: { schema: AgentToolResultSchema }, status: 201, errors: [E.badAgent, E.badCall, E.badBody],
  },
  {
    method: 'POST', path: '/api/agent/messages', area: 'agent', auth: 'agent', summary: 'Pass a message from the person to the family',
    description: `${AGENT_NOTE} Only after the agent read the message back and heard a clear yes. It appears in the conversation as from the person, by phone call.`,
    headers: CALL_HEADER, request: { schema: AgentMessageSchema, example: { text: 'Please bring my spectacles on Sunday' } },
    response: { schema: AgentToolResultSchema }, status: 201, errors: [E.badAgent, E.badCall, E.badBody],
  },

  // ---- developer console (only when KAABIL_DEV_CONSOLE=1)
  {
    method: 'POST', path: '/api/dev/remind-now', area: 'dev', auth: 'dev', summary: "Send a 'remind now' event to the group's phones",
    description: 'Only present when the developer console is on (`KAABIL_DEV_CONSOLE=1`). For demos and tests: makes the paired phone start a reminder at once.',
    request: { schema: RemindNowSchema, example: { groupId: 'GROUP_ID' } },
    response: { schema: OK }, status: 200, errors: [E.noSession, E.notYours, E.badBody, E.badOrigin],
  },
  {
    method: 'GET', path: '/dev', area: 'dev', auth: 'none', summary: 'The plain test console (HTML)',
    description: 'Only present when the developer console is on. A developer tool, not the product screens.',
    response: { raw: 'A single HTML page', contentType: 'text/html' }, status: 200,
  },
];

// A viewer only reads: every change to a group's data is refused for them.
for (const r of ROUTES) if (r.method !== 'GET' && r.path.startsWith('/api/care/groups/:id')) r.errors = [...(r.errors ?? []), E.readOnly];

/**
 * Better Auth owns these. They are real endpoints of ours, but their shapes are the library's, so they are
 * described here briefly and not generated. The library has many more under `/api/auth/` (organization
 * management among them); the ones the apps use are listed.
 */
export const AUTH_ENDPOINTS = [
  { method: 'POST', path: '/api/auth/sign-up/email', body: '{ "name": string, "email": string, "password": string (10 to 128 characters) }', does: 'Creates the account and signs it in; sets the session cookie.' },
  { method: 'POST', path: '/api/auth/sign-in/email', body: '{ "email": string, "password": string }', does: 'Signs in; sets the session cookie.' },
  { method: 'POST', path: '/api/auth/sign-out', body: '{}', does: 'Ends the session on the server.' },
  { method: 'GET', path: '/api/auth/get-session', body: '-', does: 'The current session and user, or null.' },
  { method: 'POST', path: '/api/auth/change-password', body: '{ "currentPassword": string, "newPassword": string, "revokeOtherSessions": true }', does: 'Changes the password and signs out every other session.' },
  { method: 'POST', path: '/api/auth/delete-user', body: '{ "password": string }', does: 'Deletes the account. A care group only this account belongs to is deleted with it; the only owner of a group others belong to is refused (`LAST_OWNER`).' },
  { method: 'POST', path: '/api/auth/organization/invite-member', body: '{ "email": string, "role": "member" | "viewer", "organizationId": groupId }', does: 'Owner only. Makes an invitation valid for 7 days. No email is sent: the app shows a link to pass on.' },
  { method: 'GET', path: '/api/auth/organization/list-invitations?organizationId=', body: '-', does: "The group's invitations." },
  { method: 'POST', path: '/api/auth/organization/cancel-invitation', body: '{ "invitationId": string }', does: 'Owner only. The link stops working.' },
  { method: 'GET', path: '/api/auth/organization/get-invitation?id=', body: '-', does: 'One invitation, for its recipient (signed in with the invited email).' },
  { method: 'POST', path: '/api/auth/organization/accept-invitation', body: '{ "invitationId": string }', does: 'Joins the group with the invited role; the link stops working.' },
  { method: 'POST', path: '/api/auth/organization/reject-invitation', body: '{ "invitationId": string }', does: 'Declines the invitation.' },
  { method: 'GET', path: '/api/auth/organization/list-members?organizationId=', body: '-', does: "The group's members with their roles." },
  { method: 'POST', path: '/api/auth/organization/update-member-role', body: '{ "memberId": string, "role": "owner" | "member" | "viewer", "organizationId": groupId }', does: 'Owner only. A group always keeps an owner.' },
  { method: 'POST', path: '/api/auth/organization/remove-member', body: '{ "memberIdOrEmail": string, "organizationId": groupId }', does: 'Owner only. Their next request to the group is refused.' },
  { method: 'POST', path: '/api/auth/organization/leave', body: '{ "organizationId": groupId }', does: 'Leaves the group. The only owner cannot leave.' },
  { method: 'POST', path: '/api/auth/organization/delete', body: '{ "organizationId": groupId }', does: 'Owner only. Deletes the care group and all its data.' },
] as const;

/** The call in `@kaabil/contract`'s typed client that uses each endpoint (`METHOD path`). Tested: each must exist on the client. */
export const CLIENT_CALLS: Record<string, string> = {
  'GET /api/health': 'client.health()',
  'GET /api/care/me': 'client.family.me()',
  'GET /api/care/sessions': 'client.sessions.list()',
  'DELETE /api/care/sessions/:sid': 'client.sessions.end(sessionId)',
  'DELETE /api/care/sessions': 'client.sessions.endOthers()',
  'POST /api/care/groups': 'client.family.createGroup({ personName, address, lang, consent })',
  'GET /api/care/groups/:id': 'client.family.group(groupId)',
  'PATCH /api/care/groups/:id': 'client.family.updateGroup(groupId, { consent })',
  'POST /api/care/groups/:id/medicines': "client.family.addMedicine(groupId, { line: 'Metformin 500, 1-0-1' })",
  'DELETE /api/care/groups/:id/medicines/:mid': 'client.family.removeMedicine(groupId, medicineId)',
  'POST /api/care/groups/:id/pairing-codes': 'client.family.createPairingCode(groupId)',
  'DELETE /api/care/groups/:id/devices/:did': 'client.family.revokeDevice(groupId, deviceId)',
  'GET /api/care/groups/:id/doses': 'client.family.doses(groupId, since)',
  'GET /api/care/groups/:id/alerts': 'client.family.alerts(groupId)',
  'POST /api/care/groups/:id/alerts/:aid/ack': 'client.family.acknowledge(groupId, alertId)',
  'GET /api/care/groups/:id/events': 'client.family.events(groupId, { onEvent })   // opens the stream, and polls by itself if it is held back',
  'GET /api/care/groups/:id/poll': 'client.family.events(groupId, { onEvent })   // the same call: it falls back to this endpoint by itself',
  'POST /api/device/pair': 'client.device.pair(code, deviceName)   // keeps the token for later calls',
  'GET /api/device/plan': 'client.device.plan()',
  'POST /api/device/doses': 'client.device.postDose({ slotId, medicineId, atMs, via })',
  'POST /api/device/alerts': 'client.device.postAlert({ kind, atMs })',
  'POST /api/device/medicines': 'client.device.addMedicine({ line })',
  'GET /api/care/groups/:id/messages': 'client.family.messages(groupId)',
  'POST /api/care/groups/:id/messages': 'client.family.sendMessage(groupId, text)',
  'POST /api/care/groups/:id/messages/read': 'client.family.markMessagesRead(groupId)',
  'GET /api/device/messages': 'client.device.messages()',
  'POST /api/device/messages': 'client.device.sendMessage(text)',
  'POST /api/device/messages/read': 'client.device.markMessagesRead()',
  'GET /api/care/groups/:id/reminders': 'client.family.reminders(groupId)',
  'POST /api/care/groups/:id/reminders': "client.family.addReminder(groupId, { title: 'Evening walk', kind: 'walk', times: ['17:00'] })",
  'DELETE /api/care/groups/:id/reminders/:rid': 'client.family.removeReminder(groupId, reminderId)',
  'GET /api/device/reminders': 'client.device.reminders()',
  'POST /api/device/reminders/:rid/mark': "client.device.markReminder(reminderId, { day, time, status: 'done' })",
  'GET /api/device/events': 'client.device.events({ onEvent })',
  'POST /api/care/groups/:id/agent-call': "client.family.agentCall(groupId, medicineId, '08:00', '+910000000000')",
  'POST /api/care/groups/:id/call': "client.family.sendCallSignal(groupId, { kind: 'ring', callId, from: 'family', withVideo: false })",
  'POST /api/device/call': "client.device.sendCallSignal({ kind: 'accept', callId, from: 'person' })",
  'GET /api/care/groups/:id/ice': 'client.family.iceServers(groupId)',
  'GET /api/device/ice': 'client.device.iceServers()',
  'GET /api/device/poll': 'client.device.events({ onEvent })   // falls back to this endpoint by itself',
  'GET /api/voice/status': 'client.voice.status()',
  'POST /api/device/stt': 'client.voice.stt(audio, lang, { consented: true })',
  'GET /api/care/groups/:id/voice': 'client.family.voice(groupId)',
  'PUT /api/care/groups/:id/voice/:hash': 'client.family.uploadClip(groupId, textHash, audioBlob, true)',
  'GET /api/care/groups/:id/voice/:hash/audio': 'client.family.clipAudio(groupId, textHash)',
  'DELETE /api/care/groups/:id/voice/:hash': 'client.family.deleteClip(groupId, textHash)',
  'DELETE /api/care/groups/:id/voice': 'client.family.deleteAllClips(groupId)',
  'GET /api/device/voice': 'client.device.voiceClips()',
  'GET /api/device/voice/:hash/audio': 'client.device.clipAudio(textHash)',
  'POST /api/dev/remind-now': 'client.dev.remindNow(groupId)',
};
