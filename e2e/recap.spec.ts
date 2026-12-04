/**
 * R-C visual gate (PRD suito-1.2): the shareable monthly receipt.
 *
 * Seeding as in `ai.spec.ts`: the clock starts at 3 July 2026 and Settings >
 * "Load sample data" fills June 2026, which also moves the shared cursor to
 * June, so the Summary tab opens on the sample month.
 *
 * Geometry: the receipt is exactly 9:16, horizontally centred in the sheet,
 * and fully on screen above the Share button. Behaviour: private by default
 * (percentages, no ¥), "Show amounts" adds yen, and on web the Share button
 * downloads a 1080×1920 PNG. Each baseline PNG was opened and inspected
 * before it was accepted.
 */
import { readFileSync } from 'node:fs';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { OPEN_TIMEOUT, expectSheetOpen } from './app';

const JULY_3 = new Date('2026-07-03T10:00:00');
const TOL = 1.5;

async function load(page: Page, query = '') {
  await page.clock.install({ time: JULY_3 });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto(`/${query}`);
  await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
  await expect(page.getByLabel('Add entry', { exact: true })).toBeVisible();
  await page.getByLabel('Settings', { exact: true }).first().click();
  await expectSheetOpen(page, 'settings-sheet');
  await page.getByLabel('Load sample data', { exact: true }).click();
  await expect(page.getByTestId('settings-sheet')).toBeHidden({ timeout: OPEN_TIMEOUT });
  await page.getByRole('tab', { name: 'Summary', exact: true }).click();
  await expect(page.getByText('June 2026').first()).toBeVisible();
}

async function box(locator: Locator) {
  await expect(locator).toBeVisible({ timeout: OPEN_TIMEOUT });
  return (await locator.boundingBox())!;
}

async function openRecap(page: Page) {
  await page.getByLabel('Share monthly receipt', { exact: true }).first().click({ timeout: OPEN_TIMEOUT });
  const sheet = page.getByTestId('recap-sheet');
  await expect(sheet).toBeVisible({ timeout: OPEN_TIMEOUT });
  return sheet;
}

/** Waits for the staggered entrance to land so geometry and pixels are final. */
async function settled(page: Page) {
  const receipt = page.getByTestId('recap-receipt');
  await expect(async () => {
    const a = await receipt.boundingBox();
    await page.waitForTimeout(150);
    const b = await receipt.boundingBox();
    expect(a).toEqual(b);
  }).toPass({ timeout: OPEN_TIMEOUT });
  await expect(page.getByTestId('recap-footer')).toHaveCSS('opacity', '1');
}

test('Share on the Summary month opens a 9:16 receipt, centred, percentages only', async ({ page }) => {
  await load(page);
  const sheet = await openRecap(page);
  await settled(page);

  const receipt = page.getByTestId('recap-receipt');
  const r = await box(receipt);
  const s = await box(sheet);
  const viewport = page.viewportSize()!;

  expect(Math.abs(r.width / r.height - 9 / 16), 'receipt is 9:16').toBeLessThan(0.005);
  expect(
    Math.abs(r.x + r.width / 2 - (s.x + s.width / 2)),
    'receipt centred in the sheet',
  ).toBeLessThan(TOL);
  expect(r.y, 'receipt top on screen').toBeGreaterThanOrEqual(s.y);
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.x + r.width).toBeLessThanOrEqual(viewport.width);

  const share = page.getByRole('button', { name: 'Save image', exact: true });
  const b = await box(share);
  expect(b.y, 'Share button sits below the receipt').toBeGreaterThanOrEqual(r.y + r.height);
  expect(b.y + b.height, 'Share button on screen').toBeLessThanOrEqual(viewport.height);

  await expect(receipt.getByText('SUITO · MONTHLY RECEIPT')).toBeVisible();
  await expect(receipt.getByText('JUNE 2026')).toBeVisible();
  await expect(receipt.getByText('DAYS LOGGED')).toBeVisible();
  await expect(receipt.getByText('THANK YOU · SUITO')).toBeVisible();
  await expect(receipt.getByTestId('recap-qr')).toBeVisible();
  // Private by default: percentages, never yen.
  const text = (await receipt.innerText()).replace(/\s+/g, ' ');
  expect(text).toMatch(/\d+%/);
  expect(text).not.toContain('¥');

  // The top-5 percentages (+ "other") add to exactly 100.
  const percents = await receipt.getByTestId('recap-percent').allInnerTexts();
  expect(percents.length).toBeGreaterThan(0);
  expect(percents.length).toBeLessThanOrEqual(6);
  expect(percents.reduce((sum, p) => sum + parseInt(p, 10), 0)).toBe(100);

  await expect(sheet).toHaveScreenshot('recap-sheet-private-light.png', { maxDiffPixelRatio: 0.01 });
});

test('Show amounts adds yen to the receipt', async ({ page }) => {
  await load(page);
  await openRecap(page);
  await settled(page);
  const receipt = page.getByTestId('recap-receipt');
  const before = await box(receipt);

  await page.getByRole('switch', { name: 'Show amounts' }).click();
  await expect(receipt.getByText(/¥[\d,]+/).first()).toBeVisible();
  await expect(receipt.getByText('TOTAL SPENT')).toBeVisible();
  await settled(page);

  const after = await box(receipt);
  expect(after, 'toggling amounts never resizes the receipt').toEqual(before);
  await expect(page.getByTestId('recap-sheet')).toHaveScreenshot('recap-sheet-amounts-light.png', {
    maxDiffPixelRatio: 0.01,
  });
});

test('web Share downloads a 1080×1920 PNG', async ({ page }) => {
  await load(page);
  await openRecap(page);
  await settled(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save image', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('suito-receipt-2026-06.png');
  const png = readFileSync((await download.path())!);
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
  expect(png.readUInt32BE(16), 'width').toBe(1080);
  expect(png.readUInt32BE(20), 'height').toBe(1920);
});

test('the monthly letter card offers Share too', async ({ page }) => {
  await load(page, '?ai=fake');
  // The letter about June shows on July's Summary; a second tab tap jumps to now.
  await page.getByRole('tab', { name: 'Summary', exact: true }).click();
  await expect(page.getByText('July 2026').first()).toBeVisible();
  const letter = page.getByTestId('ai-letter');
  await expect(letter).toBeVisible({ timeout: OPEN_TIMEOUT });
  await letter.getByRole('button', { name: 'Share monthly receipt', exact: true }).click();
  const receipt = page.getByTestId('recap-receipt');
  await expect(receipt).toBeVisible({ timeout: OPEN_TIMEOUT });
  // The letter is about June, so the receipt is June's, not the cursor's July.
  await expect(receipt.getByText('JUNE 2026')).toBeVisible();
});

test.describe('dark appearance', () => {
  test.use({ colorScheme: 'dark' });

  test('the receipt stays paper on a dark sheet', async ({ page }) => {
    await load(page);
    const sheet = await openRecap(page);
    await settled(page);
    await expect(sheet).toHaveScreenshot('recap-sheet-private-dark.png', { maxDiffPixelRatio: 0.01 });
  });
});
