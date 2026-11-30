/**
 * Configuration comes from environment variables. A secret may also be given as a file
 * (`NAME_FILE`), which is how the compose file passes the random secrets that its `init` service
 * writes on first start, so no secret ever sits in the repository or in an image.
 */
import { readFileSync } from 'node:fs';

export interface Config {
  port: number;
  /** The public origin of the app, for example http://localhost:8080. */
  baseUrl: string;
  /** Extra origins allowed to send cookie-authenticated requests (a tunnel, a LAN address). */
  trustedOrigins: string[];
  databaseUrl: string;
  authSecret: string;
  devConsole: boolean;
  /** Time zone in which medicine times such as 08:00 are read. */
  timeZone: string;
  /** How long after a slot time with no dose the server raises a missed-dose alert. */
  missedAfterMs: number;
  /** How often the server checks for missed doses. */
  sweepEveryMs: number;
  logLevel: string;
  /** A Cloudflare Realtime TURN key, so calls can connect through a relay when a direct path is blocked. Optional. */
  turn?: { keyId: string; apiToken: string };
  /** Cloud speech to text: which providers, in which order, with what limits. Optional: tests leave it out. */
  speech?: SpeechConfig;
  /** The Sarvam voice agent that phones the person. Off unless SARVAM_AGENT_TOOL_TOKEN is set. */
  agent?: AgentConfig;
}

/**
 * The Sarvam voice agent. `toolToken` lets the agent's tools in (and signs call references); the rest is only needed to place calls.
 * Without the calling settings the tools still answer, but "call now" says it is not set up.
 */
export interface AgentConfig {
  toolToken: string;
  apiKey?: string;
  orgId?: string;
  workspaceId?: string;
  appId: string;
  appVersion: number;
  connectionId?: string;
  agentNumber?: string;
}

export function readAgent(env: Env, read?: (p: string) => string): AgentConfig | undefined {
  const toolToken = readSecret(env, 'SARVAM_AGENT_TOOL_TOKEN', read);
  if (!toolToken) return undefined;
  if (toolToken.length < 32) throw new Error('SARVAM_AGENT_TOOL_TOKEN must be at least 32 characters (make one with: openssl rand -base64 32)');
  const opt = (name: string) => env[name]?.trim() || undefined;
  return {
    toolToken,
    apiKey: readSecret(env, 'SARVAM_AGENT_API_KEY', read),
    orgId: opt('SARVAM_AGENT_ORG_ID'),
    workspaceId: opt('SARVAM_AGENT_WORKSPACE_ID'),
    appId: opt('SARVAM_AGENT_APP_ID') ?? 'Conversatio-dc9bfa32-323c',
    appVersion: readNumber(env, 'SARVAM_AGENT_APP_VERSION', 3, 1, 100_000),
    connectionId: opt('SARVAM_AGENT_CONNECTION_ID'),
    agentNumber: opt('SARVAM_AGENT_PHONE_NUMBER'),
  };
}

/** The speech providers the server knows. A provider with no key (or address) is skipped. */
export const SPEECH_PROVIDERS = ['sarvam', 'custom', 'openai'] as const;
export type SpeechProvider = (typeof SPEECH_PROVIDERS)[number];

export interface SpeechConfig {
  /** Tried first to last. `openai` may only be last: it is the final fallback. */
  order: SpeechProvider[];
  sarvamKey?: string;
  openaiKey?: string;
  /** A speech service of our own: the server posts the audio to this address and expects `{ "text": "…" }` back. */
  customUrl?: string;
  customToken?: string;
  /** How long one provider gets before the next is tried. */
  timeoutMs: number;
  /** Cost guard: calls per paired phone per day, and for the whole server per day. */
  maxCallsPerDevicePerDay: number;
  maxCallsPerDay: number;
}

type Env = Record<string, string | undefined>;

export function readSecret(env: Env, name: string, read: (p: string) => string = (p) => readFileSync(p, 'utf8')): string | undefined {
  const direct = env[name];
  if (direct && direct.trim() !== '') return direct.trim();
  const file = env[`${name}_FILE`];
  if (file) return read(file).trim();
  return undefined;
}

function need(v: string | undefined, name: string): string {
  if (!v) throw new Error(`${name} is not set (give it directly or as ${name}_FILE)`);
  return v;
}

/**
 * A number from the environment. `Number('abc')` is NaN, and a NaN interval fires every millisecond, so a
 * typo in a setting must stop the server at start with a clear message, not run it in a broken state.
 */
export function readNumber(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name} must be a whole number from ${min} to ${max}, not "${raw.slice(0, 40)}"`);
  return n;
}

/** An origin is scheme, host and optional port, for example https://kaabil.example. A typo here does not fail loudly later: every sign-in just gets refused. */
export function readOrigin(name: string, value: string): string {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    throw new Error(`${name} must be a web address such as https://kaabil.example, not "${value.slice(0, 60)}"`);
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error(`${name} must start with http:// or https://, not "${value.slice(0, 60)}"`);
  return value;
}

/** A wrong time zone would make the missed-dose check fail every minute, quietly. */
export function readTimeZone(value: string): string {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
  } catch {
    throw new Error(`KAABIL_TZ is not a time zone: "${value.slice(0, 60)}" (use a name such as Asia/Kolkata)`);
  }
  return value;
}

/**
 * Speech settings. A wrong order stops the server at start: a typo here would otherwise send people's
 * voices to a provider nobody chose. OpenAI is the last resort by decision, so it must be last.
 */
export function readSpeech(env: Env, read?: (p: string) => string): SpeechConfig {
  const raw = (env.SPEECH_ORDER ?? 'sarvam,custom,openai').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const order: SpeechProvider[] = [];
  for (const name of raw) {
    if (!(SPEECH_PROVIDERS as readonly string[]).includes(name)) throw new Error(`SPEECH_ORDER has an unknown provider "${name.slice(0, 30)}" (use ${SPEECH_PROVIDERS.join(', ')})`);
    if (order.includes(name as SpeechProvider)) throw new Error(`SPEECH_ORDER lists "${name}" twice`);
    order.push(name as SpeechProvider);
  }
  if (order.includes('openai') && order[order.length - 1] !== 'openai') throw new Error('SPEECH_ORDER: openai may only be the last provider (it is the last resort)');
  const customUrl = env.SPEECH_CUSTOM_URL?.trim() || undefined;
  if (customUrl) {
    readOrigin('SPEECH_CUSTOM_URL', customUrl);
    // A person's voice must not cross the internet in the clear: plain http is only for this machine or the compose network (a name with no dots).
    const u = new URL(customUrl);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) || !u.hostname.includes('.');
    if (u.protocol === 'http:' && !local) throw new Error('SPEECH_CUSTOM_URL must use https unless the service runs on this machine or on the compose network');
  }
  return {
    order,
    sarvamKey: readSecret(env, 'SARVAM_API_KEY', read),
    openaiKey: readSecret(env, 'OPENAI_API_KEY', read),
    customUrl,
    customToken: readSecret(env, 'SPEECH_CUSTOM_TOKEN', read),
    timeoutMs: readNumber(env, 'SPEECH_TIMEOUT_MS', 8_000, 1_000, 60_000),
    maxCallsPerDevicePerDay: readNumber(env, 'SPEECH_MAX_CALLS_PER_DEVICE_PER_DAY', 200, 1, 100_000),
    maxCallsPerDay: readNumber(env, 'SPEECH_MAX_CALLS_PER_DAY', 2_000, 1, 1_000_000),
  };
}

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * When the app runs on this machine (BASE_URL is localhost, 127.0.0.1 or [::1]), the other two names are
 * the same app. Someone who opens http://127.0.0.1:8080 instead of http://localhost:8080 would otherwise
 * sign up fine and then be refused ("bad_origin") when creating the care group. Only loopback names are
 * added, so nothing outside this machine becomes trusted.
 */
export function loopbackAliases(baseUrl: string): string[] {
  const u = new URL(baseUrl);
  if (!LOOPBACK_HOSTS.includes(u.hostname)) return [];
  return LOOPBACK_HOSTS.filter((h) => h !== u.hostname).map((h) => `${u.protocol}//${h}${u.port ? `:${u.port}` : ''}`);
}

export function loadConfig(env: Env = process.env, read?: (p: string) => string): Config {
  const baseUrl = readOrigin('BASE_URL', (env.BASE_URL ?? 'http://localhost:8080').replace(/\/$/, ''));
  const dbPassword = readSecret(env, 'DB_PASSWORD', read);
  const databaseUrl =
    env.DATABASE_URL ??
    `postgres://${env.DB_USER ?? 'kaabil'}:${encodeURIComponent(need(dbPassword, 'DB_PASSWORD'))}@${env.DB_HOST ?? 'db'}:${env.DB_PORT ?? '5432'}/${env.DB_NAME ?? 'kaabil'}`;
  const turnToken = readSecret(env, 'CF_TURN_API_TOKEN', read);
  const agent = readAgent(env, read);
  const turn = env.CF_TURN_KEY_ID && turnToken ? { keyId: env.CF_TURN_KEY_ID, apiToken: turnToken } : undefined;
  return {
    port: readNumber(env, 'PORT', 3000, 1, 65535),
    baseUrl,
    trustedOrigins: [
      ...new Set([
        ...(env.TRUSTED_ORIGINS ?? '')
          .split(',')
          .map((s) => s.trim().replace(/\/$/, ''))
          .filter(Boolean)
          .map((s) => readOrigin('TRUSTED_ORIGINS', s)),
        ...loopbackAliases(baseUrl),
      ]),
    ],
    databaseUrl,
    authSecret: need(readSecret(env, 'AUTH_SECRET', read), 'AUTH_SECRET'),
    devConsole: env.KAABIL_DEV_CONSOLE === '1',
    timeZone: readTimeZone(env.KAABIL_TZ ?? 'Asia/Kolkata'),
    missedAfterMs: readNumber(env, 'MISSED_AFTER_MS', 22 * 60_000, 1_000, 24 * 60 * 60_000),
    sweepEveryMs: readNumber(env, 'SWEEP_EVERY_MS', 60_000, 1_000, 60 * 60_000),
    logLevel: env.LOG_LEVEL ?? 'info',
    ...(turn ? { turn } : {}),
    speech: readSpeech(env, read),
    ...(agent ? { agent } : {}),
  };
}

export function allowedOrigins(c: Pick<Config, 'baseUrl' | 'trustedOrigins'>): string[] {
  return [c.baseUrl, ...c.trustedOrigins];
}
