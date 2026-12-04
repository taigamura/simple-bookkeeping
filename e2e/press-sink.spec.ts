/**
 * P-C sink press (ADR-0007): the primary CTA rests on a hard 5pt offset shadow
 * and translates down into it while held, then springs back with rebound.
 * Keypad keys are flat (device feedback 2026-12-04): no shadow, no translate.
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

  test('keypad keys are flat: no resting shadow', async ({ page }) => {
    const s = await openKeypad(page);
    for (const label of ['5', '1', '0', 'Add', 'Delete', 'Clear']) {
      expect(await shadowOffsetY(s.getByLabel(label, { exact: true })), label).toBeNull();
    }
    await expect(page.getByTestId('keypad')).toHaveScreenshot('keypad-rest.png', { maxDiffPixelRatio: 0.01 });
  });

  test('the Add expense CTA rests on a 5pt hard shadow and sinks into it while held', async ({ page }) => {
    const s = await openKeypad(page);
    await s.getByLabel('5', { exact: true }).click(); // enable the CTA
    const cta = s.getByLabel('Add expense', { exact: true });
    await expect(async () => {
      expect(await shadowOffsetY(cta), 'CTA should rest on a 5pt hard shadow').toBeCloseTo(5, 0);
    }).toPass({ timeout: 2000 });
    const rest = (await cta.boundingBox())!;

    const c = await center(cta);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await expect(async () => {
      const box = (await cta.boundingBox())!;
      expect(box.y - rest.y, 'CTA should translate down ~5pt into its shadow').toBeGreaterThan(4);
      expect(box.y - rest.y).toBeLessThan(6);
      expect(box.width, 'sink does not scale').toBeCloseTo(rest.width, 0);
      expect(await shadowOffsetY(cta), 'shadow collapses under the sunk CTA').toBeLessThan(1);
    }).toPass({ timeout: 2000 });
    // Release off the button so the press doesn't save.
    await page.mouse.move(c.x, c.y - 400);
    await page.mouse.up();
    await expect(async () => {
      const box = (await cta.boundingBox())!;
      expect(Math.abs(box.y - rest.y), 'CTA springs back to rest').toBeLessThan(0.5);
    }).toPass({ timeout: 2000 });
  });
});

test('reduced motion keeps the CTA shadow but never translates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const s = await openKeypad(page);
  await s.getByLabel('5', { exact: true }).click();
  const cta = s.getByLabel('Add expense', { exact: true });
  await expect(async () => expect(await shadowOffsetY(cta)).toBeCloseTo(5, 0)).toPass({ timeout: 2000 });
  const rest = (await cta.boundingBox())!;
  const c = await center(cta);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.waitForTimeout(300);
  const held = (await cta.boundingBox())!;
  expect(held.y).toBeCloseTo(rest.y, 0);
  await page.mouse.move(c.x, c.y - 400);
  await page.mouse.up();
});
