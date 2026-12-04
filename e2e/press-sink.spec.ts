/**
 * P-C sink press (ADR-0007): keypad keys rest on a hard 4pt offset shadow and
 * translate down into it while held, then spring back with rebound.
 *
 * Geometry is the whole point, so it's read off the real layout engine: the
 * key's bounding box drops by ~the shadow depth while the mouse is down, the
 * computed box-shadow collapses to a ~0 offset (the key is now sitting *on*
 * it), and both return on release. Reduced motion keeps the resting shadow but
 * never translates.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { center, coldLoad, expectSheetOpen, sheet, tapAt } from './app';

/** Vertical offset of the first hard (0-blur) box-shadow, or null if none. */
async function shadowOffsetY(key: Locator): Promise<number | null> {
  return key.evaluate((el) => {
    const shadow = getComputedStyle(el).boxShadow;
    if (!shadow || shadow === 'none') return null;
    // Chromium serialises as `rgb(r, g, b) 0px 4px 0px 0px`.
    const px = shadow.replace(/rgba?\([^)]*\)/g, '').match(/-?[\d.]+px/g);
    if (!px || px.length < 3) return null;
    if (parseFloat(px[2]) !== 0) return null; // must be a hard shadow
    return parseFloat(px[1]);
  });
}

async function openKeypad(page: Page) {
  const { fab } = await coldLoad(page);
  await tapAt(page, fab);
  await expectSheetOpen(page, 'entry-sheet');
  const s = sheet(page, 'entry-sheet');
  // Let the sheet's present animation settle so key boxes are stable.
  await page.waitForTimeout(500);
  return s;
}

test.describe('sink press (motion on)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('a key rests on a 4pt hard shadow and sinks into it while held', async ({ page }) => {
    const s = await openKeypad(page);
    const key = s.getByLabel('5', { exact: true });

    expect(await shadowOffsetY(key), 'key should rest on a 4pt hard shadow').toBeCloseTo(4, 0);
    const rest = (await key.boundingBox())!;

    const c = await center(key);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await expect(async () => {
      const box = (await key.boundingBox())!;
      expect(box.y - rest.y, 'key should translate down ~4pt into its shadow').toBeGreaterThan(3);
      expect(box.y - rest.y).toBeLessThan(5);
      expect(box.x, 'sink is vertical only').toBeCloseTo(rest.x, 0);
      expect(box.width, 'sink does not scale').toBeCloseTo(rest.width, 0);
      expect(await shadowOffsetY(key), 'shadow collapses under the sunk key').toBeLessThan(1);
    }).toPass({ timeout: 2000 });

    await expect(page.getByTestId('keypad')).toHaveScreenshot('keypad-key-5-sunk.png', {
      maxDiffPixelRatio: 0.01,
    });

    await page.mouse.up();
    await expect(async () => {
      const box = (await key.boundingBox())!;
      expect(Math.abs(box.y - rest.y), 'key springs back to rest').toBeLessThan(0.5);
      expect(await shadowOffsetY(key)).toBeCloseTo(4, 0);
    }).toPass({ timeout: 2000 });

    await expect(page.getByTestId('keypad')).toHaveScreenshot('keypad-rest.png', {
      maxDiffPixelRatio: 0.01,
    });
  });

  test('every key carries the same resting shadow', async ({ page }) => {
    const s = await openKeypad(page);
    for (const label of ['1', '0', 'Add', 'Delete', 'Clear']) {
      expect(await shadowOffsetY(s.getByLabel(label, { exact: true })), label).toBeCloseTo(4, 0);
    }
  });
});

test('reduced motion keeps the shadow but never translates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const s = await openKeypad(page);
  const key = s.getByLabel('5', { exact: true });
  expect(await shadowOffsetY(key)).toBeCloseTo(4, 0);
  const rest = (await key.boundingBox())!;
  const c = await center(key);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.waitForTimeout(300);
  const held = (await key.boundingBox())!;
  expect(held.y).toBeCloseTo(rest.y, 0);
  await page.mouse.up();
});
