/**
 * A typed client for the Kaabil API. The family uses the cookie session that Better Auth sets;
 * the person's phone sends its device token. Every response is validated against the schemas, so
 * a server that drifts from the contract fails loudly here.
 */
import { z } from 'zod';
import {
  AgentCallResultSchema,
  AlertListSchema,
  AlertResultSchema,
  AlertSchema,
  IceServersSchema,
  InvitationSchema,
  MemberListSchema,
  SessionListSchema,
  DoseListSchema,
  DeviceClipListSchema,
  DoseSchema,
  ErrorBodySchema,
  GroupSchema,
  HealthSchema,
  MeSchema,
  MedicineSchema,
  MessageListSchema,
  MessageSchema,
  PairResponseSchema,
  ReminderListSchema,
  ReminderMarkSchema,
  ReminderSchema,
  PairingCodeSchema,
  PlanSchema,
  SttResultSchema,
  VoiceOverviewSchema,
  VoiceStatusSchema,
  type AlertInput,
  type CallSignal,
  type CreateGroup,
  type DoseInput,
  type MedicineInput,
  type ReminderInput,
  type ReminderMarkInput,
  type ServerEvent,
  type UpdateGroup,
} from './schemas';
import { live, type StreamStatus } from './sse';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ClientOptions {
  /** Empty for the same origin as the page. */
  baseUrl?: string;
  fetch?: typeof fetch;
  /** The person's phone sets this after pairing. */
  deviceToken?: string;
  /** How long a live stream may stay silent before the client switches to polling. Default 3000. */
  streamWatchdogMs?: number;
}

export interface EventHandlers {
  onEvent: (e: ServerEvent) => void;
  onStatus?: (s: StreamStatus) => void;
}

/**
 * The API's own errors are {error:{code,message}}; Better Auth (sign-in, sign-up) answers {code?, message}
 * instead, and its rate limit adds X-Retry-After. Both keep their reason, so a screen can say what went wrong.
 */
function toApiError(res: Response, json: unknown): ApiError {
  const e = ErrorBodySchema.safeParse(json);
  if (e.success) return new ApiError(res.status, e.data.error.code, e.data.error.message);
  const b = (json && typeof json === 'object' ? json : {}) as { code?: unknown; message?: unknown };
  const code = typeof b.code === 'string' ? b.code.toLowerCase() : res.status === 429 ? 'rate_limited' : 'http_error';
  const wait = Number(res.headers.get('x-retry-after'));
  const message = res.status === 429
    ? `Too many tries. Wait ${wait > 0 ? `${Math.ceil(wait)} seconds` : 'a minute'} and try again.`
    : typeof b.message === 'string' && b.message ? b.message : `Request failed (${res.status})`;
  return new ApiError(res.status, code, message);
}

export function createClient(options: ClientOptions = {}) {
  const base = options.baseUrl ?? '';
  const doFetch = options.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  let deviceToken = options.deviceToken;

  const deviceHeaders = (): Record<string, string> => {
    if (!deviceToken) throw new ApiError(0, 'no_device_token', 'This phone is not paired yet.');
    return { authorization: `Bearer ${deviceToken}` };
  };

  async function send<S extends z.ZodType>(method: string, path: string, schema: S, opts: { body?: unknown; headers?: Record<string, string> } = {}): Promise<z.infer<S>> {
    const headers: Record<string, string> = { ...opts.headers };
    if (opts.body !== undefined) headers['content-type'] = 'application/json';
    const res = await doFetch(`${base}${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
    const text = await res.text();
    const json: unknown = text ? safeJson(text) : undefined;
    if (!res.ok) throw toApiError(res, json);
    return schema.parse(json);
  }

  /** A request whose body or answer is raw bytes (audio). Errors still come back as ApiError. */
  async function binary(method: string, path: string, headers: Record<string, string>, body?: Blob): Promise<Response> {
    const res = await doFetch(`${base}${path}`, { method, headers, body });
    if (!res.ok) throw toApiError(res, safeJson(await res.text()));
    return res;
  }

  const family = (method: string, path: string, schema: z.ZodType, body?: unknown) => send(method, path, schema, { body });
  const device = async (method: string, path: string, schema: z.ZodType, body?: unknown) => send(method, path, schema, { body, headers: deviceHeaders() });
  const Ok = z.object({ ok: z.literal(true) }).strict();
  const g = (id: string) => `/api/care/groups/${encodeURIComponent(id)}`;

  /** Live events: a stream when one gets through, long polling when something holds the stream back. */
  function stream(url: string, headers: Record<string, string>, h: EventHandlers, pollPath: string): () => void {
    const ctl = new AbortController();
    void live({
      url: `${base}${url}`,
      fetch: doFetch,
      headers,
      signal: ctl.signal,
      onEvent: h.onEvent,
      onStatus: h.onStatus,
      firstEventMs: options.streamWatchdogMs,
      pollUrl: (after, waitMs) => `${base}${pollPath}${after === undefined ? '' : `?after=${after}&wait=${waitMs}`}`,
    });
    return () => ctl.abort();
  }

  return {
    health: () => send('GET', '/api/health', HealthSchema),

    /** Sign-in is Better Auth's own endpoint. The response body is not part of our contract. */
    auth: {
      signUp: (v: { name: string; email: string; password: string }) => send('POST', '/api/auth/sign-up/email', z.unknown(), { body: v }).then(() => undefined),
      signIn: (v: { email: string; password: string }) => send('POST', '/api/auth/sign-in/email', z.unknown(), { body: v }).then(() => undefined),
      signOut: () => send('POST', '/api/auth/sign-out', z.unknown(), { body: {} }).then(() => undefined),
      session: () => send('GET', '/api/auth/get-session', z.unknown()),
      /** Other sessions are signed out too, so a changed password locks out whoever had the old one. */
      changePassword: (v: { currentPassword: string; newPassword: string }) => send('POST', '/api/auth/change-password', z.unknown(), { body: { ...v, revokeOtherSessions: true } }).then(() => undefined),
      /** Deletes the account. A care group only this account belongs to is deleted with it. */
      deleteAccount: (password: string) => send('POST', '/api/auth/delete-user', z.unknown(), { body: { password } }).then(() => undefined),
    },

    /** Signed-in sessions of this family member (ours, not Better Auth's list: that one sends every session's token to the browser). */
    sessions: {
      list: () => send('GET', '/api/care/sessions', SessionListSchema) as Promise<z.infer<typeof SessionListSchema>>,
      end: (sessionId: string) => send('DELETE', `/api/care/sessions/${encodeURIComponent(sessionId)}`, Ok),
      endOthers: () => send('DELETE', '/api/care/sessions', Ok),
    },

    /**
     * People in a care group, through Better Auth's organization plugin (the group id is the organization id).
     * Only an owner can invite, change roles and remove; anyone can leave, except the only owner.
     */
    people: {
      members: (groupId: string) => send('GET', `/api/auth/organization/list-members?organizationId=${encodeURIComponent(groupId)}`, MemberListSchema),
      invitations: (groupId: string) => send('GET', `/api/auth/organization/list-invitations?organizationId=${encodeURIComponent(groupId)}`, z.array(InvitationSchema)),
      invite: (groupId: string, v: { email: string; role: 'member' | 'viewer' }) => send('POST', '/api/auth/organization/invite-member', InvitationSchema, { body: { ...v, organizationId: groupId } }),
      cancelInvite: (invitationId: string) => send('POST', '/api/auth/organization/cancel-invitation', z.unknown(), { body: { invitationId } }).then(() => undefined),
      /** The invitation a link points to; only its recipient, signed in, can read it. */
      invitation: (invitationId: string) => send('GET', `/api/auth/organization/get-invitation?id=${encodeURIComponent(invitationId)}`, InvitationSchema),
      accept: (invitationId: string) => send('POST', '/api/auth/organization/accept-invitation', z.unknown(), { body: { invitationId } }).then(() => undefined),
      decline: (invitationId: string) => send('POST', '/api/auth/organization/reject-invitation', z.unknown(), { body: { invitationId } }).then(() => undefined),
      setRole: (groupId: string, memberId: string, role: 'owner' | 'member' | 'viewer') => send('POST', '/api/auth/organization/update-member-role', z.unknown(), { body: { memberId, role, organizationId: groupId } }).then(() => undefined),
      remove: (groupId: string, memberId: string) => send('POST', '/api/auth/organization/remove-member', z.unknown(), { body: { memberIdOrEmail: memberId, organizationId: groupId } }).then(() => undefined),
      leave: (groupId: string) => send('POST', '/api/auth/organization/leave', z.unknown(), { body: { organizationId: groupId } }).then(() => undefined),
      /** Deletes the care group and everything in it (medicines, doses, alerts, phones, recordings). Owner only. */
      deleteGroup: (groupId: string) => send('POST', '/api/auth/organization/delete', z.unknown(), { body: { organizationId: groupId } }).then(() => undefined),
    },

    family: {
      me: () => family('GET', '/api/care/me', MeSchema) as Promise<z.infer<typeof MeSchema>>,
      createGroup: (v: CreateGroup) => family('POST', '/api/care/groups', GroupSchema, v) as Promise<z.infer<typeof GroupSchema>>,
      group: (id: string) => family('GET', g(id), GroupSchema) as Promise<z.infer<typeof GroupSchema>>,
      updateGroup: (id: string, v: UpdateGroup) => family('PATCH', g(id), GroupSchema, v) as Promise<z.infer<typeof GroupSchema>>,
      addMedicine: (id: string, v: MedicineInput) => family('POST', `${g(id)}/medicines`, MedicineSchema, v) as Promise<z.infer<typeof MedicineSchema>>,
      removeMedicine: (id: string, medicineId: string) => family('DELETE', `${g(id)}/medicines/${encodeURIComponent(medicineId)}`, Ok),
      createPairingCode: (id: string) => family('POST', `${g(id)}/pairing-codes`, PairingCodeSchema) as Promise<z.infer<typeof PairingCodeSchema>>,
      revokeDevice: (id: string, deviceId: string) => family('DELETE', `${g(id)}/devices/${encodeURIComponent(deviceId)}`, Ok),
      doses: (id: string, since?: number) => family('GET', `${g(id)}/doses${since ? `?since=${since}` : ''}`, DoseListSchema) as Promise<z.infer<typeof DoseListSchema>>,
      alerts: (id: string) => family('GET', `${g(id)}/alerts`, AlertListSchema) as Promise<z.infer<typeof AlertListSchema>>,
      messages: (id: string) => family('GET', `${g(id)}/messages`, MessageListSchema) as Promise<z.infer<typeof MessageListSchema>>,
      sendMessage: (id: string, text: string) => family('POST', `${g(id)}/messages`, MessageSchema, { text }) as Promise<z.infer<typeof MessageSchema>>,
      markMessagesRead: (id: string) => family('POST', `${g(id)}/messages/read`, Ok),
      reminders: (id: string) => family('GET', `${g(id)}/reminders`, ReminderListSchema) as Promise<z.infer<typeof ReminderListSchema>>,
      addReminder: (id: string, v: ReminderInput) => family('POST', `${g(id)}/reminders`, ReminderSchema, v) as Promise<z.infer<typeof ReminderSchema>>,
      removeReminder: (id: string, reminderId: string) => family('DELETE', `${g(id)}/reminders/${encodeURIComponent(reminderId)}`, Ok),
      acknowledge: (id: string, alertId: string) => family('POST', `${g(id)}/alerts/${encodeURIComponent(alertId)}/ack`, AlertSchema) as Promise<z.infer<typeof AlertSchema>>,
      /** Returns a function that closes the stream. Reconnects by itself. */
      events: (id: string, h: EventHandlers) => stream(`${g(id)}/events`, {}, h, `${g(id)}/poll`),

      /** Custom voice. The sentences Kaabil will say for this person, and which already have a recording. */
      voice: (id: string) => family('GET', `${g(id)}/voice`, VoiceOverviewSchema) as Promise<z.infer<typeof VoiceOverviewSchema>>,
      /** Upload a recording of one sentence. `consent` must be true: the recorder agrees it is stored and played to the person. */
      uploadClip: (id: string, textHash: string, audio: Blob, consent: boolean) =>
        binary('PUT', `${g(id)}/voice/${encodeURIComponent(textHash)}`, { 'content-type': audio.type, ...(consent ? { 'x-voice-consent': 'yes' } : {}) }, audio).then(() => undefined),
      deleteClip: (id: string, textHash: string) => family('DELETE', `${g(id)}/voice/${encodeURIComponent(textHash)}`, Ok),
      deleteAllClips: (id: string) => family('DELETE', `${g(id)}/voice`, Ok),

      /** Calls: send a signalling message to the person's phone, and ask which servers to use to connect. */
      sendCallSignal: (id: string, signal: CallSignal) => family('POST', `${g(id)}/call`, Ok, signal),
      iceServers: (id: string) => family('GET', `${g(id)}/ice`, IceServersSchema) as Promise<z.infer<typeof IceServersSchema>>,
      /** The Sarvam voice agent phones the person now about one dose. The number is passed on, not stored. */
      agentCall: (id: string, medicineId: string, time: string, phoneNumber: string) =>
        family('POST', `${g(id)}/agent-call`, AgentCallResultSchema, { medicineId, time, phoneNumber }) as Promise<z.infer<typeof AgentCallResultSchema>>,
      clipAudio: (id: string, textHash: string) => binary('GET', `${g(id)}/voice/${encodeURIComponent(textHash)}/audio`, {}).then((r) => r.blob()),
    },

    device: {
      /** After pairing, the token is kept in the client and returned so the app can store it. */
      pair: async (code: string, deviceName: string) => {
        const r = await send('POST', '/api/device/pair', PairResponseSchema, { body: { code, deviceName } });
        deviceToken = r.deviceToken;
        return r;
      },
      setToken: (t: string | undefined) => {
        deviceToken = t;
      },
      plan: () => device('GET', '/api/device/plan', PlanSchema) as Promise<z.infer<typeof PlanSchema>>,
      postDose: (v: DoseInput) => device('POST', '/api/device/doses', DoseSchema, v) as Promise<z.infer<typeof DoseSchema>>,
      postAlert: (v: AlertInput) => device('POST', '/api/device/alerts', AlertResultSchema, v) as Promise<z.infer<typeof AlertResultSchema>>,
      messages: () => device('GET', '/api/device/messages', MessageListSchema) as Promise<z.infer<typeof MessageListSchema>>,
      sendMessage: (text: string) => device('POST', '/api/device/messages', MessageSchema, { text }) as Promise<z.infer<typeof MessageSchema>>,
      markMessagesRead: () => device('POST', '/api/device/messages/read', Ok, {}),
      reminders: () => device('GET', '/api/device/reminders', ReminderListSchema) as Promise<z.infer<typeof ReminderListSchema>>,
      /** The person's answer for one reminder: Done, or Not today. The family sees it live. */
      markReminder: (reminderId: string, v: ReminderMarkInput) => device('POST', `/api/device/reminders/${encodeURIComponent(reminderId)}/mark`, ReminderMarkSchema, v) as Promise<z.infer<typeof ReminderMarkSchema>>,
      /** The person adds a medicine to their own list; the family is told. */
      addMedicine: (v: MedicineInput) => device('POST', '/api/device/medicines', MedicineSchema, v) as Promise<z.infer<typeof MedicineSchema>>,
      events: (h: EventHandlers) => stream('/api/device/events', deviceHeaders(), h, '/api/device/poll'),
      /** The recordings the family made, to match against what this phone is about to say. */
      /** Calls: send a signalling message to the family, and ask which servers to use to connect. */
      sendCallSignal: (signal: CallSignal) => device('POST', '/api/device/call', Ok, signal),
      iceServers: () => device('GET', '/api/device/ice', IceServersSchema) as Promise<z.infer<typeof IceServersSchema>>,
      voiceClips: () => device('GET', '/api/device/voice', DeviceClipListSchema) as Promise<z.infer<typeof DeviceClipListSchema>>,
      clipAudio: async (textHash: string) => (await binary('GET', `/api/device/voice/${encodeURIComponent(textHash)}/audio`, deviceHeaders())).blob(),
    },

    voice: {
      status: () => send('GET', '/api/voice/status', VoiceStatusSchema, { headers: deviceToken ? deviceHeaders() : {} }),
      /**
       * Cloud speech to text for one short answer. The audio leaves the phone, so the caller must have asked the person
       * (or their family) first: `consented: true` says so, and the server refuses without it. Returns text only.
       */
      stt: async (audio: Blob, lang: string, opts: { consented: true }) => {
        void opts;
        const res = await doFetch(`${base}/api/device/stt?lang=${encodeURIComponent(lang)}`, { method: 'POST', headers: { 'content-type': audio.type || 'audio/webm', 'x-speech-consent': 'yes', ...(deviceToken ? deviceHeaders() : {}) }, body: audio });
        if (!res.ok) throw new ApiError(res.status, 'stt_failed', `Speech recognition failed (${res.status})`);
        return SttResultSchema.parse(await res.json());
      },
    },

    dev: {
      remindNow: (groupId: string, medicineId?: string) => send('POST', '/api/dev/remind-now', Ok, { body: { groupId, medicineId } }),
    },
  };
}

export type Client = ReturnType<typeof createClient>;

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
