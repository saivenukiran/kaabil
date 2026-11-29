import { describe, expect, it } from 'vitest';
import { allowedOrigins, loadConfig, readNumber, readSecret } from '../src/config';

describe('secrets and config', () => {
  it('reads a secret directly or from a file, and prefers the direct value', () => {
    const read = (p: string) => (p === '/s/auth' ? ' from-file \n' : '');
    expect(readSecret({ AUTH_SECRET: 'direct', AUTH_SECRET_FILE: '/s/auth' }, 'AUTH_SECRET', read)).toBe('direct');
    expect(readSecret({ AUTH_SECRET_FILE: '/s/auth' }, 'AUTH_SECRET', read)).toBe('from-file');
    expect(readSecret({}, 'AUTH_SECRET', read)).toBeUndefined();
  });
  it('builds the database address from parts and never from a default password', () => {
    const read = () => 'p@ss/word';
    const c = loadConfig({ AUTH_SECRET: 'x', DB_PASSWORD_FILE: '/s/db' }, read);
    expect(c.databaseUrl).toBe('postgres://kaabil:p%40ss%2Fword@db:5432/kaabil');
    expect(() => loadConfig({ AUTH_SECRET: 'x' })).toThrow(/DB_PASSWORD/);
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x' })).toThrow(/AUTH_SECRET/);
  });
  it('keeps the console off unless asked and lists the allowed origins', () => {
    const c = loadConfig({ AUTH_SECRET: 'x', DATABASE_URL: 'postgres://x', BASE_URL: 'https://kaabil.example/', TRUSTED_ORIGINS: 'http://192.168.1.5:8080, ' });
    expect(c.devConsole).toBe(false);
    expect(allowedOrigins(c)).toEqual(['https://kaabil.example', 'http://192.168.1.5:8080']);
  });

  const base = { AUTH_SECRET: 'x', DATABASE_URL: 'postgres://x' };
  it('stops at start on a number that is not a number, instead of running with NaN (a NaN interval fires every millisecond)', () => {
    expect(() => loadConfig({ ...base, SWEEP_EVERY_MS: 'abc' })).toThrow(/SWEEP_EVERY_MS must be a whole number/);
    expect(() => loadConfig({ ...base, PORT: '99999' })).toThrow(/PORT/);
    expect(() => loadConfig({ ...base, PORT: '30.5' })).toThrow(/PORT/);
    expect(() => loadConfig({ ...base, MISSED_AFTER_MS: '-5' })).toThrow(/MISSED_AFTER_MS/);
    expect(() => loadConfig({ ...base, SWEEP_EVERY_MS: '0' })).toThrow(/SWEEP_EVERY_MS/);
  });
  it('uses the defaults for an empty or missing number, and accepts a good one', () => {
    expect(readNumber({}, 'X', 7, 1, 10)).toBe(7);
    expect(readNumber({ X: '  ' }, 'X', 7, 1, 10)).toBe(7);
    expect(readNumber({ X: '9' }, 'X', 7, 1, 10)).toBe(9);
    const c = loadConfig({ ...base, PORT: '4000', SWEEP_EVERY_MS: '5000', MISSED_AFTER_MS: '10000' });
    expect([c.port, c.sweepEveryMs, c.missedAfterMs]).toEqual([4000, 5000, 10000]);
    const d = loadConfig(base);
    expect([d.port, d.sweepEveryMs, d.missedAfterMs]).toEqual([3000, 60000, 1320000]);
  });
  it('refuses an address without a scheme, which would quietly refuse every sign-in', () => {
    expect(() => loadConfig({ ...base, BASE_URL: 'localhost:8080' })).toThrow(/BASE_URL/);
    expect(() => loadConfig({ ...base, BASE_URL: 'kaabil.example' })).toThrow(/BASE_URL/);
    expect(() => loadConfig({ ...base, BASE_URL: 'ftp://kaabil.example' })).toThrow(/http/);
    expect(() => loadConfig({ ...base, TRUSTED_ORIGINS: 'http://192.168.1.5:8080, 192.168.1.9:8080' })).toThrow(/TRUSTED_ORIGINS/);
  });
  it('refuses an unknown time zone', () => {
    expect(() => loadConfig({ ...base, KAABIL_TZ: 'Mars/Olympus' })).toThrow(/KAABIL_TZ/);
    expect(loadConfig({ ...base, KAABIL_TZ: 'Europe/London' }).timeZone).toBe('Europe/London');
  });
});
