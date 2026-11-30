import { describe, expect, it } from 'vitest';
import { atTimeOfDay } from '../time';
import { appliesOn, describeWhen, dueNow, DUE_WINDOW_MS, nextSlot, todaySlots, todayWord, type EverydayReminder, type ReminderMark } from './everyday';

// A fixed local day, 30 Nov 2026. The clock is passed in, so the tests never read the real one.
const DAY = new Date(2026, 10, 30, 0, 0, 0, 0).getTime();
const at = (hhmm: string) => atTimeOfDay(DAY, hhmm);

const walk: EverydayReminder = { id: 'r1', title: 'Evening walk', kind: 'walk', times: ['17:00'], date: null, note: '15 minutes' };
const water: EverydayReminder = { id: 'r2', title: 'Drink water', kind: 'water', times: ['15:00', '11:00'], date: null, note: '' };
const doctor: EverydayReminder = { id: 'r3', title: 'Doctor', kind: 'appointment', times: ['10:30'], date: '2026-12-02', note: '' };

describe('todaySlots', () => {
  it('lists every time of every reminder that applies today, earliest first', () => {
    const slots = todaySlots([walk, water], [], at('08:00'));
    expect(slots.map((s) => `${s.time} ${s.title}`)).toEqual(['11:00 Drink water', '15:00 Drink water', '17:00 Evening walk']);
  });

  it('keeps a one-off out of every other day, and shows it on its own day', () => {
    expect(todaySlots([doctor], [], at('09:00'))).toEqual([]);
    const onTheDay = at('09:00') + 2 * 24 * 60 * 60_000;
    expect(appliesOn(doctor, onTheDay)).toBe(true);
    expect(todaySlots([doctor], [], onTheDay)).toHaveLength(1);
  });

  it('is later before the time, due from the time for an hour, then not done', () => {
    const state = (now: number) => todaySlots([walk], [], now)[0]?.status;
    expect(state(at('16:59'))).toBe('later');
    expect(state(at('17:00'))).toBe('due');
    expect(state(at('17:00') + DUE_WINDOW_MS - 1)).toBe('due');
    expect(state(at('17:00') + DUE_WINDOW_MS)).toBe('missed');
  });

  it("uses the person's answer over the clock, and only for that day and that time", () => {
    const mark = (over: Partial<ReminderMark>): ReminderMark => ({ reminderId: 'r1', day: '2026-11-30', time: '17:00', status: 'done', at: at('17:05'), ...over });
    expect(todaySlots([walk], [mark({})], at('17:10'))[0]?.status).toBe('done');
    expect(todaySlots([walk], [mark({ status: 'skipped' })], at('17:10'))[0]?.status).toBe('skipped');
    // Yesterday's answer, another time's answer and another reminder's answer do not count.
    expect(todaySlots([walk], [mark({ day: '2026-11-29' })], at('17:10'))[0]?.status).toBe('due');
    expect(todaySlots([walk], [mark({ time: '16:00' })], at('17:10'))[0]?.status).toBe('due');
    expect(todaySlots([walk], [mark({ reminderId: 'zz' })], at('17:10'))[0]?.status).toBe('due');
  });

  it('answers each time of one reminder on its own', () => {
    const marks: ReminderMark[] = [{ reminderId: 'r2', day: '2026-11-30', time: '11:00', status: 'done', at: at('11:02') }];
    const slots = todaySlots([water], marks, at('15:05'));
    expect(slots.map((s) => s.status)).toEqual(['done', 'due']);
  });
});

describe('what to show now', () => {
  it('puts the earliest open due slot in front, and nothing when none is due', () => {
    const slots = todaySlots([walk, water], [], at('15:10'));
    expect(dueNow(slots)?.title).toBe('Drink water');
    expect(dueNow(todaySlots([walk], [], at('09:00')))).toBeUndefined();
    expect(nextSlot(todaySlots([walk, water], [], at('12:00')))?.time).toBe('15:00');
  });
});

describe('words for the family', () => {
  it('says what today looks like for one reminder', () => {
    const word = (marks: ReminderMark[], now: string) => todayWord(todaySlots([water], marks, at(now)));
    const m = (time: string, status: 'done' | 'skipped'): ReminderMark => ({ reminderId: 'r2', day: '2026-11-30', time, status, at: at(time) });
    expect(word([], '09:00')).toBe('Next 11:00');
    expect(word([], '11:10')).toBe('Due 11:00');
    expect(word([m('11:00', 'done')], '12:00')).toBe('Next 15:00');
    expect(word([m('11:00', 'done'), m('15:00', 'done')], '16:00')).toBe('Done today');
    expect(word([m('11:00', 'skipped'), m('15:00', 'skipped')], '16:00')).toBe('Skipped today');
    expect(word([], '23:00')).toBe('Not done');
    expect(todayWord([])).toBe('Not today');
  });

  it('describes when a reminder happens', () => {
    expect(describeWhen(walk)).toBe('17:00 · every day');
    expect(describeWhen(doctor)).toMatch(/^10:30 · .*2 Dec/);
  });
});
