/**
 * S-C ticket-tear entrances (ADR-0007): day-list rows reveal left → right
 * through a clip window (380ms, ease .2,.8,.2,1), 45ms apart (cap 6).
 *
 * The clip is emulated with two counter-translated views (window slides in
 * from the left, content slides the other way), so the row's *content* never
 * moves — only the visible fraction grows. Sampled per frame in the page.
 */
import { expect, test, type Page } from '@playwright/test';

import { center, coldLoad, expectSheetGone, expectSheetOpen, sheet, tapAt, visibleDay } from './app';

const today = new Date().getDate();
const otherDay = today === 1 ? 2 : 1;

async function saveExpense(page: Page, digit: string, fab: { x: number; y: number }) {
  await tapAt(page, fab);
  await expectSheetOpen(page, 'entry-sheet');
  const s = sheet(page, 'entry-sheet');
  await tapAt(page, await center(s.getByLabel(digit, { exact: true })));
  await tapAt(page, await center(s.getByLabel('Add expense', { exact: true })));
  await expectSheetGone(page, 'entry-sheet');
}

type Frame = { t: number; rows: { frac: number; contentX: number }[] };

async function startSampling(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __frames: Frame[]; __stop: boolean };
    w.__frames = [];
    w.__stop = false;
    const opacityOf = (el: Element) => {
        let o = 1;
        for (let n: Element | null = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity) || 0;
        return o;
      };
    const tick = () => {
      if (w.__stop) return;
      const rows = Array.from(document.querySelectorAll('[data-testid="tear-window"]')).map((win) => {
        const content = win.querySelector('[data-testid="tear-content"]') as HTMLElement;
        const a = win.getBoundingClientRect();
        const b = content.getBoundingClientRect();
        const visible = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        // A window still held invisible (pre-measure) reveals nothing.
        const shown = opacityOf(win) > 0.05;
        return { frac: b.width && shown ? visible / b.width : 0, contentX: b.left };
      });
      w.__frames.push({ t: performance.now(), rows });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function stopSampling(page: Page): Promise<Frame[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __frames: Frame[]; __stop: boolean };
    w.__stop = true;
    return w.__frames;
  });
}

test('rows tear in left to right, staggered, without moving their content', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { fab } = await coldLoad(page);
  await saveExpense(page, '5', fab);
  await saveExpense(page, '7', fab);

  // Leave the day and come back: both rows mount together.
  await tapAt(page, await center(await visibleDay(page, otherDay)));
  await expect(page.getByTestId('tear-window')).toHaveCount(0);
  await startSampling(page);
  await tapAt(page, await center(await visibleDay(page, today)));
  await page.waitForTimeout(1000);
  const frames = (await stopSampling(page)).filter((f) => f.rows.length === 2);
  expect(frames.length).toBeGreaterThan(10);

  const startOf = (i: number) => frames.find((f) => f.rows[i].frac > 0.02)!.t;
  const endOf = (i: number) => frames.find((f) => f.rows[i].frac > 0.999)!.t;

  for (const i of [0, 1]) {
    // Partially revealed frames exist: it is a reveal, not a pop.
    const partial = frames.filter((f) => f.rows[i].frac > 0.05 && f.rows[i].frac < 0.6);
    expect(partial.length, `row ${i} should show partial reveal frames`).toBeGreaterThan(0);
    expect(frames.at(-1)!.rows[i].frac).toBeCloseTo(1, 2);
    // Content stays put throughout (the clip is emulated, not a slide).
    const xs = frames.map((f) => f.rows[i].contentX);
    expect(Math.max(...xs) - Math.min(...xs), `row ${i} content must not travel`).toBeLessThan(1);
    // ~380ms reveal (generous bounds for frame timing).
    const dur = endOf(i) - startOf(i);
    expect(dur).toBeGreaterThan(200);
    expect(dur).toBeLessThan(600);
  }
  // Second row starts ~45ms after the first.
  const gap = startOf(1) - startOf(0);
  expect(gap).toBeGreaterThan(25);
  expect(gap).toBeLessThan(110);

  await expect(page.getByTestId('tear-window').first()).toHaveScreenshot('list-row-torn-in.png', {
    maxDiffPixelRatio: 0.01,
    mask: [page.getByText(/\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}/)],
  });
});

test('reduced motion: rows appear fully revealed on the first frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { fab } = await coldLoad(page);
  await saveExpense(page, '5', fab);
  await tapAt(page, await center(await visibleDay(page, otherDay)));
  await startSampling(page);
  await tapAt(page, await center(await visibleDay(page, today)));
  await page.waitForTimeout(400);
  const frames = (await stopSampling(page)).filter((f) => f.rows.length > 0);
  expect(frames.length).toBeGreaterThan(0);
  for (const f of frames) expect(f.rows[0].frac).toBeCloseTo(1, 2);
});
