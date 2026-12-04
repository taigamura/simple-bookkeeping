/**
 * Monthly recap (R-C, PRD suito-1.2): the numbers on the shareable receipt.
 * Code computes every figure and the vibe; nothing here is model-written
 * (ADR-0006).
 */
import { buildRecap, largestRemainder } from './recap';
import type { Transaction } from './types';

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: over.id ?? `t${n++}`,
  timestamp: '2026-11-01T00:00:00.000Z',
  y: 2026,
  m: 10,
  day: 1,
  type: 'expense',
  amount: 100,
  category: 'Food',
  note: '',
  ...over,
});

const NOV = { y: 2026, m: 10 };

describe('largestRemainder', () => {
  it('rounds to integers that sum to exactly 100', () => {
    expect(largestRemainder([1, 1, 1])).toEqual([34, 33, 33]);
    expect(largestRemainder([2, 1])).toEqual([67, 33]);
    expect(largestRemainder([0, 0])).toEqual([0, 0]);
  });

  it('gives ties to the earlier (higher-ranked) value', () => {
    expect(largestRemainder([1, 1, 1, 1, 1, 1])).toEqual([17, 17, 17, 17, 16, 16]);
  });
});

describe('buildRecap', () => {
  it('ranks the top 5 expense categories with percentages of expense', () => {
    const entries = [
      tx({ category: 'Food', amount: 380 }),
      tx({ category: 'Cafe', amount: 200 }),
      tx({ category: 'Transport', amount: 150 }),
      tx({ category: 'Bills', amount: 120 }),
      tx({ category: 'Fun', amount: 100 }),
      tx({ category: 'Gifts', amount: 30 }),
      tx({ category: 'Misc', amount: 20 }),
      tx({ type: 'income', category: 'Salary', amount: 5000 }),
      tx({ m: 9, category: 'Food', amount: 9999 }), // another month
    ];
    const recap = buildRecap(entries, NOV);
    expect(recap.rows.map((r) => [r.category, r.percent])).toEqual([
      ['Food', 38],
      ['Cafe', 20],
      ['Transport', 15],
      ['Bills', 12],
      ['Fun', 10],
    ]);
    // The rest folds into one "other" line so the receipt still adds to 100.
    expect(recap.other).toEqual({ total: 50, percent: 5 });
    expect(recap.rows.reduce((s, r) => s + r.percent, 0) + recap.other!.percent).toBe(100);
    expect(recap.expenseTotal).toBe(1000);
    expect(recap.incomeTotal).toBe(5000);
    expect(recap.rows[0].total).toBe(380);
  });

  it('has no other line with 5 or fewer categories, and still sums to 100', () => {
    const recap = buildRecap(
      [tx({ category: 'A', amount: 1 }), tx({ category: 'B', amount: 1 }), tx({ category: 'C', amount: 1 })],
      NOV,
    );
    expect(recap.other).toBeNull();
    expect(recap.rows.map((r) => r.percent)).toEqual([34, 33, 33]);
  });

  it('counts distinct logged days, ignoring projected repeat occurrences', () => {
    const entries = [
      tx({ day: 1 }),
      tx({ day: 1 }),
      tx({ day: 5, type: 'income', category: 'Salary' }),
      tx({
        day: 9,
        occurrence: {
          ruleId: 'r',
          scheduled: { y: 2026, m: 10, day: 9 },
          weekendShift: 'off',
        },
      }),
    ];
    const recap = buildRecap(entries, NOV);
    expect(recap.daysLogged).toBe(2);
    expect(recap.daysTotal).toBe(30);
  });

  it('counts the current month only up to today', () => {
    const recap = buildRecap([tx({ day: 2 })], NOV, { y: 2026, m: 10, day: 12 });
    expect(recap.daysTotal).toBe(12);
    // A past month keeps its full length.
    expect(buildRecap([], { y: 2026, m: 9 }, { y: 2026, m: 10, day: 12 }).daysTotal).toBe(31);
  });

  describe('vibe', () => {
    it('names the top category era when it leads', () => {
      const recap = buildRecap(
        [tx({ category: 'Cafe', amount: 500 }), tx({ category: 'Food', amount: 300 })],
        NOV,
      );
      expect(recap.vibe).toEqual({ kind: 'era', category: 'Cafe' });
    });

    it('calls a spread-out month balanced', () => {
      const entries = ['A', 'B', 'C', 'D', 'E', 'F'].map((category, i) =>
        tx({ category, amount: 100 + i }),
      );
      expect(buildRecap(entries, NOV).vibe).toEqual({ kind: 'balanced' });
    });

    it('is quiet with no spending', () => {
      const recap = buildRecap([tx({ type: 'income', category: 'Salary' })], NOV);
      expect(recap.rows).toEqual([]);
      expect(recap.vibe).toEqual({ kind: 'quiet' });
    });
  });
});
