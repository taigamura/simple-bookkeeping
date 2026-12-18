/**
 * Banner ad + "Remove ads" visual gate (ADR-0009).
 *
 * Web can't run AdMob or StoreKit, so it renders a same-size 320×50
 * placeholder in the same dock (nav/BannerAdSlot.web.tsx) and buys through a
 * localStorage fake App Store (platform/iap.web.ts, key `suito:iap-mock`).
 * That pins what layout and state can get wrong:
 *  - one banner, centred, at the TOP of both tabs (amended 2026-12-04): just
 *    under the safe-area top, above each screen's header, far from the bar;
 *  - nothing hides behind it: no visible element overlaps it (header, month
 *    pager, grid, Summary scroll, scrolled or not);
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

/** Scroll a RNW ScrollView to its end. */
async function scrollToEnd(locator: Locator) {
  await locator.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await locator.page().waitForTimeout(250);
}

/** The web phone frame (its top stands in for the native safe-area top). */
async function frameBox(page: Page) {
  return page.evaluate(() => {
    const el = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).maxWidth === '402px')!;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
}

/**
 * Banner sits at the top (amended 2026-12-04): 320×50, centred in the frame,
 * just under the safe-area top, above the screen header (its Settings button,
 * `header`), and nowhere near the tab bar / orb card at the bottom.
 */
async function expectDockedTop(page: Page, header: Locator) {
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toHaveCount(1);
  const b = await box(banner(page));
  const frame = await frameBox(page);
  const h = await box(header);
  const bar = await box(page.getByTestId('tab-bar'));
  expect(b.width, 'standard 320pt banner').toBeCloseTo(320, 0);
  expect(b.height, 'standard 50pt banner').toBeCloseTo(50, 0);
  expect(Math.abs(b.x + b.width / 2 - (frame.x + frame.width / 2)), 'centred in the frame').toBeLessThan(TOL);
  expect(b.y, 'below the safe-area top').toBeGreaterThanOrEqual(frame.y - 0.5);
  expect(b.y - frame.y, 'directly under the safe-area top').toBeLessThanOrEqual(12);
  const gap = h.y - (b.y + b.height);
  expect(gap, 'header sits below the banner').toBeGreaterThanOrEqual(-0.5);
  expect(gap, 'header sits directly below the banner').toBeLessThanOrEqual(32);
  expect(b.y + b.height, 'banner is nowhere near the tab bar').toBeLessThan(bar.y - 200);
}

/** No visible leaf of the app (outside the banner itself) overlaps the banner. */
async function overlapsBanner(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const dock = document.querySelector('[data-testid="ad-dock"]')!;
    const b = dock.querySelector('[data-testid="ad-banner"]')!.getBoundingClientRect();
    const hits: string[] = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.children.length > 0 || dock.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      let hidden = false;
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.opacity === '0' || cs.visibility === 'hidden' || cs.display === 'none') hidden = true;
      }
      if (hidden) continue;
      // An empty box that wraps the banner whole is a background, not content.
      const wraps = r.left <= b.left && r.right >= b.right && r.top <= b.top && r.bottom >= b.bottom;
      if (wraps && !(el.textContent ?? '').trim() && !['svg', 'IMG', 'path'].includes(el.tagName)) continue;
      // Content scrolled past a scroller's top edge is clipped, not drawn.
      let clipTop = Number.NEGATIVE_INFINITY;
      for (let n: Element | null = el.parentElement; n; n = n.parentElement) {
        const ov = getComputedStyle(n).overflowY;
        if (ov !== 'visible') clipTop = Math.max(clipTop, n.getBoundingClientRect().top);
      }
      const top = Math.max(r.top, clipTop);
      const ix = Math.min(r.right, b.right) - Math.max(r.left, b.left);
      const iy = Math.min(r.bottom, b.bottom) - Math.max(top, b.top);
      if (ix > 0.5 && iy > 0.5) hits.push(`${el.tagName} "${(el.textContent ?? '').slice(0, 20)}" @${r.top}`);
    }
    return hits;
  });
}

test('Calendar: one banner at the top, above the header; nothing under it, none at the bar', async ({ page }) => {
  await seedWithAds(page, busyMonth());
  await boot(page);
  await expectDockedTop(page, page.getByLabel('Settings', { exact: true }).first());
  const b = await box(banner(page));
  // The month title, the pager and the grid all sit fully below it.
  for (const target of [
    page.getByText('November', { exact: false }).first(),
    page.getByLabel('Previous month', { exact: true }),
    page.getByText('S', { exact: true }).first(),
    page.getByTestId('day-list'),
  ]) {
    expect((await box(target)).y, 'below the banner').toBeGreaterThanOrEqual(b.y + b.height - 0.5);
  }
  expect(await overlapsBanner(page)).toEqual([]);
  // Scrolled to the end, rows clip at the list's top edge, never over the banner.
  await scrollToEnd(page.getByTestId('day-list'));
  expect(await overlapsBanner(page), 'scrolled rows stay below the banner').toEqual([]);

  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="day-list"]');
    if (el) el.scrollTop = 0;
  });
  await page.waitForTimeout(400);
  await expect(page).toHaveScreenshot('ads-calendar.png', { maxDiffPixelRatio: 0.01 });
});

test('Summary: the same banner at the top; the header and the scroll start below it', async ({ page }) => {
  await seedWithAds(page, busyMonth());
  await boot(page);
  await page.getByRole('tab', { name: 'Summary', exact: true }).click();
  await page.waitForTimeout(600);
  const settings = page.locator('[aria-label="Settings"]:visible').first();
  await expectDockedTop(page, settings);
  const b = await box(banner(page));
  const scroll = page.locator('[data-testid="summary-scroll"]:visible').first();
  expect((await box(scroll)).y, 'Summary scroll starts below the banner').toBeGreaterThanOrEqual(b.y + b.height);
  expect(await overlapsBanner(page)).toEqual([]);
  await scrollToEnd(scroll);
  expect(await overlapsBanner(page), 'scrolled content clips below the banner').toEqual([]);

  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[data-testid="summary-scroll"]')) el.scrollTop = 0;
  });
  // The category bars grow in; on a slow CI runner they were still mid-grow at
  // 400ms (2026-12-05). Wait until every bar's width holds still across frames.
  const barWidths = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid="summary-scroll"] div'))
        .map((el) => Math.round((el as HTMLElement).getBoundingClientRect().width))
        .join(','),
    );
  await expect
    .poll(async () => {
      const a = await barWidths();
      await page.waitForTimeout(250);
      return a === (await barWidths());
    }, { timeout: 8000 })
    .toBe(true);
  await expect(page).toHaveScreenshot('ads-summary.png', { maxDiffPixelRatio: 0.01 });
});

test('with the orb card: banner stays at the top on both tabs; the card keeps the bottom', async ({ page }) => {
  await seedWithAds(page, busyMonth());
  await boot(page, '?ai=fake');
  await expectDockedTop(page, page.getByLabel('Settings', { exact: true }).first());
  const card = await box(page.locator('[data-testid="ai-orb-dock"]:visible').first());
  const b = await box(banner(page));
  expect(card.y, 'orb card far below the banner').toBeGreaterThan(b.y + b.height + 200);
  expect(await overlapsBanner(page)).toEqual([]);

  await page.getByRole('tab', { name: 'Summary', exact: true }).click();
  await page.waitForTimeout(600);
  await expectDockedTop(page, page.locator('[aria-label="Settings"]:visible').first());
  expect(await overlapsBanner(page)).toEqual([]);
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

/**
 * No fill (2026-12-19, owner: "always show ads"): the band no longer collapses
 * for the session. Suito's own quiet card holds it, in the banner's exact box,
 * offering Remove ads; the real banner is retried behind it.
 */
test('no fill: a house card keeps the band and buys Remove ads', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.accept();
  });
  await boot(page, '?adfill=none');
  const house = page.getByTestId('ad-house');
  await expect(house).toBeVisible({ timeout: 5_000 });
  const h = await box(house);
  const header = await box(page.locator('[aria-label="Previous month"]:visible').first());
  expect(Math.round(h.width), 'same 320pt box as the banner').toBe(320);
  expect(Math.round(h.height)).toBe(50);
  expect(h.y + h.height, 'band kept: header still below it').toBeLessThanOrEqual(header.y);
  await expect(house).toHaveScreenshot('ad-house.png', { maxDiffPixelRatio: 0.01 });

  await house.click();
  await expect.poll(() => dialogs.join('|')).toContain('Ads removed');
  await page.waitForTimeout(500);
  await expect(page.getByTestId('ad-house')).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
});
