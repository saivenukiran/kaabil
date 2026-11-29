/**
 * How the server behaves around its edges: the database connections, process-level errors and being
 * stopped. Kept out of `server.ts` (which starts everything and cannot be imported in a test) so each
 * rule can be tested with fakes.
 */
import type { EventEmitter } from 'node:events';
import type { PoolConfig } from 'pg';
import type { Logger } from 'pino';

/**
 * Connection pool settings with limits on every wait, so a stuck database slows a request down but
 * cannot hold it, or the whole server, forever.
 */
export function poolOptions(databaseUrl: string): PoolConfig {
  return {
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 5_000, // waiting for a free connection
    idleTimeoutMillis: 30_000,
    statement_timeout: 20_000, // one query
    idle_in_transaction_session_timeout: 20_000, // a transaction left open
    keepAlive: true,
  };
}

type Emitter = Pick<EventEmitter, 'on'>;

/**
 * An idle database connection can fail (the database restarts, the network drops). The pool reports
 * that as an `error` event, and an event nobody listens for takes the whole process down.
 */
export function guardPool(pool: Emitter, log: Logger): void {
  pool.on('error', (e: Error) => log.error({ err: e.message }, 'an idle database connection failed'));
}

export interface ShutdownParts {
  server: { close(cb?: (e?: Error) => void): unknown; closeAllConnections?: () => void };
  pool: { end(): Promise<void> };
  stopSweep: () => void;
  log: Logger;
  exit: (code: number) => void;
  /** How long open requests get to finish before their connections are closed. Live streams never finish by themselves. */
  graceMs?: number;
  /** After this the process exits whatever is still open. */
  hardMs?: number;
}

/**
 * The function to call when the process is told to stop. It stops taking new requests, gives the open
 * ones a moment, closes the rest (the live streams), closes the database and exits. Asked twice, it
 * acts once. Without it `docker stop` waits ten seconds and then kills the process in mid-write.
 */
export function makeShutdown(p: ShutdownParts): (reason: string, code?: number) => void {
  let started = false;
  return (reason, code = 0) => {
    if (started) return;
    started = true;
    p.log.info({ reason }, 'shutting down');
    p.stopSweep();
    const hard = setTimeout(() => {
      p.log.error({ reason }, 'shutdown took too long, exiting');
      p.exit(1);
    }, p.hardMs ?? 8_000);
    const grace = setTimeout(() => p.server.closeAllConnections?.(), p.graceMs ?? 2_000);
    const finish = () => {
      clearTimeout(grace);
      p.pool
        .end()
        .catch((e: Error) => p.log.error({ err: e.message }, 'closing the database failed'))
        .finally(() => {
          clearTimeout(hard);
          p.exit(code);
        });
    };
    p.server.close(finish);
  };
}

/**
 * Process-level safety nets. A promise nobody handled is logged and the server carries on (one failed
 * request must not end everyone's session). An exception that escaped everything leaves the program in an
 * unknown state, so it is logged and the server stops cleanly, and the restart policy brings it back.
 * Only the message is logged, never a stack that might carry request content.
 */
export function installProcessGuards(proc: Emitter, log: Logger, shutdown: (reason: string, code?: number) => void): void {
  const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);
  proc.on('unhandledRejection', (e: unknown) => log.error({ err: message(e) }, 'unhandled rejection'));
  proc.on('uncaughtException', (e: unknown) => {
    log.fatal({ err: message(e) }, 'uncaught exception');
    shutdown('uncaughtException', 1);
  });
  for (const s of ['SIGTERM', 'SIGINT']) proc.on(s, () => shutdown(s, 0));
}
