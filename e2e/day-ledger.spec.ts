/**
 * Day list C2 (owner pick, 2026-12-18, design canvas "C2 · Adapts to the day"):
 * the selected day reads as a receipt (one-line rows: time · category · note ·
 * amount, TOTAL at the foot), and the month gives up room only when the day
 * needs it:
 *
 *  - a quiet day keeps the full-size month (46pt cells, In/Out/Net strip above);
 *  - a day whose receipt would not fit under that month folds the month to a
 *    compact grid (~30pt cells) with the totals stacked beside it, so every row
 *    of the day is on screen at once.
 *
 * Geometry is read off the real web layout; the fold point depends on the
 * screen height, so the busy day here has enough rows to need it on the 932pt
 * test viewport.
 */
import { expect, test, type Page } from '@playwright/test';

import { OPEN_TIMEOUT, visibleDay } from './app';
import { expenseOn, seed } from './seed';

const JULY_3 = new Date('2026-07-03T10:00:00');
const CATS = ['Food', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment'];

async function load(page: Page) {
  const entries = [
    expenseOn(2026, 6, 3, 800, 'Food'),
    expenseOn(2026, 6, 3, 1200, 'Transport'),
    ...Array.from({ length: 9 }, (_, i) => expenseOn(2026, 6, 10, 300 + i * 100, CATS[i % CATS.length])),
  ];
  await seed(page, {
    entries,
    moments: { switchSheetSeen: true, seen: ['first-entry'], lastOpenMonth: null },
  });
  await page.clock.install({ time: JULY_3 });
  await page.goto('/');
  await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
  await expect(page.getByTestId('tab-bar')).toBeVisible();
}

/** The fold re-measures the pager, which briefly remounts its list: retry. */
async function cellBox(page: Page, day: number) {
  let box: { x: number; y: number; width: number; height: number } | null = null;
  await expect(async () => {
    box = await (await visibleDay(page, day)).boundingBox();
    expect(box).not.toBeNull();
  }).toPass({ timeout: 3_000 });
  return box!;
}

test('quiet day: full-size month, receipt below with every row and the total', async ({ page }) => {
  await load(page);
  const receipt = page.locator('[data-testid="day-receipt"]:visible');
  await expect(receipt).toBeVisible();
  await expect(page.locator('[data-testid="ledger-row"]:visible')).toHaveCount(2);

  const d3 = await cellBox(page, 3);
  const d4 = await cellBox(page, 4);
  expect(d3.height, 'roomy cells').toBeGreaterThanOrEqual(44);
  const sat = await cellBox(page, 4); // Jul 4 2026 is a Saturday: rightmost column
  const sun = await cellBox(page, 5);
  expect(sat.x + sat.width - sun.x, 'grid spans the screen width').toBeGreaterThan(300);
  expect(d4.y).toBeCloseTo(d3.y, 0);

  // One-line rows, total on screen, nothing under the bar.
  const bar = (await page.getByTestId('tab-bar').boundingBox())!;
  for (const row of await page.locator('[data-testid="ledger-row"]:visible').all()) {
    const r = (await row.boundingBox())!;
    expect(r.height, 'ledger rows are one line').toBeLessThanOrEqual(44);
    expect(r.y + r.height).toBeLessThanOrEqual(bar.y);
  }
  await expect(page.locator('[data-testid="receipt-total"]:visible')).toContainText('−¥2,000');
  await expect(page.locator('[data-testid="month-stats"]:visible')).toHaveCount(0);
  // No blank band: the pager is as tall as this (5-week) month, not a 6-week neighbour.
  await expect(async () => {
    const pager = (await page.locator('[data-testid="month-pager"]:visible').boundingBox())!;
    const r = (await receipt.boundingBox())!;
    expect(r.y - (pager.y + pager.height)).toBeLessThan(24);
  }).toPass({ timeout: 3_000 });
  await expect(page).toHaveScreenshot('day-ledger-quiet.png', { maxDiffPixelRatio: 0.01 });
});

test('busy day: month folds compact, totals move beside it, all rows visible', async ({ page }) => {
  await load(page);
  await (await visibleDay(page, 10)).click();
  await expect(page.locator('[data-testid="ledger-row"]:visible')).toHaveCount(9);

  await expect(async () => {
    const d10 = await cellBox(page, 10);
    expect(d10.height, 'compact cells').toBeLessThanOrEqual(32);
  }).toPass({ timeout: 3_000 });
  const sat = await cellBox(page, 11);
  const stats = (await page.locator('[data-testid="month-stats"]:visible').boundingBox())!;
  expect(stats.x, 'totals sit to the right of the month').toBeGreaterThanOrEqual(sat.x + sat.width);

  const bar = (await page.getByTestId('tab-bar').boundingBox())!;
  const rows = await page.locator('[data-testid="ledger-row"]:visible').all();
  const last = (await rows[rows.length - 1].boundingBox())!;
  expect(last.y + last.height, 'the 9th row is on screen, above the bar').toBeLessThanOrEqual(bar.y);
  await expect(page.locator('[data-testid="receipt-total"]:visible')).toContainText('−¥6,300');
  await expect(page).toHaveScreenshot('day-ledger-busy.png', { maxDiffPixelRatio: 0.01 });

  // Back to a quiet day: the month opens up again.
  await (await visibleDay(page, 3)).click();
  await expect(async () => {
    expect((await cellBox(page, 3)).height).toBeGreaterThanOrEqual(44);
  }).toPass({ timeout: 3_000 });
  await expect(page.locator('[data-testid="month-stats"]:visible')).toHaveCount(0);
});

test('empty day: the receipt says so, month stays full size', async ({ page }) => {
  await load(page);
  await (await visibleDay(page, 15)).click();
  await expect(page.locator('[data-testid="day-receipt"]:visible')).toContainText('No entries this day');
  await expect(page.locator('[data-testid="ledger-row"]:visible')).toHaveCount(0);
  expect((await cellBox(page, 15)).height).toBeGreaterThanOrEqual(44);
});
