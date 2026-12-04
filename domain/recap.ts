/**
 * Monthly recap (R-C, PRD suito-1.2): every number on the shareable receipt.
 *
 * Pure over the visible ledger. Per ADR-0006, code computes the figures *and*
 * the one-line "vibe": the vibe is a small tagged value the UI words through
 * i18n, never free model text, so a receipt that leaves the device can't carry
 * a made-up number.
 *
 * Percentages are of the month's expense total, rounded by largest remainder
 * so the printed lines (top 5 + one "other" line for the rest) add to exactly
 * 100 — a receipt whose lines don't sum reads as broken.
 */
import { daysInMonth } from './calendar';
import { monthEntries } from './entries';
import { categoryBreakdown } from './summary';
import type { Transaction, YM } from './types';

/** How many category lines the receipt prints before folding the rest. */
export const RECAP_TOP = 5;

export interface RecapRow {
  category: string;
  total: number;
  /** Integer share of the month's expense, 0–100. */
  percent: number;
}

/**
 * The one-line character of the month, as data:
 * - `era`: one category leads (the receipt prints "CAFÉ ERA");
 * - `balanced`: spending is spread out (top share under 25%, 4+ categories);
 * - `quiet`: no spending at all.
 */
export type RecapVibe =
  | { kind: 'era'; category: string }
  | { kind: 'balanced' }
  | { kind: 'quiet' };

export interface MonthlyRecap {
  y: number;
  m: number;
  /** Up to `RECAP_TOP` expense categories, highest first. */
  rows: RecapRow[];
  /** Everything past the top 5, folded; null when nothing was folded. */
  other: { total: number; percent: number } | null;
  expenseTotal: number;
  incomeTotal: number;
  /** Distinct days with at least one entry the user logged. */
  daysLogged: number;
  /** Days in the month, or days so far when the month is the current one. */
  daysTotal: number;
  vibe: RecapVibe;
}

/**
 * Integer percentages of `values` that sum to exactly 100 (Hamilton /
 * largest-remainder). Ties go to the earlier value, which in a ranked list is
 * the larger category. All-zero input stays all zero.
 */
export function largestRemainder(values: number[]): number[] {
  const sum = values.reduce((s, v) => s + v, 0);
  if (sum <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / sum) * 100);
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((s, v) => s + v, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors;
}

/** Top share under this with 4+ categories reads as a balanced month. */
const BALANCED_TOP_SHARE = 0.25;

export function buildRecap(
  all: Transaction[],
  ym: YM,
  today?: YM & { day: number },
): MonthlyRecap {
  const month = monthEntries(all, ym);
  const ranked = categoryBreakdown(month);
  const expenseTotal = ranked.reduce((s, r) => s + r.total, 0);
  const incomeTotal = month
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);

  const top = ranked.slice(0, RECAP_TOP);
  const rest = ranked.slice(RECAP_TOP);
  const restTotal = rest.reduce((s, r) => s + r.total, 0);
  const percents = largestRemainder([
    ...top.map((r) => r.total),
    ...(rest.length > 0 ? [restTotal] : []),
  ]);
  const rows = top.map((r, i) => ({ category: r.category, total: r.total, percent: percents[i] }));
  const other = rest.length > 0 ? { total: restTotal, percent: percents[top.length] } : null;

  // A projected repeat isn't something the user logged.
  const logged = new Set(month.filter((t) => t.occurrence === undefined).map((t) => t.day));
  const isCurrent = today !== undefined && today.y === ym.y && today.m === ym.m;
  const daysTotal = isCurrent ? today.day : daysInMonth(ym.y, ym.m);

  let vibe: RecapVibe;
  if (ranked.length === 0) vibe = { kind: 'quiet' };
  else if (ranked.length >= 4 && ranked[0].total / expenseTotal < BALANCED_TOP_SHARE) {
    vibe = { kind: 'balanced' };
  } else vibe = { kind: 'era', category: ranked[0].category };

  return {
    y: ym.y,
    m: ym.m,
    rows,
    other,
    expenseTotal,
    incomeTotal,
    daysLogged: logged.size,
    daysTotal,
    vibe,
  };
}
