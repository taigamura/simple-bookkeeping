/**
 * Day list C2 (owner pick, 2026-12-18, design canvas "C2 · Adapts to the day"):
 * the selected day reads as a receipt, and the month gives up room only when
 * the day needs it. Simplified 2026-12-19 (owner: "still a bit crammed"):
 * rows are category · note · amount (no time), the day total sits in the
 * receipt's header (no rules, no count, no footer), and the folded month stays
 * full width with shorter cells (the In/Out/Net strip slides away), the two
 * sizes morphing into each other rather than cutting.
 *
 *  - a quiet day keeps the full-size month (46pt cells, In/Out/Net strip above);
 *  - a day whose receipt would not fit under that month folds the month to
 *    full-width ~32pt cells, so every row of the day is on screen at once.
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
  await expectSimpleReceipt(page, '−¥2,000');
  // No blank band: the pager is as tall as this (5-week) month, not a 6-week neighbour.
  await expect(async () => {
    const pager = (await page.locator('[data-testid="month-pager"]:visible').boundingBox())!;
    const r = (await receipt.boundingBox())!;
    expect(r.y - (pager.y + pager.height)).toBeLessThan(24);
  }).toPass({ timeout: 3_000 });
  await expect(page).toHaveScreenshot('day-ledger-quiet.png', { maxDiffPixelRatio: 0.01 });
});

/** Rows carry no time; the total is in the header, level with the date; no footer. */
async function expectSimpleReceipt(page: Page, total: string) {
  const receipt = page.locator('[data-testid="day-receipt"]:visible');
  const t = page.locator('[data-testid="receipt-total"]:visible');
  await expect(t).toContainText(total);
  const tb = (await t.boundingBox())!;
  const rb = (await receipt.boundingBox())!;
  const first = (await page.locator('[data-testid="ledger-row"]:visible').first().boundingBox())!;
  expect(tb.y + tb.height, 'total sits in the header, above the rows').toBeLessThanOrEqual(first.y + 1);
  expect(rb.x + rb.width - (tb.x + tb.width), 'total right-aligned').toBeLessThan(24);
  await expect(receipt).not.toContainText('12:00');
  await expect(receipt).not.toContainText(/total|items/i);
}

/** Week-row heights, sampled every frame from now until `stop()`. */
async function sampleRowHeights(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __h: number[]; __raf: number };
    w.__h = [];
    const tick = () => {
      for (const el of document.querySelectorAll('[data-testid="calendar-week"]')) {
        const b = el.getBoundingClientRect();
        if (b.width > 0 && b.left >= 0 && b.right <= window.innerWidth) w.__h.push(b.height);
      }
      w.__raf = requestAnimationFrame(tick);
    };
    tick();
  });
  return async () =>
    page.evaluate(() => {
      const w = window as unknown as { __h: number[]; __raf: number };
      cancelAnimationFrame(w.__raf);
      return w.__h;
    });
}

test('busy day: month folds to full-width short cells, all rows visible', async ({ page }) => {
  await load(page);
  const stop = await sampleRowHeights(page);
  await (await visibleDay(page, 10)).click();
  await expect(page.locator('[data-testid="ledger-row"]:visible')).toHaveCount(9);

  await expect(async () => {
    const d10 = await cellBox(page, 10);
    expect(d10.height, 'compact cells').toBeLessThanOrEqual(32);
  }).toPass({ timeout: 3_000 });
  await page.waitForTimeout(600);
  const heights = await stop();
  expect(
    heights.some((h) => h > 32.5 && h < 45.5),
    `the month morphs between sizes (saw ${[...new Set(heights.map(Math.round))].join(',')})`,
  ).toBe(true);
  // 2026-12-19 (owner: "dates and dots a little crammed"): in a short cell the
  // number and dot shrink, so they sit with air above and below.
  for (const d of [9, 10]) {
    const cell = await visibleDay(page, d);
    const c = (await cell.boundingBox())!;
    const num = cell.getByTestId('day-number');
    const n = (await num.boundingBox())!;
    const size = await num.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size, 'compact day number is smaller').toBeLessThanOrEqual(11.5);
    expect(n.y - c.y, `day ${d}: room above the number`).toBeGreaterThanOrEqual(5);
  }
  const sat = await cellBox(page, 11);
  const sun = await cellBox(page, 5);
  expect(sat.x + sat.width - sun.x, 'folded grid still spans the screen width').toBeGreaterThan(300);
  const stripHeights = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="month-strip"]')]
      .map((el) => el.getBoundingClientRect())
      .filter((b) => b.width > 0)
      .map((b) => b.height),
  );
  expect(stripHeights.length).toBeGreaterThan(0);
  expect(Math.max(...stripHeights), 'the In/Out/Net strip has slid away').toBeLessThan(2);

  const bar = (await page.getByTestId('tab-bar').boundingBox())!;
  const rows = await page.locator('[data-testid="ledger-row"]:visible').all();
  const last = (await rows[rows.length - 1].boundingBox())!;
  expect(last.y + last.height, 'the 9th row is on screen, above the bar').toBeLessThanOrEqual(bar.y);
  await expectSimpleReceipt(page, '−¥6,300');
  await expect(page).toHaveScreenshot('day-ledger-busy.png', { maxDiffPixelRatio: 0.01 });

  // Back to a quiet day: the month opens up again.
  await (await visibleDay(page, 3)).click();
  await expect(async () => {
    expect((await cellBox(page, 3)).height).toBeGreaterThanOrEqual(44);
  }).toPass({ timeout: 3_000 });
});

test('empty day: the receipt says so, month stays full size', async ({ page }) => {
  await load(page);
  await (await visibleDay(page, 15)).click();
  await expect(page.locator('[data-testid="day-receipt"]:visible')).toContainText('No entries this day');
  await expect(page.locator('[data-testid="ledger-row"]:visible')).toHaveCount(0);
  expect((await cellBox(page, 15)).height).toBeGreaterThanOrEqual(44);
});
