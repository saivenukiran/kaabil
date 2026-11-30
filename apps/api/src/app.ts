/** Builds the Hono application from its dependencies, so tests can run the whole thing against an in-process database. */
import { Hono, type Context } from 'hono';
import { sql } from 'drizzle-orm';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import type { Logger } from 'pino';
import { VOICE_MAX_BYTES } from '@kaabil/contract';
import { body, onError } from './http';
import { agentRoutes } from './routes/agent';
import { careRoutes } from './routes/care';
import { devRoutes } from './routes/dev';
import { deviceRoutes } from './routes/device';
import { createSpeech } from './routes/voice';
import type { Deps } from './types';

export const VERSION = '0.1.0';

/** How long the health check waits for the database before it says the database is not answering. */
export const HEALTH_DB_TIMEOUT_MS = 2_000;

/** True when the database answers a trivial question in time. */
export async function databaseAnswers(d: Deps, ms = HEALTH_DB_TIMEOUT_MS): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([d.db.execute(sql`select 1`), new Promise((_, no) => (timer = setTimeout(() => no(new Error('timed out')), ms)))]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function createApp(d: Deps) {
  const app = new Hono<{ Variables: { log: Logger } }>();

  app.use('*', async (c, next) => {
    c.set('log', d.log);
    const t = Date.now();
    await next();
    // Method, path and status only: never a body, a name or a transcript.
    d.log.info({ method: c.req.method, path: c.req.path, status: c.res.status, ms: Date.now() - t }, 'request');
  });

  // The JSON API gets the strictest policy. The test console at /dev sets its own headers.
  app.use(
    '/api/*',
    secureHeaders({
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      referrerPolicy: 'no-referrer',
      xFrameOptions: 'DENY',
      crossOriginResourcePolicy: 'same-origin',
      // HSTS only makes sense once the app is served over HTTPS; over plain HTTP it is ignored noise.
      strictTransportSecurity: d.config.baseUrl.startsWith('https://') ? 'max-age=31536000; includeSubDomains' : false,
    }),
  );
  // JSON bodies are small. Audio for speech recognition has its own, larger limit on its own route.
  const tooBig = (c: Context) => c.json(body('too_large', 'That is too big'), 413);
  const jsonLimit = bodyLimit({ maxSize: 64 * 1024, onError: tooBig });
  const clipLimit = bodyLimit({ maxSize: VOICE_MAX_BYTES, onError: tooBig });
  // Only a recording upload may be large.
  app.use('/api/care/*', (c, next) => (c.req.method === 'PUT' && /\/voice\/[^/]+$/.test(c.req.path) ? clipLimit(c, next) : jsonLimit(c, next)));
  // The phone's routes carry small JSON, except one short spoken answer for speech to text: as large as a recording, nothing more.
  app.use('/api/device/*', (c, next) => (c.req.method === 'POST' && c.req.path === '/api/device/stt' ? clipLimit(c, next) : jsonLimit(c, next)));
  // Sign-in and sign-up bodies are tiny too. Without this, anyone could post megabytes at the password hasher.
  app.use('/api/auth/*', jsonLimit);
  app.use('/api/*', async (c, next) => {
    await next();
    if (!c.res.headers.has('cache-control')) c.header('Cache-Control', 'no-store');
  });

  // Says "up" only when the database answers too: an API that cannot reach its database is not up. The container health check uses this.
  app.get('/api/health', async (c) => ((await databaseAnswers(d)) ? c.json({ ok: true as const, version: VERSION }) : c.json(body('db_unavailable', 'The database is not answering'), 503)));
  // Better Auth owns everything under /api/auth.
  // Its rate limit ignores an X-Forwarded-For with more than one address (the edge Worker's plus the host's proxy), and
  // then every visitor shares one bucket. Hand it the first address, the same one the pairing limit uses.
  // ponytail: the first hop is trusted as the device limit already trusts it; set trustedProxies if the API is ever reachable directly.
  app.on(['GET', 'POST'], '/api/auth/*', (c) => {
    const xff = c.req.header('x-forwarded-for');
    if (!xff?.includes(',')) return d.auth.handler(c.req.raw);
    const headers = new Headers(c.req.raw.headers);
    headers.set('x-forwarded-for', xff.split(',')[0]!.trim());
    return d.auth.handler(new Request(c.req.raw, { headers }));
  });
  app.use('/api/agent/*', jsonLimit);
  // Before the family's routes: its one family route (place a call) checks the session and origin itself.
  app.route('/', agentRoutes(d));
  app.route('/api/care', careRoutes(d));
  app.route('/api/device', deviceRoutes(d));
  const speech = createSpeech(d);
  // After the device routes, so their middleware has already checked the phone's token.
  app.route('/api/device', speech.stt);
  app.route('/api/voice', speech.status);
  if (d.config.devConsole) app.route('/', devRoutes(d));

  app.notFound((c) => c.json(body('not_found', 'Not found'), 404));
  app.onError(onError);
  return app;
}
