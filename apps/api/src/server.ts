/** Starts the API: connect to Postgres, run migrations, then serve. */
import { serve } from '@hono/node-server';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import pino from 'pino';
import { migrationsFolder, schema } from '@kaabil/db';
import { createApp } from './app';
import { createAuth } from './auth';
import { Bus } from './bus';
import { loadConfig } from './config';
import { guardPool, installProcessGuards, makeShutdown, poolOptions } from './lifecycle';
import { startSweep } from './sweep';

const config = loadConfig();
const log = pino({ level: config.logLevel, redact: ['req.headers.authorization', 'req.headers.cookie'] });

// `pglite:<folder>` runs an in-process Postgres (see devLite.ts): local development without Docker only.
const lite = config.databaseUrl.startsWith('pglite:') ? config.databaseUrl.slice('pglite:'.length) : null;
const pool = lite === null ? new Pool(poolOptions(config.databaseUrl)) : null;
if (pool) guardPool(pool, log);
const opened = pool ? { db: drizzle(pool, { schema }), close: () => pool.end() } : await liteDb(lite!);
const db = opened.db;

async function liteDb(dir: string) {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle: drizzleLite } = await import('drizzle-orm/pglite');
  const { migrate: migrateLite } = await import('drizzle-orm/pglite/migrator');
  const pg = new PGlite(dir || undefined);
  const lit = drizzleLite(pg, { schema });
  await migrateLite(lit, { migrationsFolder });
  // makeShutdown closes it (on Ctrl+C too): a PGlite folder left open by a hard stop may not start again.
  return { db: lit, close: () => pg.close() };
}

async function waitForDatabase(): Promise<void> {
  if (!pool) return;
  for (let i = 1; i <= 30; i++) {
    try {
      await pool.query('select 1');
      return;
    } catch (e) {
      log.warn({ attempt: i, err: (e as Error).message }, 'waiting for the database');
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error('the database did not come up');
}

await waitForDatabase();
if (pool) await migrate(drizzle(pool, { schema }), { migrationsFolder });
log.info('migrations applied');

const auth = createAuth({ db, secret: config.authSecret, baseUrl: config.baseUrl, trustedOrigins: config.trustedOrigins });
const deps = { db, auth, bus: new Bus(), config, now: () => Date.now(), log };
const app = createApp(deps);
const stopSweep = startSweep(deps);

const server = serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, (i) => log.info({ port: i.port, devConsole: config.devConsole }, 'kaabil api listening'));
installProcessGuards(process, log, makeShutdown({ server, pool: { end: opened.close }, stopSweep, log, exit: (code) => process.exit(code) }));
