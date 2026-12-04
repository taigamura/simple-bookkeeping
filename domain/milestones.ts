/**
 * Milestones (PRD suito-1.2 M-B, ADR-0007 rule 5) — the three rare, earned
 * moments the app celebrates, detected purely from the ledger.
 *
 * - **first entry ever:** a save that takes the ledger from nothing (no
 *   entries, no repeats) to something;
 * - **7-day streak:** a save that completes exactly seven consecutive days
 *   with ≥1 one-time entry, ending today. "Exactly" is what makes it once per
 *   occurrence: day 8 of the same run is not a new milestone. Repeat
 *   projections never count (a daily repeat isn't logging);
 * - **month closed under budget:** the first open in a new month, with a
 *   budget set, when the previous month's spend came in under it.
 *
 * Each milestone carries a stable `key`; the caller persists the keys it has
 * shown (`MomentsState.seen`) and these detectors skip anything already seen.
 */
import { getRemainingBudget, isBudgetActive, type Budgets } from './budgets';
import { shiftMonth } from './calendar';
import { entriesForMonth } from './recurrence';
import type { Ledger, RecurrenceDate, Transaction, YM } from './types';

export type Milestone =
  | { kind: 'first-entry'; key: string }
  | { kind: 'streak'; key: string; days: number }
  | { kind: 'under-budget'; key: string; y: number; m: number; under: number };

/** Persisted first-run / milestone bookkeeping (store field `moments`). */
export interface MomentsState {
  /** The "Switch in 30 seconds" sheet was shown (and dismissed) once. */
  switchSheetSeen: boolean;
  /** Keys of milestones already celebrated. */
  seen: string[];
  /** `YYYY-MM` of the last app open; null until the first open records it. */
  lastOpenMonth: string | null;
}

export const DEFAULT_MOMENTS: MomentsState = {
  switchSheetSeen: false,
  seen: [],
  lastOpenMonth: null,
};

export const STREAK_DAYS = 7;
export const FIRST_ENTRY_KEY = 'first-entry';

const pad = (n: number) => String(n).padStart(2, '0');

export function monthKey(ym: YM): string {
  return `${ym.y}-${pad(ym.m + 1)}`;
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Repair a persisted value field by field; never throws, never rejects. */
export function normalizeMoments(value: unknown): MomentsState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ...DEFAULT_MOMENTS };
  }
  const v = value as Record<string, unknown>;
  return {
    switchSheetSeen: v.switchSheetSeen === true,
    seen: Array.isArray(v.seen) ? v.seen.filter((k): k is string => typeof k === 'string') : [],
    lastOpenMonth:
      typeof v.lastOpenMonth === 'string' && /^\d{4}-\d{2}$/.test(v.lastOpenMonth)
        ? v.lastOpenMonth
        : null,
  };
}

/** Consecutive days with ≥1 one-time entry, counting back from `today`. */
export function streakEndingOn(entries: readonly Transaction[], today: RecurrenceDate): number {
  const logged = new Set(entries.map((e) => `${e.y}-${pad(e.m + 1)}-${pad(e.day)}`));
  const cursor = new Date(today.y, today.m, today.day);
  let run = 0;
  while (logged.has(dateKey(cursor))) {
    run += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return run;
}

/** Milestones a save just earned. `before` is the ledger the save replaced. */
export function detectSaveMilestones(input: {
  before: Ledger;
  after: Ledger;
  today: RecurrenceDate;
  seen: readonly string[];
}): Milestone[] {
  const { before, after, today, seen } = input;
  const out: Milestone[] = [];
  const wasEmpty = before.entries.length === 0 && before.recurrenceRules.length === 0;
  const isEmpty = after.entries.length === 0 && after.recurrenceRules.length === 0;
  if (wasEmpty && !isEmpty && !seen.includes(FIRST_ENTRY_KEY)) {
    out.push({ kind: 'first-entry', key: FIRST_ENTRY_KEY });
  }
  if (streakEndingOn(after.entries, today) === STREAK_DAYS) {
    const start = new Date(today.y, today.m, today.day - (STREAK_DAYS - 1));
    const key = `streak:${dateKey(start)}`;
    if (!seen.includes(key)) out.push({ kind: 'streak', key, days: STREAK_DAYS });
  }
  return out;
}

/**
 * Milestones for opening the app on `today`. Returns the `lastOpenMonth` to
 * persist. The very first recorded open (no `lastOpenMonth`) only records:
 * an upgrade or fresh install is not "the first open of a new month".
 */
export function detectOpenMilestones(input: {
  ledger: Ledger;
  today: RecurrenceDate;
  lastOpenMonth: string | null;
  budgetMode: 'category' | 'total';
  budgets: Budgets;
  totalBudget: number;
  seen: readonly string[];
}): { milestones: Milestone[]; lastOpenMonth: string } {
  const { ledger, today, lastOpenMonth, budgetMode, budgets, totalBudget, seen } = input;
  const current = monthKey(today);
  if (lastOpenMonth === null || lastOpenMonth === current) {
    return { milestones: [], lastOpenMonth: current };
  }
  const milestones: Milestone[] = [];
  const prev = shiftMonth({ y: today.y, m: today.m }, -1);
  const key = `under-budget:${monthKey(prev)}`;
  if (!seen.includes(key) && isBudgetActive(budgetMode, budgets, totalBudget)) {
    const under = getRemainingBudget(budgetMode, budgets, totalBudget, entriesForMonth(ledger, prev));
    if (under > 0) milestones.push({ kind: 'under-budget', key, y: prev.y, m: prev.m, under });
  }
  return { milestones, lastOpenMonth: current };
}
