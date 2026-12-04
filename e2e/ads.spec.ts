/**
 * Banner ad + "Remove ads" visual gate (ADR-0009).
 *
 * Web can't run AdMob or StoreKit, so it renders a same-size 320×50
 * placeholder in the same dock (nav/BannerAdSlot.web.tsx) and buys through a
 * localStorage fake App Store (platform/iap.web.ts, key `suito:iap-mock`).
 * That pins what layout and state can get wrong:
 *  - one banner, centred, directly above the tab bar (or the orb card), on
 *    both tabs, never overlapping either;
 *  - nothing hides behind it: the last day-list row and the Summary's bottom
 *    sit fully above it when scrolled to the end;
 *  - it is absent while any sheet is open, and on first launch until the
 *    switch sheet is dismissed;
 *  - Remove ads hides it at once and for good (reload); Restore and the
 *    launch re-validation do the same.
 * The native banner (real ad, real system bar + accessory strip) is iOS-only:
 * verify on device.
 *
 * The rest of the suite owns Remove ads (e2e/seed.ts), so this spec opts back
 * in with `withAds`.
 */
import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { OPEN_TIMEOUT, center, expectSheetGone, expectSheetOpen, sheet, tapAt } from './app';
import { FRESH, envelope, expenseOn, STATE_KEY, withAds } from './seed';

const PORT = process.env.E2E_PORT ?? '4173';
const NOV_20 = new Date('2026-11-20T10:00:00');
const TOL = 1.5;
const IAP_MOCK_KEY = 'suito:iap-mock';

test.use({ storageState: withAds(`http://localhost:${PORT}`) });

const banner = (page: Page) => page.getByTestId('ad-banner');

async function boot(page: Page, query = '') {
  await page.clock.install({ time: NOV_20 });
  await page.goto(`/${query}`);
  await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
  await expect(page.getByTestId('tab-bar')).toBeVisible();
}

/** Seed a ledger (with ads) on the first document only. */
async function seedWithAds(page: Page, state: Record<string, unknown>) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, value);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [
      STATE_KEY,
      JSON.stringify(
        envelope({
          moments: { switchSheetSeen: true, seen: ['first-entry'], lastOpenMonth: '2026-11' },
          adsRemoved: false,
          ...state,
        }),
      ),
    ] as const,
  );
}

/** A busy Nov 20 (the list overflows) and a spread month (Summary scrolls). */
function busyMonth() {
  const cats = ['Food', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment'];
  const today = Array.from({ length: 12 }, (_, i) => expenseOn(2026, 10, 20, 300 + i * 110, cats[i % 6]));
  const spread = Array.from({ length: 10 }, (_, i) => expenseOn(2026, 10, 2 + i, 900 + i * 250, cats[i % 6]));
  return { entries: [...spread, ...today] };
}

async function setMock(page: Page, store: Record<string, unknown>) {
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [IAP_MOCK_KEY, JSON.stringify(store)] as const);
}

async function box(locator: Locator) {
  return (await locator.boundingBox())!;
}

/** Banner is centred over the bar, fully on screen, and directly above `below`. */
async function expectDockedAbove(page: Page, below: Locator, label: string) {
  await expect(banner(page)).toBeVisible();
  const b = await box(banner(page));
  const bar = await box(page.getByTestId('tab-bar'));
  const under = await box(below);
  const viewport = page.viewportSize()!;
  expect(b.width, 'standard 320pt banner').toBeCloseTo(320, 0);
  expect(b.height, 'standard 50pt banner').toBeCloseTo(50, 0);
  expect(Math.abs(b.x + b.width / 2 - (bar.x + bar.width / 2)), 'centred on the bar').toBeLessThan(TOL);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(viewport.width);
  const gap = under.y - (b.y + b.height);
  expect(gap, `banner does not overlap the ${label}`).toBeGreaterThanOrEqual(-0.5);
  expect(gap, `banner sits directly above the ${label}`).toBeLessThanOrEqual(16);
}

/** Scroll a RNW ScrollView to its end. */
async function scrollToEnd(locator: Locator) {
  await locator.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await locator.page().waitForTimeout(250);
}

/** The deepest visible box inside `root`. */
async function lowestChildBottom(root: Locator): Promise<number> {
  return root.evaluate((el) => {
    const limit = el.getBoundingClientRect().bottom;
    let max = Number.NEGATIVE_INFINITY;
    for (const c of el.querySelectorAll('*')) {
      if (c.children.length > 0) continue;
      const r = c.getBoundingClientRect();
      if (r.height > 0 && r.width > 0 && r.top < limit) max = Math.max(max, r.bottom);
    }
    return max;
  });
}

test('Calendar: one banner directly above the bar; the last day row clears it', async ({ page }) => {
  await seedWithAds(page, busyMonth());
  await boot(page);
  await expectDockedAbove(page, page.getByTestId('tab-bar'), 'tab bar');
  await expect(banner(page)).toHaveCount(1);

  const list = page.getByTestId('day-list');
  await scrollToEnd(list);
  const b = await box(banner(page));
  expect((await box(list)).y + (await box(list)).height, 'day list ends above the banner').toBeLessThanOrEqual(
    b.y + 0.5,
  );
  const last = page.getByLabel(/^Edit /).last();
  const lastBox = await box(last);
  expect(lastBox.y + lastBox.height, 'last row fully above the banner').toBeLessThanOrEqual(b.y + 0.5);
  expect(await lowestChildBottom(list)).toBeLessThanOrEqual(b.y + 0.5);

  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="day-list"]');
    if (el) el.scrollTop = 0;
  });
  await page.waitForTimeout(400);
  await expect(page).toHaveScreenshot('ads-calendar.png', { maxDiffPixelRatio: 0.01 });
});

test('Summary: the same banner above the bar; the bottom of Summary clears it', async ({ page }) => {
  await seedWithAds(page, busyMonth());
  await boot(page);
  await page.getByRole('tab', { name: 'Summary', exact: true }).click();
  await page.waitForTimeout(600);
  await expectDockedAbove(page, page.getByTestId('tab-bar'), 'tab bar');
  await expect(banner(page)).toHaveCount(1);

  const scroll = page.locator('[data-testid="summary-scroll"]:visible').first();
  await scrollToEnd(scroll);
  const b = await box(banner(page));
  const s = await box(scroll);
  expect(s.y + s.height, 'Summary scroll ends above the banner').toBeLessThanOrEqual(b.y + 0.5);
  expect(await lowestChildBottom(scroll), 'Summary bottom fully above the banner').toBeLessThanOrEqual(b.y + 0.5);

  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[data-testid="summary-scroll"]')) el.scrollTop = 0;
  });
  await page.waitForTimeout(400);
  await expect(page).toHaveScreenshot('ads-summary.png', { maxDiffPixelRatio: 0.01 });
});

test('with the orb card: banner sits directly above the card, on both tabs', async ({ page }) => {
  await seedWithAds(page, busyMonth());
  await boot(page, '?ai=fake');
  const card = page.locator('[data-testid="ai-orb-dock"]:visible').first();
  await expectDockedAbove(page, card, 'orb card');
  const list = page.getByTestId('day-list');
  await scrollToEnd(list);
  expect(await lowestChildBottom(list)).toBeLessThanOrEqual((await box(banner(page))).y + 0.5);

  await page.getByRole('tab', { name: 'Summary', exact: true }).click();
  await page.waitForTimeout(600);
  await expectDockedAbove(page, page.locator('[data-testid="ai-orb-dock"]:visible').first(), 'orb card');
});

test('absent while a sheet is open, back when it closes', async ({ page }) => {
  await boot(page);
  await expect(banner(page)).toBeVisible();

  await page.getByLabel('Settings', { exact: true }).click();
  await expectSheetOpen(page, 'settings-sheet');
  await expect(banner(page)).toBeHidden();
  await page.getByLabel('Close', { exact: true }).first().click();
  await expectSheetGone(page, 'settings-sheet');
  await expect(banner(page)).toBeVisible();

  await page.getByLabel('Add entry', { exact: true }).click();
  await expectSheetOpen(page, 'entry-sheet');
  await expect(banner(page)).toBeHidden();
});

test.describe('first launch', () => {
  test.use({ storageState: FRESH });

  test('no banner until the switch sheet is dismissed', async ({ page }) => {
    await boot(page);
    await expectSheetOpen(page, 'switch-sheet');
    await page.waitForTimeout(2_500);
    await expect(banner(page)).toHaveCount(0);
    await tapAt(page, await center(sheet(page, 'switch-sheet').getByLabel('Start fresh', { exact: true })));
    await expectSheetGone(page, 'switch-sheet');
    await expect(banner(page)).toBeVisible({ timeout: OPEN_TIMEOUT });
  });
});

test('Settings: Remove ads shows the store price; Restore sits beside it', async ({ page }) => {
  await boot(page);
  await page.getByLabel('Settings', { exact: true }).click();
  await expectSheetOpen(page, 'settings-sheet');
  const s = sheet(page, 'settings-sheet');
  await expect(s.getByTestId('settings-remove-ads-price')).toHaveText('¥300');
  await expect(s.getByLabel('Remove ads, ¥300', { exact: true })).toBeVisible();
  await expect(s.getByLabel('Restore purchases', { exact: true })).toBeVisible();
  const buy = await box(s.getByTestId('settings-remove-ads'));
  const restore = await box(s.getByTestId('settings-restore-purchases'));
  expect(Math.abs(buy.x - restore.x)).toBeLessThan(TOL);
  expect(Math.abs(buy.width - restore.width)).toBeLessThan(TOL);
  expect(restore.y).toBeGreaterThan(buy.y + buy.height);
  await page.waitForTimeout(400);
  await expect(page).toHaveScreenshot('ads-settings.png', { maxDiffPixelRatio: 0.01 });
});

test('Remove ads: the banner goes at once and stays gone after reload', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.accept();
  });
  await boot(page);
  await expect(banner(page)).toBeVisible();
  await page.getByLabel('Settings', { exact: true }).click();
  await expectSheetOpen(page, 'settings-sheet');
  const s = sheet(page, 'settings-sheet');
  await expect(s.getByTestId('settings-remove-ads-price')).toHaveText('¥300');
  await s.getByTestId('settings-remove-ads').click();
  await expect.poll(() => dialogs.join('|')).toContain('Ads removed');
  await expect(s.getByTestId('settings-ads-owned')).toBeVisible();
  await expect(s.getByTestId('settings-remove-ads')).toHaveCount(0);
  await page.getByLabel('Close', { exact: true }).first().click();
  await expectSheetGone(page, 'settings-sheet');
  await page.waitForTimeout(2_000);
  await expect(banner(page)).toHaveCount(0);

  // Persisted, and the store's own entitlement agrees after a reload.
  await page.evaluate(() => localStorage.removeItem('suito:iap-mock'));
  await page.reload();
  await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
  await page.waitForTimeout(2_500);
  await expect(banner(page)).toHaveCount(0);
});

test('a cancelled purchase keeps the banner', async ({ page }) => {
  await boot(page);
  await setMock(page, { next: 'cancel' });
  await page.getByLabel('Settings', { exact: true }).click();
  await expectSheetOpen(page, 'settings-sheet');
  await sheet(page, 'settings-sheet').getByTestId('settings-remove-ads').click();
  await page.waitForTimeout(500);
  await expect(sheet(page, 'settings-sheet').getByTestId('settings-remove-ads')).toBeVisible();
  await page.getByLabel('Close', { exact: true }).first().click();
  await expectSheetGone(page, 'settings-sheet');
  await expect(banner(page)).toBeVisible();
});

test('Restore purchases: an entitlement already on the account removes the banner', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.accept();
  });
  await boot(page);
  await expect(banner(page)).toBeVisible();
  // Nothing on the account yet: Restore says so and changes nothing.
  await page.getByLabel('Settings', { exact: true }).click();
  await expectSheetOpen(page, 'settings-sheet');
  const s = sheet(page, 'settings-sheet');
  await s.getByTestId('settings-restore-purchases').click();
  await expect.poll(() => dialogs.join('|')).toContain('Nothing to restore');
  await expect(s.getByTestId('settings-remove-ads')).toBeVisible();

  // Bought on another device (or via Family Sharing): Restore picks it up.
  await setMock(page, { owned: true });
  await s.getByTestId('settings-restore-purchases').click();
  await expect.poll(() => dialogs.join('|')).toContain('Purchase restored');
  await expect(s.getByTestId('settings-ads-owned')).toBeVisible();
  await page.getByLabel('Close', { exact: true }).first().click();
  await expectSheetGone(page, 'settings-sheet');
  await page.waitForTimeout(2_000);
  await expect(banner(page)).toHaveCount(0);
});

test('launch re-validation: an owned entitlement hides the banner without a tap', async ({ page }) => {
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ owned: true })), IAP_MOCK_KEY);
  await boot(page);
  await page.waitForTimeout(2_500);
  await expect(banner(page)).toHaveCount(0);
  const stored = await page.evaluate((k) => localStorage.getItem(k), STATE_KEY);
  expect(JSON.parse(stored ?? '{}').state?.adsRemoved).toBe(true);
});

test.describe('App Review screenshot', () => {
  // 430×932 at 3x: the phone frame comes out near the 6.9" 1290×2796 size.
  test.use({ deviceScaleFactor: 3 });

  test('Settings with the Remove ads row (docs/marketing/iap-review-removeads.png)', async ({ page }) => {
    await boot(page);
    await page.getByLabel('Settings', { exact: true }).click();
    await expectSheetOpen(page, 'settings-sheet');
    await expect(sheet(page, 'settings-sheet').getByTestId('settings-remove-ads-price')).toHaveText('¥300');
    await page.waitForTimeout(600);
    // Clip to the web phone frame (no backdrop).
    const frame = await page.evaluate(() => {
      const el = [...document.querySelectorAll('div')].find(
        (d) => getComputedStyle(d).maxWidth === '402px',
      )!;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    expect(frame.width).toBeGreaterThan(380);
    const out = path.join(__dirname, '..', 'docs', 'marketing', 'iap-review-removeads.png');
    const shot = await page.screenshot({ clip: frame });
    if (process.env.UPDATE_REVIEW_SHOT === '1') fs.writeFileSync(out, shot);
    expect(fs.existsSync(out), 'review screenshot is committed').toBe(true);
  });
});
