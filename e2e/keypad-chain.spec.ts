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

/**
 * Device feedback (build 78, 2026-12-04): the hero's glyph tops/bottoms were
 * clipped on iPhone by a line box tighter than the font (1.08em / 0.95em).
 * The text's content area (ascent + descent, measured with a Range) must sit
 * inside the hero's own box, nothing scrolls inside the hero or its stack,
 * and the hero never overlaps the chain or preview rows.
 */
async function heroFit(page: Page) {
  return sheet(page, 'entry-sheet')
    .getByTestId('entry-hero')
    .evaluate((hero) => {
      const range = document.createRange();
      range.selectNodeContents(hero);
      const ink = range.getBoundingClientRect();
      const box = hero.getBoundingClientRect();
      const stack = hero.closest('[data-testid="entry-amount"]')!;
      const rows = [...stack.children].map((c) => c.getBoundingClientRect());
      return {
        inkTop: ink.top - box.top,
        inkBottom: box.bottom - ink.bottom,
        inkLeft: ink.left - box.left,
        inkRight: box.right - ink.right,
        heroOverflowY: hero.scrollHeight - hero.clientHeight,
        heroOverflowX: hero.scrollWidth - hero.clientWidth,
        parentOverflow: hero.parentElement!.scrollHeight - hero.parentElement!.clientHeight,
        stackOverflow: stack.scrollHeight - stack.clientHeight,
        chainBottom: rows[0].bottom,
        heroTop: box.top,
        heroBottom: box.bottom,
        previewTop: rows[2].top,
        fontSize: parseFloat(getComputedStyle(hero).fontSize),
        lineHeight: parseFloat(getComputedStyle(hero).lineHeight),
      };
    });
}

for (const { keys, hero, preview } of [
  { keys: ['1', '0', '0', '0', 'Add', '5', '2', '2'], hero: '¥522', preview: '= ¥1,522' },
  { keys: ['2', '0', '0', '0'], hero: '¥2,000', preview: null },
  { keys: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], hero: '¥123,456,789', preview: null },
]) {
  test(`the hero's glyphs sit fully inside its box: ${hero}${preview ? ` ${preview}` : ''}`, async ({ page }) => {
    const entry = await openEntry(page);
    await press(page, keys);
    await expect(entry.getByTestId('entry-hero')).toHaveText(hero);
    if (preview) await expect(entry.getByTestId('entry-preview')).toHaveText(preview);
    await expect(async () => {
      const f = await heroFit(page);
      expect(f.lineHeight / f.fontSize, 'line box ≥ 1.2em').toBeGreaterThanOrEqual(1.2);
      expect(f.inkTop, 'glyph top inside the hero box').toBeGreaterThanOrEqual(-0.5);
      expect(f.inkBottom, 'glyph bottom inside the hero box').toBeGreaterThanOrEqual(-0.5);
      expect(f.inkLeft).toBeGreaterThanOrEqual(-0.5);
      expect(f.inkRight).toBeGreaterThanOrEqual(-0.5);
      expect(f.heroOverflowY).toBeLessThanOrEqual(0);
      expect(f.heroOverflowX, 'not truncated').toBeLessThanOrEqual(0);
      expect(f.parentOverflow).toBeLessThanOrEqual(0);
      expect(f.stackOverflow).toBeLessThanOrEqual(0);
      expect(f.heroTop, 'hero clear of the chain row').toBeGreaterThanOrEqual(f.chainBottom - 0.5);
      expect(f.heroBottom, 'hero clear of the preview row').toBeLessThanOrEqual(f.previewTop + 0.5);
    }).toPass({ timeout: 5_000 });
    if (preview) await expectStacked(page);
  });
}
