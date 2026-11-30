/**
 * The shapes that cross the wire between the web app (or any client) and the API.
 * The server validates every request body against these, and the client validates every
 * response, so a drift between the two shows up as an error instead of a silent bug.
 * Every object is strict: an unknown field is rejected.
 */
import { z } from 'zod';
import { isLangCode, MESSAGE_KEYS, REMINDER_KINDS, type LangCode } from '@kaabil/core';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const LangSchema = z
  .custom<LangCode>((v) => typeof v === 'string' && isLangCode(v), 'unknown language')
  .meta({ type: 'string', description: 'A registered language code, for example te (Telugu) or en (English)' });
export const TimeOfDaySchema = z.string().regex(HHMM, 'use HH:MM');
export const ConsentSchema = z.object({ missedDose: z.boolean(), emergency: z.boolean() }).strict();
export const MessageKeySchema = z.enum(MESSAGE_KEYS);
/** What a phone may raise through POST /api/device/alerts. */
export const PhoneAlertKindSchema = z.enum(['missed_dose', 'double_dose', 'emergency']);
/** Every kind a family member can see: the three a phone raises, and `medicine_added`, which only the server raises (when the person adds a medicine). */
export const AlertKindSchema = z.enum(['missed_dose', 'double_dose', 'emergency', 'medicine_added']);
export type AlertKindDto = z.infer<typeof AlertKindSchema>;
export const ViaSchema = z.enum(['voice', 'button']);

export const MedicineSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1).max(80),
    strength: z.string().max(20),
    times: z.array(TimeOfDaySchema).min(1).max(6),
  })
  .strict();
export type MedicineDto = z.infer<typeof MedicineSchema>;

/** Add a medicine either as the typed line the family writes ("Metformin 500, 1-0-1") or as fields. */
export const MedicineInputSchema = z.union([
  z.object({ line: z.string().min(1).max(120) }).strict(),
  z
    .object({
      name: z.string().min(1).max(80),
      strength: z.string().max(20),
      times: z.array(TimeOfDaySchema).min(1).max(6),
    })
    .strict(),
]);
export type MedicineInput = z.infer<typeof MedicineInputSchema>;

export const PersonSchema = z.object({ name: z.string().min(1).max(60), address: z.string().max(40) }).strict();

export const CreateGroupSchema = z
  .object({ personName: z.string().min(1).max(60), address: z.string().max(40), lang: LangSchema, consent: ConsentSchema })
  .strict();
export type CreateGroup = z.infer<typeof CreateGroupSchema>;

export const UpdateGroupSchema = z
  .object({ personName: z.string().min(1).max(60), address: z.string().max(40), lang: LangSchema, consent: ConsentSchema })
  .partial()
  .strict();
export type UpdateGroup = z.infer<typeof UpdateGroupSchema>;

export const DeviceSchema = z
  .object({ id: z.string(), name: z.string(), createdAt: z.number(), lastSeenAt: z.number().nullable() })
  .strict();
export type DeviceDto = z.infer<typeof DeviceSchema>;

export const RoleSchema = z.enum(['owner', 'member', 'viewer']);

export const GroupSchema = z
  .object({
    id: z.string(),
    personName: z.string(),
    address: z.string(),
    lang: LangSchema,
    consent: ConsentSchema,
    medicines: z.array(MedicineSchema),
    devices: z.array(DeviceSchema),
    role: RoleSchema,
  })
  .strict();
export type GroupDto = z.infer<typeof GroupSchema>;

export const MeSchema = z
  .object({
    user: z.object({ id: z.string(), name: z.string(), email: z.string() }).strict(),
    groups: z.array(z.object({ id: z.string(), personName: z.string(), role: RoleSchema }).strict()),
  })
  .strict();
export type Me = z.infer<typeof MeSchema>;

/** A family member's signed-in session. The session's secret token never leaves the server. */
export const SessionInfoSchema = z
  .object({ id: z.string(), createdAt: z.number(), lastUsedAt: z.number(), expiresAt: z.number(), device: z.string(), current: z.boolean() })
  .strict();
export const SessionListSchema = z.object({ sessions: z.array(SessionInfoSchema) }).strict();
export type SessionInfo = z.infer<typeof SessionInfoSchema>;

// ---- Better Auth's own answers (organization plugin). Not our shapes, so unknown fields are dropped, not refused.
const BaTime = z.union([z.string(), z.number()]).transform((v) => new Date(v).getTime());
/** The roles a family member can be given (docs/fsd/09). */
export const InviteRoleSchema = z.enum(['member', 'viewer']);
export const MemberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  role: z.string(),
  createdAt: BaTime,
  user: z.object({ name: z.string(), email: z.string() }),
});
export const MemberListSchema = z.object({ members: z.array(MemberSchema) });
export const InvitationSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  email: z.string(),
  role: z.string().nullable(),
  status: z.string(),
  expiresAt: BaTime,
  organizationName: z.string().optional(),
  inviterEmail: z.string().optional(),
});
export type Member = z.infer<typeof MemberSchema>;
export type Invitation = z.infer<typeof InvitationSchema>;

export const PairingCodeSchema = z.object({ code: z.string().regex(/^\d{8}$/), expiresAt: z.number() }).strict();
export type PairingCode = z.infer<typeof PairingCodeSchema>;

export const PairRequestSchema = z.object({ code: z.string().regex(/^\d{8}$/), deviceName: z.string().min(1).max(40) }).strict();
export const PairResponseSchema = z.object({ deviceToken: z.string().min(32), groupId: z.string() }).strict();
export type PairResponse = z.infer<typeof PairResponseSchema>;

/** What the person's phone needs to run the dose dialogue. Server medicine ids are used in slot ids. */
export const PlanSchema = z
  .object({
    groupId: z.string(),
    person: PersonSchema,
    lang: LangSchema,
    consent: ConsentSchema,
    medicines: z.array(MedicineSchema),
  })
  .strict();
export type Plan = z.infer<typeof PlanSchema>;

export const DoseInputSchema = z
  .object({ slotId: z.string().min(3).max(120), medicineId: z.string().min(1), atMs: z.number().int().positive(), via: ViaSchema })
  .strict();
export type DoseInput = z.infer<typeof DoseInputSchema>;

export const DoseSchema = DoseInputSchema.extend({ id: z.string(), createdAt: z.number() }).strict();
export type DoseDto = z.infer<typeof DoseSchema>;

export const AlertInputSchema = z
  .object({ kind: PhoneAlertKindSchema, slotId: z.string().max(120).optional(), medicineId: z.string().optional(), atMs: z.number().int().positive() })
  .strict();
export type AlertInput = z.infer<typeof AlertInputSchema>;

export const AlertSchema = z
  .object({
    id: z.string(),
    kind: AlertKindSchema,
    slotId: z.string().optional(),
    medicineId: z.string().optional(),
    atMs: z.number(),
    acknowledgedAt: z.number().nullable(),
    delivery: z.object({ inApp: z.enum(['delivered', 'failed']), push: z.literal('not set up in this prototype') }).strict(),
  })
  .strict();
export type AlertDto = z.infer<typeof AlertSchema>;

/** The result of posting an alert: the alert, or the reason none was created. */
export const AlertResultSchema = z.union([
  z.object({ created: z.literal(true), alert: AlertSchema }).strict(),
  z.object({ created: z.literal(false), reason: z.enum(['no_consent', 'duplicate']), alert: AlertSchema.optional() }).strict(),
]);
export type AlertResult = z.infer<typeof AlertResultSchema>;

export const DoseListSchema = z.object({ doses: z.array(DoseSchema) }).strict();
export const AlertListSchema = z.object({ alerts: z.array(AlertSchema) }).strict();

/**
 * The messages two phones send each other to set up a call (signalling). The server checks every one against
 * this schema before passing it on, and again the receiving phone checks it. The shapes and limits match
 * `parseSignal` in @kaabil/core, which a test keeps in step.
 */
const CallIdSchema = z.string().regex(/^[A-Za-z0-9-]{8,64}$/);
const CallRoleSchema = z.enum(['person', 'family']);
const SdpSchema = z.string().min(1).max(20_000);
const IceCandidateSchema = z
  .object({ candidate: z.string().max(2000), sdpMid: z.string().max(64).nullable(), sdpMLineIndex: z.number().int().min(0).max(63).nullable() })
  .strict();

export const CallSignalSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ring'), callId: CallIdSchema, from: CallRoleSchema, withVideo: z.boolean() }).strict(),
  z.object({ kind: z.literal('accept'), callId: CallIdSchema, from: CallRoleSchema }).strict(),
  z.object({ kind: z.literal('decline'), callId: CallIdSchema, from: CallRoleSchema, reason: z.enum(['declined', 'busy']) }).strict(),
  z.object({ kind: z.literal('offer'), callId: CallIdSchema, from: CallRoleSchema, sdp: SdpSchema }).strict(),
  z.object({ kind: z.literal('answer'), callId: CallIdSchema, from: CallRoleSchema, sdp: SdpSchema }).strict(),
  z.object({ kind: z.literal('ice'), callId: CallIdSchema, from: CallRoleSchema, candidate: IceCandidateSchema.nullable() }).strict(),
  z.object({ kind: z.literal('hangup'), callId: CallIdSchema, from: CallRoleSchema }).strict(),
]);
export type CallSignal = z.infer<typeof CallSignalSchema>;

/** The servers a phone uses to find a path to the other phone: a public STUN server, and a relay (TURN) when one is configured. */
export const IceServersSchema = z
  .object({
    iceServers: z.array(
      z
        .object({ urls: z.array(z.string().max(200)).min(1).max(12), username: z.string().max(500).optional(), credential: z.string().max(500).optional() })
        .strict(),
    ),
  })
  .strict();
export type IceServers = z.infer<typeof IceServersSchema>;

/** One message between the family and the person. `read` is true once the OTHER side has opened it. */
export const MessageSchema = z
  .object({ id: z.string(), from: z.enum(['family', 'person']), by: z.string().max(80), text: z.string().min(1).max(300), at: z.number(), read: z.boolean() })
  .strict();
export type MessageDto = z.infer<typeof MessageSchema>;
export const MessageInputSchema = z.object({ text: z.string().trim().min(1).max(300) }).strict();
export type MessageInput = z.infer<typeof MessageInputSchema>;
export const MessageListSchema = z.object({ messages: z.array(MessageSchema) }).strict();

/**
 * The Sarvam voice agent. The family asks it to phone the person now about one dose; the number is passed on to Sarvam and not kept.
 * Its tools send short notes the family reads in the conversation (at most 280 characters, so the label still fits a message).
 */
export const AgentCallInputSchema = z
  .object({ medicineId: z.string().min(1), time: TimeOfDaySchema, phoneNumber: z.string().regex(/^\+[1-9]\d{7,14}$/, 'a phone number with its country code, such as +91…') })
  .strict();
export const AgentCallResultSchema = z.object({ attemptId: z.string() }).strict();
const AgentNote = z.string().trim().min(1).max(280);
export const AgentCheckinSchema = z.object({ note: AgentNote }).strict();
export const AgentNotifySchema = z.object({ reason: z.enum(['emergency', 'missed_dose', 'unwell', 'scam_alert']), note: AgentNote.optional() }).strict();
export const AgentMessageSchema = MessageInputSchema;
export const AgentTodaySchema = z
  .object({
    thisDoseTaken: z.boolean(),
    medicines: z.array(z.object({ name: z.string(), strength: z.string(), times: z.array(z.string()), takenAt: z.array(z.string()) }).strict()),
    reminders: z.array(z.object({ title: z.string(), times: z.array(z.string()), note: z.string() }).strict()),
  })
  .strict();
export const AgentFamilyMessagesSchema = z.object({ messages: z.array(z.object({ by: z.string(), text: z.string() }).strict()) }).strict();
export const AgentToolResultSchema = z
  .object({
    status: z.enum(['recorded', 'already_recorded', 'snoozed', 'not_snoozed', 'logged', 'family_notified', 'not_sent', 'message_sent']),
    nextInMinutes: z.number().optional(),
    reason: z.string().optional(),
  })
  .strict();

/** Everyday reminders: a walk, water, a meal, an appointment, a bill. No confirm step and no alert. `date` is null for every day. */
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const ReminderKindSchema = z.enum(REMINDER_KINDS);
export const ReminderSchema = z
  .object({ id: z.string(), title: z.string().min(1).max(60), kind: ReminderKindSchema, times: z.array(TimeOfDaySchema).min(1).max(6), date: z.string().regex(DAY).nullable(), note: z.string().max(120) })
  .strict();
export type ReminderDto = z.infer<typeof ReminderSchema>;
export const ReminderInputSchema = z
  .object({
    title: z.string().trim().min(1).max(60),
    kind: ReminderKindSchema,
    times: z.array(TimeOfDaySchema).min(1).max(6),
    date: z.string().regex(DAY).nullable().optional(),
    note: z.string().trim().max(120).optional(),
  })
  .strict();
export type ReminderInput = z.infer<typeof ReminderInputSchema>;
/** The person's answer for one reminder at one time on one local day. */
export const ReminderMarkSchema = z
  .object({ reminderId: z.string(), day: z.string().regex(DAY), time: TimeOfDaySchema, status: z.enum(['done', 'skipped']), at: z.number() })
  .strict();
export type ReminderMarkDto = z.infer<typeof ReminderMarkSchema>;
export const ReminderMarkInputSchema = z.object({ day: z.string().regex(DAY), time: TimeOfDaySchema, status: z.enum(['done', 'skipped']) }).strict();
export type ReminderMarkInput = z.infer<typeof ReminderMarkInputSchema>;
/** The reminders and the answers of the last three days (the screens show today's). */
export const ReminderListSchema = z.object({ reminders: z.array(ReminderSchema), marks: z.array(ReminderMarkSchema) }).strict();

/** Live events. Family streams get dose, alert, plan, device, voice, message, reminder, call and ping; device streams get plan, remind, voice, message, reminder, call and ping. */
export const EventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('dose'), dose: DoseSchema }).strict(),
  z.object({ type: z.literal('alert'), alert: AlertSchema }).strict(),
  z.object({ type: z.literal('plan'), at: z.number() }).strict(),
  z.object({ type: z.literal('device'), device: DeviceSchema.nullable(), removedId: z.string().optional() }).strict(),
  z.object({ type: z.literal('remind'), medicineId: z.string().optional(), at: z.number() }).strict(),
  z.object({ type: z.literal('voice'), at: z.number() }).strict(),
  z.object({ type: z.literal('message'), message: MessageSchema }).strict(),
  z.object({ type: z.literal('reminder'), at: z.number() }).strict(),
  z.object({ type: z.literal('call'), signal: CallSignalSchema }).strict(),
  z.object({ type: z.literal('ping'), at: z.number() }).strict(),
]);
export type ServerEvent = z.infer<typeof EventSchema>;

/** Long polling, for clients behind a proxy that holds live streams back. `last` is where to continue from. */
export const PollResultSchema = z.object({ events: z.array(z.object({ id: z.number().int().nonnegative(), event: EventSchema }).strict()), last: z.number().int().nonnegative() }).strict();
export type PollResult = z.infer<typeof PollResultSchema>;

export const RemindNowSchema = z.object({ groupId: z.string(), medicineId: z.string().optional() }).strict();

/** The cloud speech providers the server can use, in the order it tries them. OpenAI is only ever the last resort. */
export const SpeechProviderSchema = z.enum(['sarvam', 'custom', 'openai']);
export type SpeechProviderName = z.infer<typeof SpeechProviderSchema>;

export const VoiceStatusSchema = z
  .object({
    stt: z.enum(['ready', 'key not set']),
    tts: z.enum(['ready', 'key not set']),
    /** Names of the speech providers that are set up, in the order they are tried. Never a key. */
    providers: z.array(SpeechProviderSchema).optional(),
  })
  .strict();
export type VoiceStatus = z.infer<typeof VoiceStatusSchema>;

/** What the speech route returns: text only. The word rules decide what it means. */
export const SttResultSchema = z.object({ text: z.string(), provider: SpeechProviderSchema }).strict();
/** Speech out is only ever one of the fixed messages, so the server can never speak free text. */
export const TtsRequestSchema = z
  .object({ key: MessageKeySchema, lang: LangSchema, vars: z.object({ address: z.string().max(40), name: z.string().max(80), strength: z.string().max(20) }).partial().strict() })
  .strict();

/**
 * Custom voice: a family member records their own voice reading one of Kaabil's fixed sentences.
 * The person's phone plays the recording instead of the synthetic voice, only for that exact sentence.
 */
export const VOICE_MAX_BYTES = 1_500_000;
export const VOICE_MAX_SECONDS = 15;
export const VOICE_CONTENT_TYPES = ['audio/wav', 'audio/x-wav', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'] as const;

const TextHashSchema = z.string().regex(/^[0-9a-f]{16}$/);

export const VoiceSentenceSchema = z
  .object({
    key: MessageKeySchema,
    lang: LangSchema,
    text: z.string(),
    textHash: TextHashSchema,
    medicineName: z.string().optional(),
    clip: z.object({ contentType: z.string(), size: z.number(), createdAt: z.number() }).strict().nullable(),
  })
  .strict();
export type VoiceSentence = z.infer<typeof VoiceSentenceSchema>;

export const VoiceOverviewSchema = z
  .object({ sentences: z.array(VoiceSentenceSchema), maxBytes: z.number(), maxSeconds: z.number() })
  .strict();
export type VoiceOverview = z.infer<typeof VoiceOverviewSchema>;

/** What the person's phone needs to find a recording: the sentence, to match against what it is about to say. */
export const DeviceClipSchema = z.object({ lang: LangSchema, text: z.string(), textHash: TextHashSchema, contentType: z.string(), size: z.number() }).strict();
export const DeviceClipListSchema = z.object({ clips: z.array(DeviceClipSchema) }).strict();
export type DeviceClip = z.infer<typeof DeviceClipSchema>;

export const HealthSchema = z.object({ ok: z.literal(true), version: z.string() }).strict();

export const ErrorBodySchema = z.object({ error: z.object({ code: z.string(), message: z.string() }).strict() }).strict();
export type ErrorBody = z.infer<typeof ErrorBodySchema>;
