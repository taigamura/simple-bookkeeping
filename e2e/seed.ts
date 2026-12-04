/**
 * Persisted-state seeding for the 1.2.0 moments specs (milestones, switch
 * sheet). Same mechanism as `ai-calendar.spec.ts`: write the store's own
 * envelope to `kaji:state:v1` (AsyncStorage on web = localStorage) before the
 * app boots, only on the first document so a reload sees what the app saved.
 *
 * `QUIET_FIRST_RUN` is the default `storageState` in playwright.config.ts: an
 * empty ledger whose first-run moments (the "Switch in 30 seconds" sheet and
 * the first-entry milestone) are already marked seen, so the older specs that
 * cold-load an empty ledger and save entries keep testing what they always
 * tested. Specs about those moments opt out with `test.use({ storageState: FRESH })`.
 * It also owns "Remove ads", so the banner (ADR-0009) only shows in the specs
 * that ask for it (`withAds`).
 */
import type { Page } from '@playwright/test';

export const STATE_KEY = 'kaji:state:v1';

export const DEFAULT_CATS = {
  expCats: ['Food', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment'],
  incCats: ['Salary', 'Bonus', 'Gift', 'Other'],
};

/** Seeded ledgers own "Remove ads" unless the state says otherwise (ADR-0009). */
export function envelope(state: Record<string, unknown>) {
  return {
    version: 1,
    state: { theme: 'system', entries: [], ...DEFAULT_CATS, adsRemoved: true, ...state },
  };
}

export const QUIET_FIRST_RUN_BLOB = JSON.stringify(
  envelope({
    moments: { switchSheetSeen: true, seen: ['first-entry'], lastOpenMonth: null },
    // Ads removed (envelope's default): specs that aren't about the banner
    // (ADR-0009) keep the geometry they were written against.
  }),
);

export function quietFirstRun(origin: string) {
  return {
    cookies: [],
    origins: [{ origin, localStorage: [{ name: STATE_KEY, value: QUIET_FIRST_RUN_BLOB }] }],
  };
}

/** Quiet first run, but with ads (Remove ads not owned): e2e/ads.spec.ts. */
export function withAds(origin: string) {
  const blob = JSON.stringify(
    envelope({
      moments: { switchSheetSeen: true, seen: ['first-entry'], lastOpenMonth: null },
      adsRemoved: false,
    }),
  );
  return { cookies: [], origins: [{ origin, localStorage: [{ name: STATE_KEY, value: blob }] }] };
}

/** A genuinely new install: nothing in storage. */
export const FRESH = { cookies: [], origins: [] };

let seq = 0;
/** One expense entry in the store's persisted shape. */
export function expenseOn(y: number, m: number, day: number, amount: number, category = 'Food') {
  return {
    id: `seed-${seq++}`,
    timestamp: new Date(Date.UTC(y, m, day, 3)).toISOString(),
    y,
    m,
    day,
    type: 'expense',
    amount,
    category,
    note: '',
    repeat: 'never',
  };
}

/** Seed `state` on the first document only (a reload keeps what the app saved). */
export async function seed(page: Page, state: Record<string, unknown>) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, value);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STATE_KEY, JSON.stringify(envelope(state))] as const,
  );
}
