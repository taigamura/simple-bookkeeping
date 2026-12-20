/**
 * Calendar density (Day list C2, owner pick 2026-12-18). The Calendar screen
 * folds its month to a compact grid when the selected day's receipt would not
 * fit under the full-size month; the grid and its day cells read the density
 * from here rather than threading a prop through MonthPager → PeriodPager →
 * CalendarGrid → DayCell.
 */
import { createContext, useContext } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { metrics } from '../theme';

export interface CalendarDensity {
  compact: boolean;
  cellHeight: number;
  rowGap: number;
  slotPad: number;
  /** Day number size and the dot/total stage under it. */
  numberSize: number;
  indicatorHeight: number;
  /** Gap between the number and the stage. */
  contentGap: number;
  /** When set, week rows take their height from this (the fold morph);
   *  `cellHeight` is then only the settled value. */
  animatedCellHeight?: SharedValue<number>;
}

export const ROOMY: CalendarDensity = {
  compact: false,
  cellHeight: metrics.dayCellHeight,
  rowGap: 6,
  slotPad: 3,
  numberSize: 13,
  indicatorHeight: 10,
  contentGap: 2,
};

/** Full width, shorter cells only (2026-12-19: the side-by-side fold read as
 *  crammed). Smaller number and dot stage (2026-12-19, owner: "dates and
 *  dots a little crammed"): ~13 + 1 + 6 = 20 in 32, so air above and below. */
export const COMPACT: CalendarDensity = {
  compact: true,
  cellHeight: 32,
  rowGap: 6,
  slotPad: 3,
  numberSize: 11,
  indicatorHeight: 6,
  contentGap: 1,
};

export const CalendarDensityContext = createContext<CalendarDensity>(ROOMY);

export const useCalendarDensity = () => useContext(CalendarDensityContext);
