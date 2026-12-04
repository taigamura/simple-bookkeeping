import type { RecurrenceRule, Transaction } from '../domain';
import { DEFAULT_STATE, type AppState } from '../store/schema';
import { buildWidgetSnapshot } from './widgetSnapshot';

const TODAY = { y: 2026, m: 11, day: 4 }; // 2026-12-04
const NOW = new Date('2026-12-04T03:00:00.000Z');

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${(n += 1)}`,
  timestamp: '2026-12-01T00:00:00.000Z',
  y: 2026,
  m: 11,
  day: 1,
  type: 'expense',
  amount: 100,
  category: 'Food',
  note: '',
  repeat: 'never',
  ...over,
});

const rent: RecurrenceRule = {
  id: 'rent',
  timestamp: '2026-01-01T00:00:00.000Z',
  start: { y: 2026, m: 0, day: 25 },
  anchorDay: 25,
  type: 'expense',
  amount: 80000,
  category: 'Bills',
  note: '',
  repeat: 'monthly',
  weekendShift: 'off',
  exceptions: [],
};

const state = (over: Partial<AppState> = {}): AppState => ({
  ...DEFAULT_STATE,
  entries: [
    tx({ day: 4, amount: 1200 }),
    tx({ day: 4, amount: 650 }),
    tx({ day: 2, amount: 3000 }),
    tx({ day: 4, amount: 5000, type: 'income', category: 'Salary' }),
    tx({ m: 10, day: 20, amount: 7000 }), // November
    tx({ y: 2025, m: 11, day: 4, amount: 999 }), // last year, same day
  ],
  recurrenceRules: [rent],
  ...over,
});

describe('buildWidgetSnapshot', () => {
  it('totals today and the month from expenses only, repeats included', () => {
    const s = buildWidgetSnapshot(state(), TODAY, 'en', NOW);
    expect(s.date).toBe('2026-12-04');
    expect(s.month).toBe('2026-12');
    expect(s.today).toBe(1850);
    expect(s.monthTotal).toBe(1200 + 650 + 3000 + 80000);
    expect(s.generatedAt).toBe(NOW.toISOString());
    expect(s.version).toBe(1);
  });

  it('has one expense total per day of the month, summing to the month total', () => {
    const s = buildWidgetSnapshot(state(), TODAY, 'en', NOW);
    expect(s.days).toHaveLength(31);
    expect(s.days[1]).toBe(3000);
    expect(s.days[3]).toBe(1850);
    expect(s.days[24]).toBe(80000);
    expect(s.days.reduce((a, b) => a + b, 0)).toBe(s.monthTotal);
  });

  it('reports last month (with its repeat) for the no-budget bar', () => {
    const s = buildWidgetSnapshot(state(), TODAY, 'en', NOW);
    expect(s.budget).toBeNull();
    expect(s.lastMonthTotal).toBe(7000 + 80000);
  });

  it('rolls last month back across the year', () => {
    const s = buildWidgetSnapshot(state({ recurrenceRules: [] }), { y: 2027, m: 0, day: 3 }, 'en', NOW);
    expect(s.month).toBe('2027-01');
    expect(s.lastMonthTotal).toBe(1200 + 650 + 3000);
    expect(s.today).toBe(0);
  });

  it('uses the budget in the active mode', () => {
    expect(buildWidgetSnapshot(state({ budgetMode: 'total', totalBudget: 50000 }), TODAY, 'en', NOW).budget).toBe(50000);
    expect(
      buildWidgetSnapshot(state({ budgetMode: 'category', budgets: { Food: 30000, Bills: 90000 } }), TODAY, 'en', NOW).budget,
    ).toBe(120000);
  });

  it('carries the grid offset, currency and locale', () => {
    const s = buildWidgetSnapshot(state({ currency: { symbol: '$', code: 'USD' } }), TODAY, 'ja', NOW);
    expect(s.firstWeekday).toBe(2); // 2026-12-01 is a Tuesday
    expect(s.currencySymbol).toBe('$');
    expect(s.locale).toBe('ja');
  });

  it('is plain JSON', () => {
    const s = buildWidgetSnapshot(state(), TODAY, 'en', NOW);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});
