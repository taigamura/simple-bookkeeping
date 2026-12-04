/**
 * `adsRemoved` (ADR-0009): additive, migration-safe, and never taken from a
 * backup file's opinion of the ledger shape.
 */
import { DEFAULT_STATE, normalizePersistedState } from './schema';

const base = {
  theme: 'system',
  entries: [],
  expCats: ['Food'],
  incCats: ['Salary'],
};

describe('adsRemoved', () => {
  it('defaults to false', () => {
    expect(DEFAULT_STATE.adsRemoved).toBe(false);
  });

  it('fills false for blobs written before it shipped', () => {
    expect(normalizePersistedState(base)?.adsRemoved).toBe(false);
  });

  it('keeps an owned entitlement', () => {
    expect(normalizePersistedState({ ...base, adsRemoved: true })?.adsRemoved).toBe(true);
  });

  it('degrades a malformed value to false without rejecting the ledger', () => {
    const state = normalizePersistedState({ ...base, adsRemoved: 'yes' });
    expect(state).not.toBeNull();
    expect(state?.adsRemoved).toBe(false);
  });
});
