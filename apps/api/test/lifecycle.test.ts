import { EventEmitter } from 'node:events';
import pino from 'pino';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardPool, installProcessGuards, makeShutdown, poolOptions } from '../src/lifecycle';

const logs: Array<{ level: string; obj: Record<string, unknown>; msg?: string }> = [];
const log = pino({ level: 'trace' }, { write: (s: string) => { const o = JSON.parse(s) as { level: number; msg?: string } & Record<string, unknown>; logs.push({ level: pino.levels.labels[o.level] ?? '?', obj: o, msg: o.msg }); } });

beforeEach(() => {
  logs.length = 0;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('database pool', () => {
  it('limits every wait', () => {
    const o = poolOptions('postgres://x');
    expect(o.connectionTimeoutMillis).toBeGreaterThan(0);
    expect(o.statement_timeout).toBeGreaterThan(0);
    expect(o.idle_in_transaction_session_timeout).toBeGreaterThan(0);
    expect(o.max).toBe(10);
  });

  it('survives an idle connection failing: the error event has a listener that logs it', () => {
    const pool = new EventEmitter();
    guardPool(pool, log);
    // An EventEmitter with no 'error' listener throws here, which is what would crash the server.
    expect(() => pool.emit('error', new Error('terminating connection due to administrator command'))).not.toThrow();
    expect(logs.some((l) => l.level === 'error' && /idle database connection/.test(l.msg ?? ''))).toBe(true);
  });
});

function fakes() {
  const closed: string[] = [];
  let finishClose: (() => void) | undefined;
  const server = { close: vi.fn((cb?: () => void) => { finishClose = cb; }), closeAllConnections: vi.fn(() => closed.push('connections')) };
  const pool = { end: vi.fn(async () => { closed.push('pool'); }) };
  const stopSweep = vi.fn(() => closed.push('sweep'));
  const exit = vi.fn();
  return { server, pool, stopSweep, exit, closed, finishClose: () => finishClose?.() };
}

describe('shutdown', () => {
  it('stops the sweep, stops listening, closes the database, then exits 0 (in that order)', async () => {
    const f = fakes();
    const shutdown = makeShutdown({ ...f, log });
    shutdown('SIGTERM');
    expect(f.closed).toEqual(['sweep']);
    expect(f.server.close).toHaveBeenCalledTimes(1);
    expect(f.exit).not.toHaveBeenCalled();
    f.finishClose();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.closed).toEqual(['sweep', 'pool']);
    expect(f.exit).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('closes live streams that outlast the grace period, which would otherwise never end', async () => {
    const f = fakes();
    makeShutdown({ ...f, log, graceMs: 2000 })('SIGTERM');
    await vi.advanceTimersByTimeAsync(1999);
    expect(f.server.closeAllConnections).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(f.server.closeAllConnections).toHaveBeenCalledTimes(1);
  });

  it('exits 1 after the hard limit when something never closes', async () => {
    const f = fakes();
    makeShutdown({ ...f, log, hardMs: 8000 })('SIGTERM');
    await vi.advanceTimersByTimeAsync(7999);
    expect(f.exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(f.exit).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('acts once however many times it is asked', async () => {
    const f = fakes();
    const shutdown = makeShutdown({ ...f, log });
    shutdown('SIGTERM');
    shutdown('SIGINT');
    shutdown('uncaughtException', 1);
    expect(f.server.close).toHaveBeenCalledTimes(1);
    f.finishClose();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.exit).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('still exits when the database will not close, and says so', async () => {
    const f = fakes();
    f.pool.end.mockRejectedValueOnce(new Error('pool is broken'));
    makeShutdown({ ...f, log })('SIGTERM');
    f.finishClose();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.exit).toHaveBeenCalledExactlyOnceWith(0);
    expect(logs.some((l) => l.level === 'error' && /closing the database failed/.test(l.msg ?? ''))).toBe(true);
  });

  it('does not hang when the server has no closeAllConnections', async () => {
    const f = fakes();
    const server = { close: f.server.close };
    makeShutdown({ ...f, server, log, graceMs: 10 })('SIGTERM');
    await expect(vi.advanceTimersByTimeAsync(20)).resolves.not.toThrow();
  });
});

describe('process safety nets', () => {
  it('logs an unhandled rejection and keeps running', () => {
    const proc = new EventEmitter();
    const shutdown = vi.fn();
    installProcessGuards(proc, log, shutdown);
    proc.emit('unhandledRejection', new Error('a request failed in the background'));
    expect(shutdown).not.toHaveBeenCalled();
    expect(logs.some((l) => l.level === 'error' && l.obj.err === 'a request failed in the background')).toBe(true);
  });

  it('stops cleanly with a failure code after an uncaught exception', () => {
    const proc = new EventEmitter();
    const shutdown = vi.fn();
    installProcessGuards(proc, log, shutdown);
    proc.emit('uncaughtException', new Error('boom'));
    expect(shutdown).toHaveBeenCalledWith('uncaughtException', 1);
    expect(logs.some((l) => l.level === 'fatal')).toBe(true);
  });

  it('stops cleanly on SIGTERM and SIGINT', () => {
    const proc = new EventEmitter();
    const shutdown = vi.fn();
    installProcessGuards(proc, log, shutdown);
    proc.emit('SIGTERM');
    proc.emit('SIGINT');
    expect(shutdown).toHaveBeenNthCalledWith(1, 'SIGTERM', 0);
    expect(shutdown).toHaveBeenNthCalledWith(2, 'SIGINT', 0);
  });

  it('logs only a short message, never a stack, and copes with a thrown string', () => {
    const proc = new EventEmitter();
    installProcessGuards(proc, log, vi.fn());
    proc.emit('unhandledRejection', 'x'.repeat(1000));
    const entry = logs.find((l) => l.msg === 'unhandled rejection');
    expect(String(entry?.obj.err).length).toBe(300);
    expect(JSON.stringify(entry?.obj)).not.toMatch(/at \w+ \(/);
  });
});
