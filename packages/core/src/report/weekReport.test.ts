import { describe, expect, it } from 'vitest';
import { initialState } from '../dose/engine';
import { slotId } from '../time';
import type { AppState, DoseRecord } from '../types';
import { todayPlan, weekReport } from './weekReport';

const DAY = 24 * 60 * 60 * 1000;
const NOON = new Date(2026, 10, 30, 12, 0).getTime(); // local noon: after the 08:00 dose and before the 21:00 one, in any time zone

const base = (): AppState => ({ ...initialState(NOON), clockMs: NOON });
const taken = (s: AppState, daysAgo: number, hhmm: string): DoseRecord => ({ slotId: slotId('m1', s.clockMs - daysAgo * DAY, hhmm), medicineId: 'm1', atMs: s.clockMs - daysAgo * DAY, via: 'button' });
const withDoses = (s: AppState, ds: DoseRecord[]): AppState => ({ ...s, doses: ds });
const withMissed = (s: AppState, daysAgo: number, hhmm: string): AppState => ({ ...s, handled: [...s.handled, slotId('m1', s.clockMs - daysAgo * DAY, hhmm)] });

describe('the weekly report', () => {
  it('has nothing to say before anything is recorded, and does not call that a miss', () => {
    const r = weekReport(base());
    expect(r.hasHistory).toBe(false);
    expect(r.due).toBe(0);
    expect(r.percent).toBeNull();
    expect(r.streak).toBe(0);
    expect(r.medicines).toHaveLength(1);
    expect(r.medicines[0]?.cells).toHaveLength(2); // two times a day
    expect(r.medicines[0]?.cells[0]).toHaveLength(7); // seven days
  });

  it('counts a recorded dose as taken and a handled slot with no dose as missed', () => {
    let s = withDoses(base(), [taken(base(), 1, '08:00'), taken(base(), 1, '21:00'), taken(base(), 0, '08:00')]);
    s = withMissed(s, 2, '21:00');
    const r = weekReport(s);
    expect(r.hasHistory).toBe(true);
    expect(r.taken).toBe(3);
    expect(r.missed).toBe(1);
    // the counted days start at the first record (2 days ago): 3 days x 2 doses, today's evening one is not due yet
    expect(r.due).toBe(r.taken + r.missed + r.none);
    expect(r.percent).toBe(Math.round((3 / r.due) * 100));
  });

  it('does not count days before the first record, and does not count a dose that is not due yet', () => {
    const s = withDoses(base(), [taken(base(), 0, '08:00')]);
    const r = weekReport(s);
    expect(r.taken).toBe(1);
    expect(r.missed).toBe(0);
    expect(r.none).toBe(0); // the 21:00 dose today is upcoming; the six earlier days are before any record
    expect(r.due).toBe(1);
    expect(r.percent).toBe(100);
  });

  it('keeps nothing-recorded apart from missed, because silence is not proof', () => {
    const s = withMissed(withDoses(base(), [taken(base(), 2, '08:00'), taken(base(), 2, '21:00')]), 0, '08:00');
    const r = weekReport(s);
    expect(r.missed).toBe(1);
    expect(r.none).toBeGreaterThan(0); // yesterday: nothing recorded at all
    expect(r.taken).toBe(2);
  });

  it('counts days in a row on which every due dose was taken', () => {
    const b = base();
    const s = withDoses(b, [taken(b, 2, '08:00'), taken(b, 2, '21:00'), taken(b, 1, '08:00'), taken(b, 1, '21:00'), taken(b, 0, '08:00')]);
    expect(weekReport(s).streak).toBe(3);
    // one skipped evening yesterday breaks it, and today still counts on its own
    const t = withDoses(b, [taken(b, 2, '08:00'), taken(b, 2, '21:00'), taken(b, 1, '08:00'), taken(b, 0, '08:00')]);
    expect(weekReport(withMissed(t, 1, '21:00')).streak).toBe(1);
  });

  it('counts the alerts of the last seven days by kind, and ignores older ones', () => {
    const s: AppState = {
      ...base(),
      alerts: [
        { id: 'a1', kind: 'emergency', atMs: NOON - DAY, acknowledged: false, delivery: { inApp: 'delivered', push: 'not set up in this prototype' } },
        { id: 'a2', kind: 'missed_dose', atMs: NOON - 2 * DAY, acknowledged: true, delivery: { inApp: 'delivered', push: 'not set up in this prototype' } },
        { id: 'a3', kind: 'missed_dose', atMs: NOON - 9 * DAY, acknowledged: true, delivery: { inApp: 'delivered', push: 'not set up in this prototype' } },
        { id: 'a4', kind: 'medicine_added', atMs: NOON - 1000, acknowledged: false, delivery: { inApp: 'delivered', push: 'not set up in this prototype' } },
      ],
    };
    expect(weekReport(s).alerts).toEqual({ emergency: 1, missed_dose: 1, double_dose: 0, medicine_added: 1 });
  });
});

describe("today's plan", () => {
  it('lists every dose of today in time order with what happened to it', () => {
    const b = base();
    const plan = todayPlan(withDoses(b, [taken(b, 0, '08:00')]));
    expect(plan.map((p) => `${p.time} ${p.status}`)).toEqual(['08:00 taken', '21:00 upcoming']);
    expect(plan[0]?.name).toBe('Metformin');
  });

  it('is empty when there is no medicine', () => {
    expect(todayPlan({ ...base(), medicines: [] })).toEqual([]);
  });
});
