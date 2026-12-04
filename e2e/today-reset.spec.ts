/**
 * T-C — back to today after 5+ minutes away (PRD suito-1.2).
 *
 * No app-side test hook: the browser clock is Playwright's (`clock.install`),
 * and "the app went to the background" is the same signal react-native-web's
 * AppState already listens to: `document.visibilityState` + a
 * `visibilitychange` event. The test flips that property and fires the event,
 * then fast-forwards the clock across the threshold.
 *
 * Geometry: the gliding selection ring (`selection-glide-ring`) is sampled on
 * every animation frame; its last visible sample must sit centred on today's
 * cell. Screenshot: December with today selected after the reset settles.
 */
import { expect, test, type Page } from '@playwright/test';

import { OPEN_TIMEOUT, center, tapAt, visibleDay } from './app';

const DEC_4 = new Date('2026-12-04T10:00:00');
const TOL = 1.5;

async function load(page: Page) {
  await page.clock.install({ time: DEC_4 });
  await page.goto('/');
  await expect(page.getByTestId('loading-screen')).toBeHidden({ timeout: OPEN_TIMEOUT });
  await expect(page.getByLabel('Add entry', { exact: true })).toBeVisible();
  await expect(page.getByText('December').first()).toBeVisible();
}

/** Page back to October and pick the 20th: "the user's place". */
async function wanderToOctober20(page: Page) {
  const prev = page.getByLabel('Previous month', { exact: true });
  await prev.click();
  await expect(page.getByText('November').first()).toBeVisible();
  await prev.click();
  await expect(page.getByText('October').first()).toBeVisible();
  // Let the pager settle before tapping a cell inside it.
  await page.waitForTimeout(600);
  await tapAt(page, await center(await visibleDay(page, 20)));
  await expect.poll(() => isSelected(page, 20)).toBe(true);
}

async function setVisibility(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}

async function awayFor(page: Page, ms: number) {
  await setVisibility(page, 'hidden');
  await page.clock.fastForward(ms);
  await setVisibility(page, 'visible');
}

/** The light theme's accent (`colors.positive`, #2B33E8): the selected-day fill. */
const ACCENT = 'rgb(43, 51, 232)';

/**
 * Whether the on-screen cell for `day` is selected: the cell itself (reduced
 * motion) or a full-cover layer inside it (animated path) is filled with the
 * accent at ≥ 50% opacity.
 */
async function isSelected(page: Page, day: number): Promise<boolean> {
  const cell = await visibleDay(page, day).catch(() => null);
  if (!cell) return false;
  return cell.evaluate((el, accent) => {
    const rect = el.getBoundingClientRect();
    const area = rect.width * rect.height;
    for (const node of [el, ...Array.from(el.querySelectorAll('*'))]) {
      const cs = getComputedStyle(node);
      if (cs.backgroundColor !== accent || parseFloat(cs.opacity) < 0.5) continue;
      const r = node.getBoundingClientRect();
      if (r.width * r.height >= area * 0.9) return true;
    }
    return false;
  }, ACCENT);
}

/** Record the glide ring's box + opacity on every frame into window.__ring. */
async function sampleRing(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __ring: { cx: number; cy: number; op: number }[] };
    w.__ring = [];
    const loop = () => {
      const el = document.querySelector('[data-testid="selection-glide-ring"]');
      if (el) {
        const r = el.getBoundingClientRect();
        const op = parseFloat(getComputedStyle(el).opacity);
        if (r.width > 0) w.__ring.push({ cx: r.x + r.width / 2, cy: r.y + r.height / 2, op });
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

const ringSamples = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __ring: { cx: number; cy: number; op: number }[] }).__ring,
  );

test.describe('motion on', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('≥5 min away: month and selection return to today; the ring glides onto today', async ({ page }) => {
    await load(page);
    await wanderToOctober20(page);
    await sampleRing(page);

    await awayFor(page, 6 * 60_000);

    await expect(page.getByText('December').first()).toBeVisible();
    await expect.poll(() => isSelected(page, 4), { timeout: OPEN_TIMEOUT }).toBe(true);
    // Let the glide play out, then read the samples.
    await expect
      .poll(async () => (await ringSamples(page)).filter((s) => s.op > 0.5).length, {
        timeout: OPEN_TIMEOUT,
      })
      .toBeGreaterThan(5);
    await expect(page.getByTestId('selection-glide-ring')).toBeHidden({ timeout: OPEN_TIMEOUT });

    const visible = (await ringSamples(page)).filter((s) => s.op > 0.5);
    const first = visible[0];
    const last = visible[visible.length - 1];
    const target = await center(await visibleDay(page, 4));
    // It travelled: it did not appear already sitting on today.
    expect(Math.hypot(first.cx - target.x, first.cy - target.y)).toBeGreaterThan(20);
    // It landed centred on today's cell.
    expect(Math.abs(last.cx - target.x)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(last.cy - target.y)).toBeLessThanOrEqual(TOL);
    // And the title block is back on screen, not mid-slide.
    const title = (await page.getByText('December').first().boundingBox())!;
    expect(title.x).toBeGreaterThanOrEqual(0);

    await expect(page).toHaveScreenshot('today-reset-settled.png');
  });

  test('< 5 min away: the user keeps their place', async ({ page }) => {
    await load(page);
    await wanderToOctober20(page);
    await awayFor(page, 2 * 60_000);
    await page.waitForTimeout(800);
    await expect(page.getByText('October').first()).toBeVisible();
    expect(await isSelected(page, 20)).toBe(true);
  });

  test('already on today: nothing moves, no ring', async ({ page }) => {
    await load(page);
    await sampleRing(page);
    await awayFor(page, 6 * 60_000);
    await page.waitForTimeout(800);
    expect(await isSelected(page, 4)).toBe(true);
    expect((await ringSamples(page)).length).toBe(0);
  });
});

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('instant cut: today selected, no gliding ring', async ({ page }) => {
    await load(page);
    await wanderToOctober20(page);
    await sampleRing(page);
    await awayFor(page, 6 * 60_000);
    await expect(page.getByText('December').first()).toBeVisible();
    await expect.poll(() => isSelected(page, 4)).toBe(true);
    await page.waitForTimeout(500);
    expect((await ringSamples(page)).length).toBe(0);
  });
});
