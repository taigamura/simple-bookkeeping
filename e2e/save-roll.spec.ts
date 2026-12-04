/**
 * V-C save moment (ADR-0007): after a save lands on a day, that day's cell
 * bumps (scale from 1.12, spring d9 s260), its total rolls old → new, and a
 * "+¥delta" floats up 40pt and fades over 1s.
 *
 * Sampled per animation frame in the page so the transient pieces (the bump's
 * peak, the float's rise) are observed rather than inferred from end states.
 */
import { expect, test, type Page } from '@playwright/test';

import { center, coldLoad, expectSheetGone, expectSheetOpen, sheet, tapAt, visibleDay } from './app';

const today = new Date().getDate();

async function saveExpense(page: Page, digits: string[], fab: { x: number; y: number }) {
  await tapAt(page, fab);
  await expectSheetOpen(page, 'entry-sheet');
  const s = sheet(page, 'entry-sheet');
  for (const d of digits) await tapAt(page, await center(s.getByLabel(d, { exact: true })));
  await tapAt(page, await center(s.getByLabel('Add expense', { exact: true })));
  await expectSheetGone(page, 'entry-sheet');
}

/**
 * Start a rAF sampler that records, per frame: the cell's max scale, the float
 * element's text/top/opacity, and the cell's visible total text.
 */
async function startSampling(page: Page, day: number) {
  await page.evaluate((d) => {
    const w = window as unknown as { __samples: unknown[]; __stop: boolean };
    w.__samples = [];
    w.__stop = false;
    const opacityOf = (el: Element) => {
        let o = 1;
        for (let n: Element | null = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity) || 0;
        return o;
      };
    const tick = () => {
      if (w.__stop) return;
      const cells = Array.from(document.querySelectorAll(`[aria-label="Day ${d}"]`)).filter((c) => {
        const r = c.getBoundingClientRect();
        return r.x >= 0 && r.right <= window.innerWidth + 1 && r.width > 0;
      });
      const cell = cells[0] as HTMLElement | undefined;
      let scale = 1;
      if (cell) {
        const m = new DOMMatrixReadOnly(getComputedStyle(cell).transform === 'none' ? undefined : getComputedStyle(cell).transform);
        scale = Math.hypot(m.a, m.b);
      }
      const float = document.querySelector(`[data-testid="day-float-${d}"]`) as HTMLElement | null;
      w.__samples.push({
        t: performance.now(),
        scale,
        text: cell?.querySelector('[data-testid="day-total"]')?.textContent ?? null,
        float: float
          ? {
              text: float.textContent,
              top: float.getBoundingClientRect().top,
              opacity: opacityOf(float),
            }
          : null,
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, day);
}

type Sample = {
  t: number;
  scale: number;
  text: string | null;
  float: { text: string; top: number; opacity: number } | null;
};

async function stopSampling(page: Page): Promise<Sample[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __samples: Sample[]; __stop: boolean };
    w.__stop = true;
    return w.__samples;
  });
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

test('saving bumps the day, rolls its total and floats the delta', async ({ page }) => {
  const { fab } = await coldLoad(page);
  // Numbers view, so the cell's total is on screen to roll.
  await page.getByLabel('Show numbers', { exact: true }).click();

  await saveExpense(page, ['5'], fab);
  await page.waitForTimeout(1600);
  const cell = await visibleDay(page, today);
  await expect(cell.getByTestId('day-total')).toHaveText('−5');

  await startSampling(page, today);
  await saveExpense(page, ['1', '2', '0'], fab);
  await page.waitForTimeout(1500);
  const samples = await stopSampling(page);

  // The cell bumped: some frame was visibly scaled up (spring from 1.12).
  const peak = Math.max(...samples.map((s) => s.scale));
  expect(peak, 'day cell should bump above 1.05').toBeGreaterThan(1.05);
  // ...and settled back to 1.
  expect(samples.at(-1)!.scale).toBeCloseTo(1, 2);

  // The total rolled through intermediate values between −5 and −125.
  const totals = [...new Set(samples.map((s) => s.text).filter(Boolean))];
  expect(totals.at(-1)).toBe('−125');
  const intermediate = totals.filter((t) => t !== '−5' && t !== '−125');
  expect(intermediate.length, `roll frames: ${totals.join(' ')}`).toBeGreaterThan(2);

  // The float said "+¥120", rose ~40pt and faded out.
  const floats = samples.filter((s) => s.float).map((s) => s.float!);
  expect(floats.length, 'a +¥ float should appear').toBeGreaterThan(5);
  expect(floats[0].text).toBe('+¥120');
  const rise = floats[0].top - Math.min(...floats.map((f) => f.top));
  expect(rise).toBeGreaterThan(30);
  expect(rise).toBeLessThan(46);
  expect(Math.min(...floats.map((f) => f.opacity))).toBeLessThan(0.2);
  // Gone once it has faded.
  await expect(page.getByTestId(`day-float-${today}`)).toHaveCount(0);

  // End state of the cell: selected tile, rolled total, no float left behind.
  // The day number changes daily, so it is masked. The cell's width follows
  // today's weekday column (43 or 44px), so the shot is a fixed 44×46 clip
  // centred on it rather than the element box.
  const c = (await cell.boundingBox())!;
  // The cell's sub-pixel position shifts with today's weekday column (CI runs
  // in UTC, a day behind JST), which moves ~5% of this tiny 44x46 crop. The
  // roll/bump/float behaviour is asserted above; this shot only guards looks.
  await expect(page).toHaveScreenshot('day-cell-after-save-roll.png', {
    maxDiffPixelRatio: 0.12,
    mask: [cell.getByTestId('day-number')],
    clip: { x: Math.round(c.x + c.width / 2 - 22), y: Math.round(c.y + c.height / 2 - 23), width: 44, height: 46 },
  });
});

test('mid-moment: the float sits above the bumped cell', async ({ page }) => {
  const { fab } = await coldLoad(page);
  await saveExpense(page, ['8', '5', '0'], fab);
  const float = page.getByTestId(`day-float-${today}`);
  await expect(float).toBeVisible({ timeout: 2000 });
  await expect(float).toHaveText('+¥850');
  const cell = await visibleDay(page, today);
  const fb = (await float.boundingBox())!;
  const cb = (await cell.boundingBox())!;
  // Horizontally centred on the cell (± 2pt), and above its vertical centre.
  expect(Math.abs(fb.x + fb.width / 2 - (cb.x + cb.width / 2))).toBeLessThan(2);
  expect(fb.y + fb.height / 2).toBeLessThan(cb.y + cb.height / 2);
});

test('reduced motion: no float, no bump, total cuts to the new value', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { fab } = await coldLoad(page);
  await page.getByLabel('Show numbers', { exact: true }).click();
  await startSampling(page, today);
  await saveExpense(page, ['5'], fab);
  await page.waitForTimeout(800);
  const samples = await stopSampling(page);
  expect(samples.every((s) => !s.float)).toBe(true);
  expect(Math.max(...samples.map((s) => s.scale))).toBeCloseTo(1, 2);
  const cell = await visibleDay(page, today);
  await expect(cell.getByTestId('day-total')).toHaveText('−5');
});
