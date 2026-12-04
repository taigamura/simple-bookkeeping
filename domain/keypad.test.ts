/**
 * K-D (PRD suito-1.2): the Entry hero shows the operand being typed, a dim
 * chain line holds everything before it, and a preview evaluates the whole
 * expression once it has two operands.
 */
import { formatChain, previewValue, splitExpression, tokenize } from './keypad';

describe('tokenize', () => {
  it('splits operands and operators in order', () => {
    expect(tokenize('1200+300×2')).toEqual(['1200', '+', '300', '×', '2']);
  });
  it('keeps a trailing operator as its own token', () => {
    expect(tokenize('1200+')).toEqual(['1200', '+']);
  });
  it('is empty for an empty string', () => {
    expect(tokenize('')).toEqual([]);
  });
});

describe('splitExpression', () => {
  it('puts a lone operand in the hero with no chain', () => {
    expect(splitExpression('1200')).toEqual({
      chain: [],
      current: '1200',
      pendingOperator: false,
      operands: 1,
      tokenCount: 1,
    });
  });

  it('after an operator the hero holds that operator, the chain the rest', () => {
    expect(splitExpression('1200+300×')).toEqual({
      chain: ['1200', '+', '300'],
      current: '×',
      pendingOperator: true,
      operands: 2,
      tokenCount: 4,
    });
  });

  it('the chain ends with the operator before the operand being typed', () => {
    expect(splitExpression('1200+300×2')).toMatchObject({
      chain: ['1200', '+', '300', '×'],
      current: '2',
      pendingOperator: false,
      operands: 3,
      tokenCount: 5,
    });
  });

  it('an empty string is an empty operand', () => {
    expect(splitExpression('')).toMatchObject({ chain: [], current: '', operands: 0, tokenCount: 0 });
  });
});

describe('formatChain', () => {
  it('groups thousands and spaces the operators', () => {
    expect(formatChain(['1200', '+', '300', '×'])).toBe('1,200 + 300 ×');
  });
  it('is empty for no tokens', () => {
    expect(formatChain([])).toBe('');
  });
});

describe('previewValue', () => {
  it('is null below two operands', () => {
    expect(previewValue('')).toBeNull();
    expect(previewValue('1200')).toBeNull();
    expect(previewValue('1200+')).toBeNull();
  });

  it('evaluates with × ÷ precedence', () => {
    expect(previewValue('1200+300×2')).toBe(1800);
  });

  it('strips a trailing operator before evaluating', () => {
    expect(previewValue('1200+300×')).toBe(1500);
  });

  it('reports 0 for a non-positive result, like amountValue', () => {
    expect(previewValue('100−300')).toBe(0);
  });
});
