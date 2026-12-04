/**
 * Widget snapshot builder (ADR-0008, PRD suito-1.2 W-C / G-D).
 *
 * JS is the only place that does the maths: the WidgetKit extension only reads
 * this JSON from the App Group container (`widget-snapshot.json`) and renders.
 * Totals come from the same domain helpers the Calendar and Summary screens
 * use (`entriesForMonth` includes projected repeats), so a widget never
 * disagrees with the app.
 *
 * `days[i]` is the expense total of day i+1, so at the midnight timeline entry
 * the widget can read the new day's total without the app running.
 */
import { daysInMonth, entriesForMonth, expense, firstWeekday, shiftMonth, type YM } from '../domain';
import type { AppState } from '../store/schema';
import type { Locale, YMD } from './contract';
import { budgetAmount, isoDate, monthKey } from './snapshot';

export interface WidgetSnapshot {
  version: 1;
  generatedAt: string;
  locale: Locale;
  currencySymbol: string;
  /** 'YYYY-MM-DD' the snapshot was built for. */
  date: string;
  /** 'YYYY-MM' (1-based month). */
  month: string;
  /** Weekday of the 1st, 0 = Sunday (the app's grid is Sunday-first). */
  firstWeekday: number;
  /** Expense total of `date`. */
  today: number;
  /** Expense total of the month (repeats included, as on the Calendar). */
  monthTotal: number;
  /** The month's budget in the active mode, or null when none is set. */
  budget: number | null;
  /** Expense total of the previous month (the bar's reference when there's no budget). */
  lastMonthTotal: number;
  /** Expense per day of the month; length = days in the month. */
  days: number[];
}

export const WIDGET_SNAPSHOT_VERSION = 1;

function monthExpense(state: AppState, ym: YM): number {
  return expense(entriesForMonth(state, ym));
}

export function buildWidgetSnapshot(state: AppState, today: YMD, locale: Locale, now: Date): WidgetSnapshot {
  const ym: YM = { y: today.y, m: today.m };
  const month = entriesForMonth(state, ym);
  const days = Array.from({ length: daysInMonth(ym.y, ym.m) }, () => 0);
  for (const t of month) {
    if (t.type === 'expense' && t.day >= 1 && t.day <= days.length) days[t.day - 1] += t.amount;
  }
  return {
    version: WIDGET_SNAPSHOT_VERSION,
    generatedAt: now.toISOString(),
    locale,
    currencySymbol: state.currency.symbol,
    date: isoDate(today),
    month: monthKey(ym),
    firstWeekday: firstWeekday(ym.y, ym.m),
    today: days[today.day - 1] ?? 0,
    monthTotal: expense(month),
    budget: budgetAmount(state),
    lastMonthTotal: monthExpense(state, shiftMonth(ym, -1)),
    days,
  };
}
