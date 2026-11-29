/**
 * The API on this computer without Docker or Postgres: an in-process Postgres (PGlite) kept in
 * apps/api/.pglite, and a fresh session secret each run (sign in again after a restart).
 * For local development only, never for real data.  pnpm --filter @kaabil/api dev:lite
 */
import { randomBytes } from 'node:crypto';

process.env.DATABASE_URL ??= 'pglite:.pglite';
process.env.AUTH_SECRET ??= randomBytes(32).toString('hex');
process.env.KAABIL_DEV_CONSOLE ??= '1';
process.env.PORT ??= '8080';
// The web app in `pnpm dev` (Vite) is another origin: let it sign in.
process.env.TRUSTED_ORIGINS ??= 'http://localhost:5173';
await import('./server');
