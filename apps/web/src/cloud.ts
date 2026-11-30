/**
 * The web app and the backend. Two links, each optional and independent:
 *
 *   family  a family member signed in (Better Auth cookie). The family screens show the care group
 *           kept on the server (medicines, doses, alerts), live, and edits go to the server.
 *   phone   this browser paired as the person's phone (device token). The dose conversation still
 *           runs here, as the API intends: the plan comes from the server, and every dose and alert
 *           the conversation records is sent to it.
 *
 * With neither, the app is the local demo it always was. One browser can hold both: then a dose
 * answered on the person screen reaches the family screen through the server.
 */
import { useSyncExternalStore } from 'react';
import { advance, initialState, type AppState, type LangCode, type ParsedMedicine } from '@kaabil/core';
import { ApiError, applyPlan, createClient, newSent, planToState, remindNow, unsent, type AlertDto, type DoseDto, type GroupDto, type Me, type MessageDto, type ReminderDto, type ReminderInput, type ReminderMarkDto, type ReminderMarkInput, type StreamStatus, type UpdateGroup } from '@kaabil/contract';
import { getState, subscribe, update } from './store';

const TOKEN_KEY = 'kaabil.web.device.v1';
const GROUP_KEY = 'kaabil.web.group.v1';

export interface Cloud {
  /** null: not signed in (or not checked yet). */
  me: Me | null;
  group: GroupDto | null;
  doses: DoseDto[];
  alerts: AlertDto[];
  /** The conversation between the family and the person, oldest first (server side; the demo keeps its own, see messages.ts). */
  messages: MessageDto[];
  /** The everyday reminders (a walk, water, an appointment) and the person's answers of the last three days (server side; the demo keeps its own, see reminders.ts). */
  reminders: ReminderDto[];
  reminderMarks: ReminderMarkDto[];
  live: StreamStatus | 'off';
  /** This browser is the person's phone for this group. */
  paired: string | null;
  phoneLive: StreamStatus | 'off';
  /** Doses and alerts the server has not confirmed yet. */
  waiting: number;
  error: string;
}

let cloud: Cloud = { me: null, group: null, doses: [], alerts: [], messages: [], reminders: [], reminderMarks: [], live: 'off', paired: null, phoneLive: 'off', waiting: 0, error: '' };
const listeners = new Set<() => void>();
const set = (patch: Partial<Cloud>) => {
  cloud = { ...cloud, ...patch };
  listeners.forEach((l) => l());
};
export const useCloud = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => cloud);
export const getCloud = () => cloud;

/** The live link in plain words (PR #33 UI-17). */
export const liveWords = (s: StreamStatus | 'off') =>
  ({ open: 'Up to date', connecting: 'Connecting…', reconnecting: 'Reconnecting…', closed: 'Not connected', off: 'Not connected' })[s];

export const client = createClient();

const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  put: (k: string, v: string | null) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } },
};

/** Is this browser the person's paired phone? Read at once, before the server answers, so her phone never opens on the landing page. */
export const isPairedDevice = (): boolean => !!store.get(TOKEN_KEY);

/** Plain words for the screen. The server's messages are written for people; the code only names them for logs. */
export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof TypeError ? 'Cannot reach the server.' : String(e));

/** Runs a call and shows its error on the screen instead of throwing. */
export async function attempt<T>(f: () => Promise<T>): Promise<T | undefined> {
  try {
    const r = await f();
    if (cloud.error) set({ error: '' });
    return r;
  } catch (e) {
    set({ error: errorText(e) });
    return undefined;
  }
}

// ---------------------------------------------------------------- family

let stopFamily: (() => void) | null = null;

export async function refreshMe(): Promise<void> {
  try {
    const me = await client.family.me();
    set({ me });
    const want = store.get(GROUP_KEY);
    const id = me.groups.find((g) => g.id === want)?.id ?? me.groups[0]?.id;
    if (id) await openGroup(id);
  } catch (e) {
    // 401 just means "not signed in"; anything else is worth showing.
    set({ me: null, group: null, doses: [], alerts: [], messages: [], reminders: [], reminderMarks: [], live: 'off', ...(e instanceof ApiError && e.status === 401 ? {} : { error: errorText(e) }) });
  }
}

export const signIn = (email: string, password: string) => attempt(async () => { await client.auth.signIn({ email, password }); await refreshMe(); });
export const signUp = (name: string, email: string, password: string) => attempt(async () => { await client.auth.signUp({ name, email, password }); await refreshMe(); });
export const signOut = () => attempt(async () => {
  await client.auth.signOut();
  stopFamily?.();
  stopFamily = null;
  set({ me: null, group: null, doses: [], alerts: [], messages: [], reminders: [], reminderMarks: [], live: 'off' });
});

export async function openGroup(id: string): Promise<void> {
  stopFamily?.();
  const [group, d, a, m, rem] = await Promise.all([client.family.group(id), client.family.doses(id), client.family.alerts(id), client.family.messages(id), client.family.reminders(id).catch(noReminders)]);
  store.put(GROUP_KEY, id);
  set({ group, doses: d.doses, alerts: a.alerts, messages: m.messages, reminders: rem.reminders, reminderMarks: rem.marks });
  stopFamily = client.family.events(id, {
    onStatus: (live) => set({ live }),
    onEvent: (e) => {
      if (e.type === 'dose' && !cloud.doses.some((x) => x.id === e.dose.id)) set({ doses: [e.dose, ...cloud.doses] });
      if (e.type === 'alert') set({ alerts: [e.alert, ...cloud.alerts.filter((x) => x.id !== e.alert.id)] });
      if (e.type === 'plan' || e.type === 'device') void client.family.group(id).then((group) => set({ group }));
      if (e.type === 'message') set({ messages: mergeMessage(cloud.messages, e.message) });
      if (e.type === 'reminder') void fetchReminders(() => client.family.reminders(id));
    },
  });
}

/** A new care group from what setup already holds on this browser: her name, address, language and medicines. */
export const createGroupFromLocal = () => attempt(async () => {
  const s = getState();
  // The group is named after the person, and no name is made up: ask for it first (PR #33 review, NEW-03).
  if (!s.person.name.trim()) throw new ApiError(0, 'name_needed', "Add the person's name first (in Settings, or run setup again), then make the care group.");
  const g = await client.family.createGroup({ personName: s.person.name.trim(), address: s.person.address, lang: s.lang, consent: s.consent });
  for (const m of s.medicines) await client.family.addMedicine(g.id, { name: m.name, strength: m.strength, times: m.times });
  store.put(GROUP_KEY, g.id); // refreshMe opens this one
  await refreshMe();
});

/** A server that does not know reminders yet (an older deployment) simply has none. */
const noReminders = () => ({ reminders: [] as ReminderDto[], marks: [] as ReminderMarkDto[] });

/**
 * A list fetched from the server is applied only if nothing newer happened while it was on its way (an answer saved, another fetch).
 * Without this, an older response that arrives late would overwrite a fresh answer, and a card the person just closed would come back.
 */
let reminderSeq = 0;
const fetchReminders = (get: () => Promise<{ reminders: ReminderDto[]; marks: ReminderMarkDto[] }>): Promise<void> => {
  const mine = ++reminderSeq;
  return get().then((r) => { if (mine === reminderSeq) set({ reminders: r.reminders, reminderMarks: r.marks }); }, () => {});
};

const gid = () => cloud.group?.id;
const reloadGroup = async () => { const id = gid(); if (id) set({ group: await client.family.group(id) }); };

export const acknowledgeAlert = (alertId: string) => attempt(async () => {
  const id = gid();
  if (!id) return;
  const a = await client.family.acknowledge(id, alertId);
  set({ alerts: cloud.alerts.map((x) => (x.id === a.id ? a : x)) });
});
export const addMedicine = (m: ParsedMedicine) => attempt(async () => { const id = gid(); if (id) { await client.family.addMedicine(id, m); await reloadGroup(); } });
/** The person adds a medicine on their own paired phone. The server saves it and tells the family; the new plan comes back on the live stream, and here at once. */
export const phoneAddMedicine = (m: ParsedMedicine) => attempt(async () => { await client.device.addMedicine(m); await connectPhone(false); });
/** A message that is already in the list is replaced (its read flag may have changed); a new one is added in time order. */
function mergeMessage(list: MessageDto[], m: MessageDto): MessageDto[] {
  const i = list.findIndex((x) => x.id === m.id);
  if (i >= 0) return list.map((x) => (x.id === m.id ? m : x));
  return [...list, m].sort((a, b) => a.at - b.at).slice(-200);
}

/** Send a message as the family (signed in, with a care group) or as the person (this browser is her paired phone). */
export const sendMessage = (side: 'family' | 'person', text: string) => attempt(async () => {
  if (side === 'family') {
    const id = gid();
    if (!id) return;
    const m = await client.family.sendMessage(id, text);
    set({ messages: mergeMessage(cloud.messages, m) });
  } else {
    const m = await client.device.sendMessage(text);
    set({ messages: mergeMessage(cloud.messages, m) });
  }
});

/** The reader has opened the conversation: the other side sees "seen". */
export const markMessagesRead = (side: 'family' | 'person') => attempt(async () => {
  if (side === 'family') {
    const id = gid();
    if (id) await client.family.markMessagesRead(id);
  } else {
    await client.device.markMessagesRead();
  }
  set({ messages: cloud.messages.map((m) => (m.from !== side ? { ...m, read: true } : m)) });
});

/** The family adds an everyday reminder; the phone is told and picks it up. */
export const addReminder = (v: ReminderInput) => attempt(async () => {
  const id = gid();
  if (!id) return;
  await client.family.addReminder(id, v);
  await fetchReminders(() => client.family.reminders(id));
});
export const removeReminder = (rid: string) => attempt(async () => {
  const id = gid();
  if (!id) return;
  await client.family.removeReminder(id, rid);
  reminderSeq++;
  set({ reminders: cloud.reminders.filter((x) => x.id !== rid), reminderMarks: cloud.reminderMarks.filter((x) => x.reminderId !== rid) });
});
/** The person answers a reminder on their paired phone: Done, or Not today. The family sees it live. */
export const markReminder = (rid: string, v: ReminderMarkInput) => attempt(async () => {
  const m = await client.device.markReminder(rid, v);
  reminderSeq++;
  set({ reminderMarks: [...cloud.reminderMarks.filter((x) => !(x.reminderId === m.reminderId && x.day === m.day && x.time === m.time)), m] });
});

export const removeMedicine = (mid: string) => attempt(async () => { const id = gid(); if (id) { await client.family.removeMedicine(id, mid); await reloadGroup(); } });
export const pairingCode = () => attempt(async () => { const id = gid(); return id ? client.family.createPairingCode(id) : undefined; });
/** Uses the dev console's "remind now" (on in local and test setups, off in real deployments). */
export const remindHerNow = () => attempt(async () => { const id = gid(); if (id) await client.dev.remindNow(id); });
export const revokeDevice = (did: string) => attempt(async () => { const id = gid(); if (id) { await client.family.revokeDevice(id, did); await reloadGroup(); } });

/** Typing in a name field sends one change after a short pause, not one per key. */
let patchTimer: ReturnType<typeof setTimeout> | undefined;
let pending: UpdateGroup = {};
export function updateGroup(patch: UpdateGroup): void {
  if (!cloud.group) return;
  set({ group: { ...cloud.group, ...patch } });
  pending = { ...pending, ...patch };
  clearTimeout(patchTimer);
  patchTimer = setTimeout(() => {
    const id = gid();
    const body = pending;
    pending = {};
    if (id && !(body.personName === '')) void attempt(async () => { await client.family.updateGroup(id, body); });
  }, 600);
}

/** The server's group in the shape the family screens draw: doses and alerts from the server, the clock now. */
export function familyView(c: Cloud): AppState | null {
  if (!c.group) return null;
  const g = c.group;
  return {
    ...initialState(Date.now()),
    lang: g.lang as LangCode,
    person: { name: g.personName, address: g.address },
    medicines: g.medicines,
    consent: g.consent,
    clockMs: Date.now(),
    // A missed-dose alert means she was reminded and did not answer.
    handled: c.alerts.filter((a) => a.kind === 'missed_dose' && a.slotId).map((a) => a.slotId!),
    doses: c.doses.map((d) => ({ slotId: d.slotId, medicineId: d.medicineId, atMs: d.atMs, via: d.via })),
    alerts: [...c.alerts].reverse().map((a) => ({
      id: a.id,
      kind: a.kind,
      ...(a.medicineId ? { medicineId: a.medicineId } : {}),
      ...(a.slotId ? { slotId: a.slotId } : {}),
      atMs: a.atMs,
      acknowledged: a.acknowledgedAt !== null,
      delivery: { inApp: 'delivered', push: 'not set up in this prototype' },
    })),
  };
}

// ---------------------------------------------------------------- phone

let stopPhone: (() => void) | null = null;
let ticker: ReturnType<typeof setInterval> | undefined;
let unsubscribe: (() => void) | null = null;
let sent = newSent();
const inflight = new Set<string>();
const tried = new Map<string, number>();

export const pairPhone = (code: string) => attempt(async () => {
  const r = await client.device.pair(code.replace(/\D/g, ''), 'Web phone');
  store.put(TOKEN_KEY, r.deviceToken);
  await connectPhone(true);
});

export function unpairPhone(): void {
  store.put(TOKEN_KEY, null);
  client.device.setToken(undefined);
  stopPhoneLink();
  set({ paired: null, phoneLive: 'off', waiting: 0, messages: [], reminders: [], reminderMarks: [] });
}

function stopPhoneLink() {
  stopPhone?.();
  stopPhone = null;
  unsubscribe?.();
  unsubscribe = null;
  clearInterval(ticker);
}

/** Load the plan and start listening. `fresh`: just paired, so the demo's local history is dropped. */
async function connectPhone(fresh: boolean): Promise<void> {
  const token = store.get(TOKEN_KEY);
  if (!token) return;
  client.device.setToken(token);
  stopPhoneLink();
  try {
    const plan = await client.device.plan();
    sent = newSent();
    update((s) => (fresh ? planToState(plan, Date.now()) : applyPlan({ ...s, clockMs: Math.max(s.clockMs, Date.now()) }, plan)));
    set({ paired: plan.groupId });
    void client.device.messages().then((m) => set({ messages: m.messages })).catch(() => {});
    void fetchReminders(() => client.device.reminders());
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) unpairPhone();
    set({ error: e instanceof ApiError && e.status === 401 ? 'This phone was removed by the family. Pair again with a new code.' : errorText(e) });
    return;
  }
  stopPhone = client.device.events({
    onStatus: (phoneLive) => set({ phoneLive }),
    onEvent: (e) => {
      if (e.type === 'message') set({ messages: mergeMessage(cloud.messages, e.message) });
      if (e.type === 'plan') void client.device.plan().then((p) => update((s) => applyPlan(s, p)));
      if (e.type === 'reminder') void fetchReminders(() => client.device.reminders());
      if (e.type === 'remind') {
        const r = remindNow(getState(), e.medicineId);
        if (r) update(() => advance(r.state, 0));
      }
    },
  });
  // A paired phone runs on the real clock, so reminders come at the real times.
  let last = Date.now();
  ticker = setInterval(() => {
    const now = Date.now();
    update((s) => advance(s, (now - last) / 60_000));
    last = now;
  }, 15_000);
  unsubscribe = subscribe(() => void flush());
  void flush();
}

/** Send what the conversation recorded. Marked sent only when the server answers; a refusal (4xx) is not retried, except "not paired" (401) and "too many tries" (429), which are retried. */
async function flush(): Promise<void> {
  const u = unsent(getState(), sent);
  const now = Date.now();
  const due = (k: string) => !inflight.has(k) && now - (tried.get(k) ?? 0) > 5000;
  const go = (k: string, mark: () => void, call: () => Promise<unknown>) => {
    inflight.add(k);
    tried.set(k, now);
    call()
      .then(mark, (e: unknown) => { if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) mark(); })
      .finally(() => {
        inflight.delete(k);
        const w = unsent(getState(), sent);
        set({ waiting: w.doses.length + w.alerts.length });
      });
  };
  for (const d of u.doses) if (due(`d:${d.key}`)) go(`d:${d.key}`, () => sent.doses.add(d.key), () => client.device.postDose(d.body));
  for (const a of u.alerts) if (due(`a:${a.key}`)) go(`a:${a.key}`, () => sent.alerts.add(a.key), () => client.device.postAlert(a.body));
  set({ waiting: u.doses.length + u.alerts.length });
}

/** On page load: pick up a session and a pairing kept from last time. */
export function startCloud(): void {
  void refreshMe();
  void connectPhone(false);
}
