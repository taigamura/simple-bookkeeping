/**
 * Web bar matches the iOS 26 native bar (owner screenshot, 2026-12-18, iPhone,
 * dark): the web build used to draw Calendar | ＋ | Summary in one capsule with
 * a glowing accent ＋, which made the web preview a poor stand-in for the device.
 * The device layout, in points on a 390pt-wide screen:
 *
 *  - a glass capsule holding the two tabs, 20pt from the left edge, ~60pt tall;
 *    the selected tab sits in a darker pill inset ~4pt, each tab half the capsule;
 *  - a separate glass circle ＋ (~60pt) on the right, 20pt from the right edge,
 *    level with the capsule, ~8pt gap. Not accent-filled, no glow;
 *  - the Suito AI strip spans the same 20pt margins, ~8pt above the bar.
 *
 * The native material can't render on web; this pins the geometry and
 * screenshots both themes.
 */
import { expect, test, type Page } from '@playwright/test';

import { coldLoad } from './app';

const TOL = 2;

/** The web phone frame's inner edges: AppShell pads the backdrop 24 and the
 *  frame (max 402 wide, centred) has a 1px border. */
async function frameBox(page: Page) {
  const { width: vw, height: vh } = page.viewportSize()!;
  const width = Math.min(402, vw - 48);
  const left = (vw - width) / 2 + 1;
  return { left, right: left + width - 2, bottom: vh - 24 - 1 };
}

async function bar(page: Page) {
  const capsule = (await page.getByTestId('tab-capsule').boundingBox())!;
  const fab = (await page.getByLabel('Add entry', { exact: true }).boundingBox())!;
  const cal = (await page.getByRole('tab', { name: 'Calendar', exact: true }).boundingBox())!;
  const sum = (await page.getByRole('tab', { name: 'Summary', exact: true }).boundingBox())!;
  return { capsule, fab, cal, sum };
}

test('two-tab capsule on the left, separate round ＋ on the right', async ({ page }) => {
  await coldLoad(page);
  const { capsule, fab, cal, sum } = await bar(page);
  const frame = await frameBox(page);

  expect(Math.abs(capsule.x - (frame.left + 20)), 'capsule 20pt from the left').toBeLessThan(TOL);
  expect(Math.abs(capsule.height - 60), 'capsule ~60pt tall').toBeLessThan(TOL + 2);
  expect(fab.x, '＋ is outside the capsule, to its right').toBeGreaterThan(capsule.x + capsule.width);
  expect(Math.abs(fab.x - (capsule.x + capsule.width) - 8), '~8pt gap').toBeLessThan(TOL + 2);
  expect(Math.abs(fab.x + fab.width - (frame.right - 20)), '＋ 20pt from the right').toBeLessThan(TOL);
  expect(Math.abs(fab.width - fab.height), '＋ is a circle').toBeLessThan(TOL);
  expect(Math.abs(fab.height - capsule.height), '＋ as tall as the capsule').toBeLessThan(TOL);
  expect(
    Math.abs(fab.y + fab.height / 2 - (capsule.y + capsule.height / 2)),
    '＋ level with the capsule',
  ).toBeLessThan(TOL);
  expect(Math.abs(frame.bottom - (capsule.y + capsule.height) - 21), 'bar ~21pt off the bottom').toBeLessThan(TOL + 2);

  // Both tabs live in the capsule, Calendar first, equal halves.
  expect(cal.x).toBeGreaterThanOrEqual(capsule.x - TOL);
  expect(sum.x + sum.width).toBeLessThanOrEqual(capsule.x + capsule.width + TOL);
  expect(cal.x).toBeLessThan(sum.x);
  expect(Math.abs(cal.width - sum.width), 'tabs are equal halves').toBeLessThan(TOL);

  // The ＋ is glass, not the accent tile: no glow, no accent fill.
  const fabStyle = await page
    .getByLabel('Add entry', { exact: true })
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return { shadow: s.boxShadow, radius: parseFloat(s.borderTopLeftRadius), bg: s.backgroundColor };
    });
  expect(fabStyle.shadow, 'no glow under the ＋').toBe('none');
  expect(fabStyle.radius).toBeGreaterThanOrEqual(fab.width / 2 - 1);
  expect(fabStyle.bg).not.toBe('rgb(43, 51, 232)');
});

test('the lens fills the selected half, on both tabs', async ({ page }) => {
  await coldLoad(page);
  for (const name of ['Summary', 'Calendar'] as const) {
    await page.getByRole('tab', { name, exact: true }).click();
    const tab = page.getByRole('tab', { name, exact: true });
    await expect(async () => {
      const t = (await tab.boundingBox())!;
      const l = (await page.getByTestId('tab-lens').boundingBox())!;
      const c = (await page.getByTestId('tab-capsule').boundingBox())!;
      expect(Math.abs(l.x + l.width / 2 - (t.x + t.width / 2)), `lens centred on ${name}`).toBeLessThan(TOL);
      expect(Math.abs(l.width - (c.width / 2 - 8)), 'lens is the half minus 4pt insets').toBeLessThan(TOL + 1);
      expect(Math.abs(l.height - (c.height - 8)), 'lens inset 4pt top and bottom').toBeLessThan(TOL + 1);
    }).toPass({ timeout: 5_000 });
  }
});

test('Suito AI strip spans the bar\'s margins, just above it', async ({ page }) => {
  await page.goto('/?ai=fake');
  await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: 5_000 });
  const strip = page.locator('[data-testid="ai-orb"]:visible').first();
  await expect(strip).toBeVisible();
  const s = (await strip.boundingBox())!;
  const { capsule, fab } = await bar(page);
  expect(Math.abs(s.x - capsule.x), 'strip left = capsule left').toBeLessThan(TOL);
  expect(Math.abs(s.x + s.width - (fab.x + fab.width)), 'strip right = ＋ right').toBeLessThan(TOL);
  expect(Math.abs(capsule.y - (s.y + s.height) - 8), 'strip 8pt above the bar').toBeLessThan(TOL + 1);
});

for (const scheme of ['dark', 'light'] as const) {
  test(`bar screenshot (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await coldLoad(page);
    await page.waitForTimeout(400);
    await expect(page.getByTestId('tab-bar')).toHaveScreenshot(`tabbar-native-${scheme}.png`, {
      maxDiffPixelRatio: 0.01,
    });
  });
}
