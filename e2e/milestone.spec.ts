/**
 * M-B — milestone confetti card (PRD suito-1.2, ADR-0007 rule 5).
 *
 * Seeding: the store's own persisted envelope (e2e/seed.ts); clock pinned
 * with `clock.install` (time flows). Every milestone is reached the way a user
 * reaches it — saving through the Entry sheet, or opening the app in a new
 * month — no test hooks.
 *
 * Geometry: the card is centred in the app frame and fully on screen; the
 * Entry sheet is gone whenever the card shows. Screenshot: the card at rest
 * after the confetti has fallen (2.2 s), before the 4 s auto-dismiss.
 */
import { expect, test, type Page } from '@playwright/test';

import { OPEN_TIMEOUT, center, expectSheetGone, expectSheetOpen, sheet, tapAt } from './app';
import { FRESH, expenseOn, seed } from './seed';

const DEC_4 = new Date('2026-12-04T10:00:00');
const TOL = 2;

async function boot(page: Page) {
  await page.clock.install({ time: DEC_4 });
  await page.goto('/');
  await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
  await expect(page.getByLabel('Add entry', { exact: true })).toBeVisible();
}

async function saveFiveYen(page: Page) {
  await tapAt(page, await center(page.getByLabel('Add entry', { exact: true })));
  await expectSheetOpen(page, 'entry-sheet');
  const s = sheet(page, 'entry-sheet');
  await tapAt(page, await center(s.getByLabel('5', { exact: true })));
  await tapAt(page, await center(s.getByLabel('Add expense', { exact: true })));
}

async function expectCardCentred(page: Page) {
  const card = page.getByTestId('milestone-card');
  await expect(card).toBeVisible({ timeout: OPEN_TIMEOUT });
  // The Entry sheet must already be gone: never celebrate over it.
  await expect(sheet(page, 'entry-sheet')).toBeHidden();
  const frame = (await page.getByTestId('milestone-overlay').boundingBox())!;
  await expect(async () => {
    const b = (await card.boundingBox())!;
    expect(Math.abs(b.x + b.width / 2 - (frame.x + frame.width / 2))).toBeLessThanOrEqual(TOL);
    expect(Math.abs(b.y + b.height / 2 - (frame.y + frame.height / 2))).toBeLessThanOrEqual(TOL);
    expect(b.x).toBeGreaterThanOrEqual(frame.x);
    expect(b.x + b.width).toBeLessThanOrEqual(frame.x + frame.width);
  }).toPass({ timeout: OPEN_TIMEOUT });
}

/** Six logged days, Nov 28 – Dec 3: saving on Dec 4 completes a 7-day run. */
const sixDays = () => ({
  entries: [28, 29, 30].map((d) => expenseOn(2026, 10, d, 800))
    .concat([1, 2, 3].map((d) => expenseOn(2026, 11, d, 800))),
  moments: { switchSheetSeen: true, seen: ['first-entry'], lastOpenMonth: '2026-12' },
});

test.describe('motion on', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('7-day streak: card bounces in centred with confetti, after the sheet closes', async ({ page }) => {
    await seed(page, sixDays());
    await boot(page);
    await saveFiveYen(page);
    await expectSheetGone(page, 'entry-sheet');
    await expectCardCentred(page);
    await expect(page.getByTestId('milestone-card')).toContainText('7-day streak');
    expect(await page.getByTestId('confetti-piece').count()).toBeGreaterThanOrEqual(40);

    // Confetti has fallen (2.2 s) and the bounce settled; the 4 s timer hasn't fired.
    await page.waitForTimeout(2_500);
    await expect(page).toHaveScreenshot('milestone-streak.png', { maxDiffPixelRatio: 0.01 });

    // Tap dismisses.
    await tapAt(page, await center(page.getByTestId('milestone-card')));
    await expect(page.getByTestId('milestone-overlay')).toBeHidden({ timeout: OPEN_TIMEOUT });
  });

  test('the card dismisses itself after 4 s, and the streak never fires twice', async ({ page }) => {
    await seed(page, sixDays());
    await boot(page);
    await saveFiveYen(page);
    await expectCardCentred(page);
    await page.clock.fastForward(4_200);
    await expect(page.getByTestId('milestone-overlay')).toBeHidden({ timeout: OPEN_TIMEOUT });

    // A second save the same day is not a new occurrence.
    await saveFiveYen(page);
    await expectSheetGone(page, 'entry-sheet');
    await page.waitForTimeout(1_000);
    await expect(page.getByTestId('milestone-overlay')).toBeHidden();
  });

  test.describe('fresh install', () => {
    test.use({ storageState: FRESH });

    test('first entry ever gets its card', async ({ page }) => {
      await boot(page);
      // The first-launch switch sheet comes first; start fresh.
      await page.getByLabel('Start fresh', { exact: true }).click();
      await expectSheetGone(page, 'switch-sheet');
      await saveFiveYen(page);
      await expectCardCentred(page);
      await expect(page.getByTestId('milestone-card')).toContainText('First entry');
    });
  });

  test('month closed under budget: card on the first open of the new month, once', async ({ page }) => {
    await seed(page, {
      entries: [expenseOn(2026, 10, 3, 30_000), expenseOn(2026, 10, 18, 12_300)],
      budgetMode: 'total',
      totalBudget: 50_000,
      moments: { switchSheetSeen: true, seen: ['first-entry'], lastOpenMonth: '2026-11' },
    });
    await boot(page);
    await expectCardCentred(page);
    await expect(page.getByTestId('milestone-card')).toContainText('November');
    await expect(page.getByTestId('milestone-card')).toContainText('¥7,700 under budget');
    await page.waitForTimeout(2_500);
    await expect(page).toHaveScreenshot('milestone-under-budget.png', { maxDiffPixelRatio: 0.01 });
    await tapAt(page, await center(page.getByTestId('milestone-card')));
    await expect(page.getByTestId('milestone-overlay')).toBeHidden({ timeout: OPEN_TIMEOUT });

    await page.reload();
    await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
    await page.waitForTimeout(1_500);
    await expect(page.getByTestId('milestone-overlay')).toBeHidden();
  });
});

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the card fades in with no confetti', async ({ page }) => {
    await seed(page, sixDays());
    await boot(page);
    await saveFiveYen(page);
    await expectCardCentred(page);
    expect(await page.getByTestId('confetti-piece').count()).toBe(0);
    await expect(page).toHaveScreenshot('milestone-streak-reduced.png', { maxDiffPixelRatio: 0.01 });
  });
});
