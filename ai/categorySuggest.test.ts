/**
 * C-C (PRD suito-1.2): pick the most likely *existing* category from the note.
 * Order: on-device parse (when present) → history → keyword table.
 */
import { suggestCategory, type SuggestHistoryItem } from './categorySuggest';

const EXP = ['Food', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment'];
const INC = ['Salary', 'Bonus', 'Gift', 'Other'];

const h = (note: string, category: string, type: 'expense' | 'income' = 'expense'): SuggestHistoryItem => ({
  note,
  category,
  type,
});

describe('suggestCategory', () => {
  it('returns null for an empty note', () => {
    expect(suggestCategory({ note: '  ', type: 'expense', categories: EXP, history: [] })).toBeNull();
  });

  it('history: an exact (case/space-insensitive) note match wins', () => {
    const history = [h('Lawson', 'Shopping'), h('lawson ', 'Shopping'), h('Lawson', 'Food')];
    expect(suggestCategory({ note: 'LAWSON', type: 'expense', categories: EXP, history })).toBe('Shopping');
  });

  it('history: a fuzzy containment match is used when nothing matches exactly', () => {
    const history = [h('Netflix monthly', 'Entertainment')];
    expect(suggestCategory({ note: 'netflix', type: 'expense', categories: EXP, history })).toBe(
      'Entertainment',
    );
  });

  it('history ignores entries of the other type and categories no longer in the list', () => {
    const history = [h('pay', 'Salary', 'income'), h('pay', 'Gone')];
    expect(suggestCategory({ note: 'pay', type: 'expense', categories: EXP, history })).toBeNull();
  });

  it('history beats the keyword table', () => {
    const history = [h('train', 'Bills')];
    expect(suggestCategory({ note: 'train', type: 'expense', categories: EXP, history })).toBe('Bills');
  });

  it.each([
    ['train to Shibuya', 'Transport'],
    ['Lunch with Ken', 'Food'],
    ['ランチ', 'Food'],
    ['電車', 'Transport'],
    ['家賃', 'Bills'],
    ['病院', 'Health'],
    ['映画', 'Entertainment'],
    ['飲み会', 'Entertainment'],
    ['ユニクロ', 'Shopping'],
  ])('keyword table: %s → %s', (note, expected) => {
    expect(suggestCategory({ note, type: 'expense', categories: EXP, history: [] })).toBe(expected);
  });

  it('keyword table for income', () => {
    expect(suggestCategory({ note: '給料', type: 'income', categories: INC, history: [] })).toBe('Salary');
    expect(suggestCategory({ note: 'birthday gift', type: 'income', categories: INC, history: [] })).toBe('Gift');
  });

  it('English keywords match whole words only', () => {
    // "bus" must not fire inside "business".
    expect(suggestCategory({ note: 'business', type: 'expense', categories: EXP, history: [] })).toBeNull();
  });

  it('keyword suggestions only name categories still in the list', () => {
    expect(
      suggestCategory({ note: 'train', type: 'expense', categories: ['Food', 'Rent'], history: [] }),
    ).toBeNull();
  });

  it('an on-device parse category overrides history and keywords when it exists in the list', () => {
    expect(
      suggestCategory({
        note: 'train',
        type: 'expense',
        categories: EXP,
        history: [h('train', 'Bills')],
        parsed: { category: 'Health' },
      }),
    ).toBe('Health');
  });

  it('a parse category that is not in the list is ignored', () => {
    expect(
      suggestCategory({ note: 'train', type: 'expense', categories: EXP, history: [], parsed: { category: 'Nope' } }),
    ).toBe('Transport');
  });
});
