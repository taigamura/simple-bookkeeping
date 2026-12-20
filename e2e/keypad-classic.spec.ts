/**
 * Calculator A (owner pick, 2026-12-18, design canvas "A · Classic calculator"):
 * the entry keypad takes the phone calculator's shape so it reads at a glance.
 *
 *   C  ⌫  ÷  ×
 *   7  8  9  −
 *   4  5  6  +
 *   1  2  3  =   ← = is two rows tall, bottom-right
 *   0 (wide) 00
 *
 * Operators are tinted in the accent, = is solid accent, C/⌫ are grey, digits
 * the plain key fill. Geometry is the point (jest has no layout), so it's read
 * off the real web layout.
 */
import { expect, test, type Page } from '@playwright/test';

import { coldLoad, expectSheetOpen, sheet, tapAt } from './app';

const TOL = 1.5;

async function openPad(page: Page) {
  const { fab } = await coldLoad(page);
  await tapAt(page, fab);
  await expectSheetOpen(page, 'entry-sheet');
  await page.waitForTimeout(500);
  return sheet(page, 'entry-sheet');
}

test('keys sit in the classic calculator grid', async ({ page }) => {
  const s = await openPad(page);
  const box = async (label: string) => (await s.getByLabel(label, { exact: true }).boundingBox())!;
  const [c, del, div, mul, k7, k9, sub, k4, add, k1, k3, eq, k0, k00] = await Promise.all(
    ['Clear', 'Delete', 'Divide', 'Multiply', '7', '9', 'Subtract', '4', 'Add', '1', '3', 'Equals', '0', '00'].map(box),
  );
  const colX = [c.x, del.x, div.x, mul.x];
  const rowGap = k7.y - (c.y + c.height);

  // Top row: C ⌫ ÷ ×, left to right, one row.
  for (const k of [del, div, mul]) expect(Math.abs(k.y - c.y)).toBeLessThan(TOL);
  expect(c.x).toBeLessThan(del.x);
  expect(del.x).toBeLessThan(div.x);
  expect(div.x).toBeLessThan(mul.x);

  // 7 starts the digit block in column 1; 9 is in column 3; − + = share column 4.
  expect(Math.abs(k7.x - colX[0])).toBeLessThan(TOL);
  expect(Math.abs(k9.x - colX[2])).toBeLessThan(TOL);
  for (const k of [sub, add, eq]) expect(Math.abs(k.x - colX[3]), 'operator column').toBeLessThan(TOL);
  expect(Math.abs(sub.y - k7.y), '− beside 7 8 9').toBeLessThan(TOL);
  expect(Math.abs(add.y - k4.y), '+ beside 4 5 6').toBeLessThan(TOL);

  // = spans the last two rows.
  expect(Math.abs(eq.y - k1.y), '= starts on the 1 2 3 row').toBeLessThan(TOL);
  expect(Math.abs(eq.y + eq.height - (k0.y + k0.height)), '= ends on the 0 row').toBeLessThan(TOL);
  expect(Math.abs(eq.height - (k1.height * 2 + rowGap)), '= is two keys tall').toBeLessThan(TOL + 1);

  // 0 is double-wide under 1 2, 00 under 3.
  expect(Math.abs(k0.x - k1.x)).toBeLessThan(TOL);
  expect(Math.abs(k00.x - k3.x)).toBeLessThan(TOL);
  expect(Math.abs(k0.x + k0.width - (k3.x - (colX[1] - (c.x + c.width)))), '0 spans two columns').toBeLessThan(TOL + 1);

  // All columns equal width.
  for (const k of [c, del, div, mul, k7, sub, eq, k00]) expect(Math.abs(k.width - c.width)).toBeLessThan(TOL);

  // Look: tinted operators, solid =, digits plain.
  const bg = (label: string) =>
    s.getByLabel(label, { exact: true }).evaluate((el) => getComputedStyle(el).backgroundColor);
  const [digit, op, equals, clear] = await Promise.all(['5', 'Add', 'Equals', 'Clear'].map(bg));
  expect(op).not.toBe(digit);
  expect(equals).toBe('rgb(43, 51, 232)');
  expect(clear).not.toBe(digit);

  await expect(page.getByTestId('keypad')).toHaveScreenshot('keypad-classic.png', { maxDiffPixelRatio: 0.01 });
});

test('keys still calculate: 1200 + 300 × 2 = 1,800', async ({ page }) => {
  const s = await openPad(page);
  for (const k of ['1', '2', '00', 'Add', '3', '00', 'Multiply', '2', 'Equals']) {
    await s.getByLabel(k, { exact: true }).click();
  }
  await expect(s.getByTestId('entry-amount')).toContainText('1,800');
});
