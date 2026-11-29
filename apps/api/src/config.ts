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
  };
}

export function allowedOrigins(c: Pick<Config, 'baseUrl' | 'trustedOrigins'>): string[] {
  return [c.baseUrl, ...c.trustedOrigins];
}
