/**
 * The weekly report and today's plan, worked out from what Kaabil recorded. Pure: it reads an AppState and nothing else, so the family's
 * dashboard, the printed report and the person's home all agree. A dose counts as taken only when it was recorded (a clear yes);
 * "nothing recorded" is not proof that a dose was missed, and the report says so.
 */
import { atTimeOfDay, slotId } from '../time';
import type { AlertKind, AppState } from '../types';

const DAY = 24 * 60 * 60 * 1000;

/** What happened to one scheduled dose. */
export type SlotState = 'taken' | 'missed' | 'upcoming' | 'none';

function slotState(state: AppState, medicineId: string, dayMs: number, hhmm: string, isToday: boolean): SlotState {
  const id = slotId(medicineId, dayMs, hhmm);
  if (state.doses.some((d) => d.slotId === id)) return 'taken';
  if (state.handled.includes(id) && state.session?.slotId !== id) return 'missed';
  if (isToday && atTimeOfDay(state.clockMs, hhmm) > state.clockMs) return 'upcoming';
  return 'none';
}

export interface MedicineWeek {
  medicineId: string;
  name: string;
  strength: string;
  times: string[];
  /** cells[timeIndex][dayIndex], the oldest day first, today last. */
  cells: SlotState[][];
  taken: number;
  missed: number;
  none: number;
}

export interface WeekReport {
  /** Seven moments, one per day, oldest first, today last: use them with slotId and for labels. */
  days: number[];
  medicines: MedicineWeek[];
  /** Counted from the first day Kaabil recorded anything. Days before that are not "missed", the app was not in use. */
  taken: number;
  missed: number;
  none: number;
  /** Scheduled doses whose time has passed, inside the counted days. */
  due: number;
  /** taken / due, a whole percent, or null when there is nothing due yet. */
  percent: number | null;
  /** Days in a row, ending today or yesterday, on which every dose that was due was taken. */
  streak: number;
  /** True once anything has been recorded in the last seven days. */
  hasHistory: boolean;
  alerts: Record<AlertKind, number>;
}

export function weekReport(state: AppState): WeekReport {
  const days = Array.from({ length: 7 }, (_, i) => state.clockMs - (6 - i) * DAY);
  const medicines: MedicineWeek[] = state.medicines.map((m) => {
    const cells = m.times.map((t) => days.map((d, i) => slotState(state, m.id, d, t, i === 6)));
    const flat = cells.flat();
    return {
      medicineId: m.id,
      name: m.name,
      strength: m.strength,
      times: m.times,
      cells,
      taken: flat.filter((c) => c === 'taken').length,
      missed: flat.filter((c) => c === 'missed').length,
      none: flat.filter((c) => c === 'none').length,
    };
  });

  // The first day with any record. Earlier days are not counted at all.
  let first = -1;
  for (let i = 0; i < 7 && first < 0; i++) {
    if (medicines.some((m) => m.cells.some((row) => row[i] === 'taken' || row[i] === 'missed'))) first = i;
  }
  const hasHistory = first >= 0;
  let taken = 0;
  let missed = 0;
  let none = 0;
  if (hasHistory) {
    for (const m of medicines) for (const row of m.cells) row.forEach((c, i) => {
      if (i < first) return;
      if (c === 'taken') taken++;
      else if (c === 'missed') missed++;
      else if (c === 'none') none++;
    });
  }
  const due = taken + missed + none;

  // The streak: walk back from today over days that had something due.
  let streak = 0;
  if (hasHistory) {
    for (let i = 6; i >= first; i--) {
      const dueSlots = medicines.flatMap((m) => m.cells.map((row) => row[i])).filter((c): c is Exclude<SlotState, 'upcoming'> => c !== 'upcoming' && c !== undefined);
      if (dueSlots.length === 0) continue; // today, before its first dose
      if (dueSlots.every((c) => c === 'taken')) streak++;
      else break;
    }
  }

  const since = state.clockMs - 7 * DAY;
  const alerts: Record<AlertKind, number> = { missed_dose: 0, double_dose: 0, emergency: 0, medicine_added: 0 };
  for (const a of state.alerts) if (a.atMs >= since) alerts[a.kind]++;

  return { days, medicines, taken, missed, none, due, percent: due > 0 ? Math.round((taken / due) * 100) : null, streak, hasHistory, alerts };
}

export interface PlanItem {
  medicineId: string;
  name: string;
  strength: string;
  time: string;
  status: SlotState;
}

/** Today's doses in time order, each with what happened to it. */
export function todayPlan(state: AppState): PlanItem[] {
  return state.medicines
    .flatMap((m) => m.times.map((t) => ({ medicineId: m.id, name: m.name, strength: m.strength, time: t, status: slotState(state, m.id, state.clockMs, t, true) })))
    .sort((a, b) => a.time.localeCompare(b.time));
}
