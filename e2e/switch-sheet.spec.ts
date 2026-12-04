/**
 * I-E — "Switch in 30 seconds" (PRD suito-1.2).
 *
 * Runs on a genuinely fresh install (`storageState: FRESH`; the suite default
 * marks first-run moments seen). The sheet must show once, on first launch
 * with an empty ledger, and run the existing CSV import pipeline from its
 * Choose file button. Settings marks Import/Export "NEW" for 1.2.0, and the
 * export downloads as `suito-export.csv`.
 */
import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import {
  OPEN_TIMEOUT,
  center,
  expectSheetGone,
  expectSheetOpen,
  sheet,
  tapAt,
} from './app';
import { FRESH, expenseOn, seed } from './seed';

const MF_CSV = path.join(__dirname, '..', 'fixtures', 'moneyforward-me', 'web-monthly.synthetic.csv');

async function boot(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
}

test.describe('fresh install', () => {
  test.use({ storageState: FRESH });

  test('shows once on first launch: title, three steps, both actions inside the sheet', async ({ page }) => {
    await boot(page);
    await expectSheetOpen(page, 'switch-sheet');
    const s = sheet(page, 'switch-sheet');
    await expect(s.getByText('Switch in 30 seconds', { exact: true })).toBeVisible();
    for (const n of ['1', '2', '3']) {
      await expect(s.getByTestId(`switch-step-${n}`)).toBeVisible();
    }
    const box = (await s.boundingBox())!;
    for (const label of ['Choose file', 'Start fresh']) {
      const b = (await s.getByLabel(label, { exact: true }).boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(box.y);
      expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height);
      expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    }
    // Numbered badges line up in one column.
    const xs = await Promise.all(
      ['1', '2', '3'].map(async (n) => (await s.getByTestId(`switch-step-${n}-badge`).boundingBox())!.x),
    );
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(1);
    await page.waitForTimeout(400);
    await expect(page).toHaveScreenshot('switch-sheet.png');

    await tapAt(page, await center(s.getByLabel('Start fresh', { exact: true })));
    await expectSheetGone(page, 'switch-sheet');
    await page.reload();
    await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
    await page.waitForTimeout(1_000);
    await expect(sheet(page, 'switch-sheet')).toBeHidden();
  });

  test('Choose file runs the import pipeline', async ({ page }) => {
    await boot(page);
    await expectSheetOpen(page, 'switch-sheet');
    let dialogText = '';
    page.on('dialog', (d) => {
      dialogText = d.message();
      void d.accept();
    });
    const chooser = page.waitForEvent('filechooser');
    await sheet(page, 'switch-sheet').getByLabel('Choose file', { exact: true }).click();
    await (await chooser).setFiles(MF_CSV);
    await expect.poll(() => dialogText).toContain('MoneyForward');
    await expectSheetGone(page, 'switch-sheet');
    // Imported July 2026 rows land in the ledger.
    const stored = await page.evaluate(() => localStorage.getItem('kaji:state:v1'));
    await expect.poll(async () =>
      JSON.parse((await page.evaluate(() => localStorage.getItem('kaji:state:v1'))) ?? stored ?? '{}')
        .state?.entries?.length ?? 0,
    ).toBeGreaterThan(0);
  });
});

test('never shown when the ledger already has entries', async ({ page }) => {
  await seed(page, { entries: [expenseOn(2026, 10, 3, 800)] });
  await boot(page);
  await page.waitForTimeout(1_000);
  await expect(sheet(page, 'switch-sheet')).toBeHidden();
});

test('Settings marks Import and Export NEW; export downloads suito-export.csv', async ({ page }) => {
  await boot(page);
  await page.getByLabel('Settings', { exact: true }).click();
  await expectSheetOpen(page, 'settings-sheet');
  const s = sheet(page, 'settings-sheet');
  for (const label of ['Export data', 'Import data']) {
    const row = s.getByLabel(label, { exact: true });
    await row.scrollIntoViewIfNeeded();
    const badge = row.getByTestId('new-badge');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText('NEW');
    const r = (await row.boundingBox())!;
    const b = (await badge.boundingBox())!;
    // Right-aligned inside the row, vertically centred on it.
    expect(b.x + b.width).toBeLessThanOrEqual(r.x + r.width);
    expect(r.x + r.width - (b.x + b.width)).toBeLessThanOrEqual(24);
    expect(Math.abs(b.y + b.height / 2 - (r.y + r.height / 2))).toBeLessThanOrEqual(1.5);
  }
  const exportRow = s.getByLabel('Export data', { exact: true });
  await expect(exportRow).toHaveScreenshot('settings-export-new.png');

  const download = page.waitForEvent('download');
  await exportRow.click();
  expect((await download).suggestedFilename()).toBe('suito-export.csv');
});
