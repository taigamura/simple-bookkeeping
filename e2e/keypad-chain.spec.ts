/**
 * K-D (PRD suito-1.2): the Entry hero shows the operation chain. Typing
 * `1200 + 300 ×` must never blank the amount: the hero holds the operand being
 * typed (or the pending operator, dimmed), a dim chain line above it holds the
 * rest, and a blue `= ¥total` preview sits under it once there are 2+ operands.
 *
 * Geometry is what jest cannot see: chain above hero above preview, all three
 * centred in the sheet.
 */
import { expect, test, type Page } from '@playwright/test';

import { coldLoad, expectSheetOpen, sheet, tapAt } from './app';

const TOLERANCE = 2;

async function openEntry(page: Page) {
  const { fab } = await coldLoad(page);
  await tapAt(page, fab);
  await expectSheetOpen(page, 'entry-sheet');
  return sheet(page, 'entry-sheet');
}

async function press(page: Page, labels: string[]) {
  const entry = sheet(page, 'entry-sheet');
  for (const label of labels) await entry.getByLabel(label, { exact: true }).click();
}

async function expectStacked(page: Page) {
  // The hero pops (scales) on every token; let the spring settle first.
  await expect(async () => checkStacked(page)).toPass({ timeout: 5_000 });
}

async function checkStacked(page: Page) {
  const entry = sheet(page, 'entry-sheet');
  const chain = (await entry.getByTestId('entry-chain').boundingBox())!;
  const hero = (await entry.getByTestId('entry-hero').boundingBox())!;
  const preview = (await entry.getByTestId('entry-preview').boundingBox())!;
  const box = (await entry.boundingBox())!;
  const mid = box.x + box.width / 2;
  expect(chain.y + chain.height, 'chain line sits above the hero').toBeLessThanOrEqual(hero.y + TOLERANCE);
  expect(preview.y, 'preview sits under the hero').toBeGreaterThanOrEqual(hero.y + hero.height - TOLERANCE);
  for (const [name, b] of [['chain', chain], ['hero', hero], ['preview', preview]] as const) {
    expect(Math.abs(b.x + b.width / 2 - mid), `${name} is centred in the sheet`).toBeLessThan(TOLERANCE * 2);
  }
}

test('a pending operator keeps the amount on screen: chain, dimmed operator, preview', async ({ page }) => {
  const entry = await openEntry(page);
  await press(page, ['1', '2', '0', '0', 'Add', '3', '0', '0', 'Multiply']);

  await expect(entry.getByTestId('entry-hero')).toHaveText('×');
  await expect(entry.getByTestId('entry-chain')).toHaveText('1,200 + 300');
  await expect(entry.getByTestId('entry-preview')).toHaveText('= ¥1,500');
  await expectStacked(page);
  await expect(entry.getByTestId('entry-amount')).toHaveScreenshot('keypad-chain-pending.png');
});

test('the next operand moves the operator onto the chain; preview follows precedence', async ({ page }) => {
  const entry = await openEntry(page);
  await press(page, ['1', '2', '0', '0', 'Add', '3', '0', '0', 'Multiply', '2']);

  await expect(entry.getByTestId('entry-hero')).toHaveText('¥2');
  await expect(entry.getByTestId('entry-chain')).toHaveText('1,200 + 300 ×');
  await expect(entry.getByTestId('entry-preview')).toHaveText('= ¥1,800');
  await expectStacked(page);
  await expect(entry.getByTestId('entry-amount')).toHaveScreenshot('keypad-chain-operand.png');
});

test('one operand shows no chain and no preview; = collapses the chain to the total', async ({ page }) => {
  const entry = await openEntry(page);
  await press(page, ['1', '2', '0', '0']);
  await expect(entry.getByTestId('entry-hero')).toHaveText('¥1,200');
  await expect(entry.getByTestId('entry-chain')).toHaveText('');
  await expect(entry.getByTestId('entry-preview')).toHaveCount(0);

  await press(page, ['Add', '3', '0', '0', 'Multiply', '2', 'Equals']);
  await expect(entry.getByTestId('entry-hero')).toHaveText('¥1,800');
  await expect(entry.getByTestId('entry-chain')).toHaveText('');
  await expect(entry.getByTestId('entry-preview')).toHaveCount(0);
  // The CTA saves the evaluated total.
  await expect(entry.getByLabel('Add expense', { exact: true })).toBeEnabled();
});
