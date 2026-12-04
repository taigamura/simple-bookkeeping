/**
 * C-C (PRD suito-1.2): type a new category from the chip row, and the note
 * suggests an existing one.
 *
 * - The row ends with a dashed "+ New" chip; tapping it swaps in a text field;
 *   return commits the trimmed name to the type's list (persisted) and selects
 *   it. Empty reverts to the chip.
 * - Typing a note that names a category (here the keyword "train") selects
 *   Transport, moves it to the front of the row, and shows
 *   "✦ Suggested from your note" above the chips. A manual chip tap clears the
 *   label and stops further auto-picks.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { coldLoad, expectSheetOpen, OPEN_TIMEOUT, sheet, tapAt } from './app';

const SUGGESTED = '✦ Suggested from your note';

async function openEntry(page: Page) {
  const { fab } = await coldLoad(page);
  await tapAt(page, fab);
  await expectSheetOpen(page, 'entry-sheet');
  return sheet(page, 'entry-sheet');
}

const chip = (page: Page, name: string) =>
  sheet(page, 'entry-sheet').getByRole('radio', { name, exact: true });

/**
 * react-native-web emits neither aria-checked nor aria-selected for the chip's
 * `accessibilityState`, so selection is read off the accent fill layer (same
 * idea as `dayIsSelected` in app.ts): a chip-covering accent child that has
 * sprung past half opacity.
 */
async function isSelected(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => {
    const r0 = el.getBoundingClientRect();
    const area = r0.width * r0.height;
    for (const child of Array.from(el.querySelectorAll('*'))) {
      const cs = getComputedStyle(child);
      if (cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent') continue;
      if (parseFloat(cs.opacity) < 0.5) continue;
      const r = child.getBoundingClientRect();
      if (r.width * r.height >= area * 0.9) return true;
    }
    return false;
  });
}

async function expectSelected(page: Page, name: string, selected = true) {
  await expect(async () => expect(await isSelected(chip(page, name)), `${name} selected`).toBe(selected)).toPass({
    timeout: OPEN_TIMEOUT,
  });
}

test('+ New turns into a field; return adds, selects and persists the category', async ({ page }) => {
  const entry = await openEntry(page);
  const newChip = entry.getByRole('button', { name: 'New category', exact: true });
  await expect(newChip).toHaveText('+ New');

  // It is the last chip in the row.
  const food = (await chip(page, 'Food').boundingBox())!;
  const newBox = (await newChip.boundingBox())!;
  expect(newBox.x, '+ New sits after the categories').toBeGreaterThan(food.x);

  await newChip.click();
  const field = entry.getByRole('textbox', { name: 'New category', exact: true });
  await expect(field).toBeFocused();
  await expect(entry).toHaveScreenshot('category-new-field.png', { mask: [entry.getByLabel('Date YYYY-MM-DD'), entry.getByLabel('Time HH:MM')] });
  await field.fill('  Pets ');
  await field.press('Enter');

  await expectSelected(page, 'Pets');
  await expectSelected(page, 'Food', false);
  await expect(entry.getByRole('button', { name: 'New category', exact: true })).toHaveText('+ New');
  // The new chip is scrolled into view, inside the sheet.
  await expect(async () => {
    const pets = (await chip(page, 'Pets').boundingBox())!;
    const box = (await entry.boundingBox())!;
    expect(pets.x).toBeGreaterThanOrEqual(box.x - 1);
    expect(pets.x + pets.width).toBeLessThanOrEqual(box.x + box.width + 1);
  }).toPass({ timeout: OPEN_TIMEOUT });

  // Persisted: survives a reload and shows up in the next Entry sheet.
  await page.waitForTimeout(500);
  await openEntry(page);
  await expect(chip(page, 'Pets')).toHaveCount(1);
});

test('+ New with nothing typed reverts to the chip and adds nothing', async ({ page }) => {
  const entry = await openEntry(page);
  const radiosBefore = await entry.getByRole('radio').count();
  await entry.getByRole('button', { name: 'New category', exact: true }).click();
  const field = entry.getByRole('textbox', { name: 'New category', exact: true });
  await field.fill('   ');
  await field.press('Enter');
  await expect(entry.getByRole('button', { name: 'New category', exact: true })).toHaveText('+ New');
  await expect(entry.getByRole('radio')).toHaveCount(radiosBefore);
});

test('a note that names a category selects it, moves it first and marks it', async ({ page }) => {
  const entry = await openEntry(page);
  await expect(entry.getByText(SUGGESTED)).toHaveCount(0);
  await entry.getByLabel('Note', { exact: true }).fill('train to Shibuya');

  await expectSelected(page, 'Transport');
  const label = entry.getByText(SUGGESTED, { exact: true });
  await expect(label).toBeVisible();

  // FLIP settles: Transport is the leftmost chip, the label sits above the row.
  await expect(async () => {
    const transport = (await chip(page, 'Transport').boundingBox())!;
    const food = (await chip(page, 'Food').boundingBox())!;
    expect(transport.x, 'suggested chip moved to the front').toBeLessThan(food.x);
    const l = (await label.boundingBox())!;
    expect(l.y + l.height, 'label above the chips').toBeLessThanOrEqual(transport.y + 1);
  }).toPass({ timeout: OPEN_TIMEOUT });
  await expect(entry.getByTestId('entry-categories')).toHaveScreenshot('category-suggested.png');

  // A manual tap clears the marker and stops further auto-picks.
  await chip(page, 'Food').click();
  await expect(label).toHaveCount(0);
  await expectSelected(page, 'Food');
  await entry.getByLabel('Note', { exact: true }).fill('taxi home');
  await page.waitForTimeout(800);
  await expectSelected(page, 'Food');
  await expect(entry.getByText(SUGGESTED)).toHaveCount(0);
});

test.describe('Japanese', () => {
  test.use({ locale: 'ja-JP' });
  test('the marker reads 「✦ メモから提案」', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
    await page.getByLabel('入力を追加', { exact: true }).click();
    await expectSheetOpen(page, 'entry-sheet');
    const entry = sheet(page, 'entry-sheet');
    await entry.getByLabel('メモ', { exact: true }).fill('電車');
    await expect(entry.getByText('✦ メモから提案', { exact: true })).toBeVisible({ timeout: OPEN_TIMEOUT });
  });
});
