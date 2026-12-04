import {
  DEFAULT_MOMENTS,
  detectOpenMilestones,
  detectSaveMilestones,
  normalizeMoments,
  streakEndingOn,
} from './milestones';
import type { Ledger, Transaction } from './types';

let n = 0;
const tx = (y: number, m: number, day: number, amount = 800): Transaction => ({
  id: `t${n++}`,
  timestamp: new Date(Date.UTC(y, m, day, 3)).toISOString(),
  y,
  m,
  day,
  type: 'expense',
  amount,
  category: 'Food',
  note: '',
});
const ledger = (entries: Transaction[]): Ledger => ({ entries, recurrenceRules: [] });
const DEC_4 = { y: 2026, m: 11, day: 4 };
// Nov 28 .. Dec 3 (crosses the month boundary on purpose).
const sixDays = () => [
  ...[28, 29, 30].map((d) => tx(2026, 10, d)),
  ...[1, 2, 3].map((d) => tx(2026, 11, d)),
];

describe('streakEndingOn', () => {
  it('counts consecutive logged days back from today, across months', () => {
    expect(streakEndingOn([...sixDays(), tx(2026, 11, 4)], DEC_4)).toBe(7);
  });
  it('is 0 when today has no entry', () => {
    expect(streakEndingOn(sixDays(), DEC_4)).toBe(0);
  });
  it('stops at a gap', () => {
    expect(streakEndingOn([tx(2026, 11, 1), tx(2026, 11, 3), tx(2026, 11, 4)], DEC_4)).toBe(2);
  });
});

describe('detectSaveMilestones', () => {
  it('first entry ever: empty → one entry', () => {
    const out = detectSaveMilestones({
      before: ledger([]),
      after: ledger([tx(2026, 11, 4)]),
      today: DEC_4,
      seen: [],
    });
    expect(out).toEqual([{ kind: 'first-entry', key: 'first-entry' }]);
  });

  it('first entry fires once (seen) and never for a ledger that had data', () => {
    expect(
      detectSaveMilestones({
        before: ledger([]),
        after: ledger([tx(2026, 11, 4)]),
        today: DEC_4,
        seen: ['first-entry'],
      }),
    ).toEqual([]);
    expect(
      detectSaveMilestones({
        before: ledger([tx(2026, 0, 1)]),
        after: ledger([tx(2026, 0, 1), tx(2026, 11, 4)]),
        today: DEC_4,
        seen: [],
      }),
    ).toEqual([]);
  });

  it('a repeat-only ledger is not empty', () => {
    const before: Ledger = {
      entries: [],
      recurrenceRules: [
        {
          id: 'r',
          timestamp: '2026-01-01T00:00:00.000Z',
          start: { y: 2026, m: 0, day: 1 },
          anchorDay: 1,
          type: 'expense',
          amount: 1,
          category: 'Bills',
          note: '',
          repeat: 'monthly',
          weekendShift: 'off',
          exceptions: [],
        },
      ],
    };
    const after = { ...before, entries: [tx(2026, 11, 4)] };
    expect(detectSaveMilestones({ before, after, today: DEC_4, seen: [] })).toEqual([]);
  });

  it('7-day streak: the save that completes exactly seven days', () => {
    const before = ledger(sixDays());
    const after = ledger([...sixDays(), tx(2026, 11, 4)]);
    expect(detectSaveMilestones({ before, after, today: DEC_4, seen: [] })).toEqual([
      { kind: 'streak', key: 'streak:2026-11-28', days: 7 },
    ]);
    expect(
      detectSaveMilestones({ before, after, today: DEC_4, seen: ['streak:2026-11-28'] }),
    ).toEqual([]);
  });

  it('day 8 of the same run is not a new milestone', () => {
    const entries = [tx(2026, 10, 27), ...sixDays(), tx(2026, 11, 4)];
    expect(
      detectSaveMilestones({
        before: ledger(entries.slice(0, -1)),
        after: ledger(entries),
        today: DEC_4,
        seen: [],
      }),
    ).toEqual([]);
  });
});

describe('detectOpenMilestones', () => {
  const base = {
    ledger: ledger([tx(2026, 10, 3, 30_000), tx(2026, 10, 18, 12_300), tx(2026, 11, 1, 99_999)]),
    today: DEC_4,
    budgetMode: 'total' as const,
    budgets: {},
    totalBudget: 50_000,
    seen: [] as string[],
  };

  it('first open of a new month with last month under budget', () => {
    expect(detectOpenMilestones({ ...base, lastOpenMonth: '2026-11' })).toEqual({
      milestones: [
        { kind: 'under-budget', key: 'under-budget:2026-11', y: 2026, m: 10, under: 7_700 },
      ],
      lastOpenMonth: '2026-12',
    });
  });

  it('works across the year boundary', () => {
    const out = detectOpenMilestones({
      ...base,
      ledger: ledger([tx(2026, 11, 5, 1_000)]),
      today: { y: 2027, m: 0, day: 2 },
      lastOpenMonth: '2026-12',
    });
    expect(out.milestones).toEqual([
      { kind: 'under-budget', key: 'under-budget:2026-12', y: 2026, m: 11, under: 49_000 },
    ]);
    expect(out.lastOpenMonth).toBe('2027-01');
  });

  it('only records on the very first recorded open, or within the same month', () => {
    expect(detectOpenMilestones({ ...base, lastOpenMonth: null })).toEqual({
      milestones: [],
      lastOpenMonth: '2026-12',
    });
    expect(detectOpenMilestones({ ...base, lastOpenMonth: '2026-12' }).milestones).toEqual([]);
  });

  it('needs a budget, an under-spend, and not already seen', () => {
    expect(
      detectOpenMilestones({ ...base, totalBudget: 0, lastOpenMonth: '2026-11' }).milestones,
    ).toEqual([]);
    expect(
      detectOpenMilestones({ ...base, totalBudget: 40_000, lastOpenMonth: '2026-11' }).milestones,
    ).toEqual([]);
    expect(
      detectOpenMilestones({ ...base, lastOpenMonth: '2026-11', seen: ['under-budget:2026-11'] })
        .milestones,
    ).toEqual([]);
  });

  it('category mode uses the sum of category budgets', () => {
    const out = detectOpenMilestones({
      ...base,
      budgetMode: 'category',
      budgets: { Food: 45_000 },
      totalBudget: 0,
      lastOpenMonth: '2026-10',
    });
    expect(out.milestones.map((m) => m.kind)).toEqual(['under-budget']);
  });
});

describe('normalizeMoments', () => {
  it('defaults anything missing or malformed', () => {
    expect(normalizeMoments(undefined)).toEqual(DEFAULT_MOMENTS);
    expect(
      normalizeMoments({ switchSheetSeen: 'yes', seen: [1, 'a'], lastOpenMonth: 'Dec' }),
    ).toEqual({ switchSheetSeen: false, seen: ['a'], lastOpenMonth: null });
    expect(
      normalizeMoments({ switchSheetSeen: true, seen: ['x'], lastOpenMonth: '2026-11' }),
    ).toEqual({ switchSheetSeen: true, seen: ['x'], lastOpenMonth: '2026-11' });
  });
});
