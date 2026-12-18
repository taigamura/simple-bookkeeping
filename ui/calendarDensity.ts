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
  /** When set, week rows take their height from this (the fold morph);
   *  `cellHeight` is then only the settled value. */
  animatedCellHeight?: SharedValue<number>;
}

export const ROOMY: CalendarDensity = {
  compact: false,
  cellHeight: metrics.dayCellHeight,
  rowGap: 6,
  slotPad: 3,
};

/** Full width, shorter cells only (2026-12-19: the side-by-side fold read as
 *  crammed). Number over dot still fits: 16 + 2 + 10 = 28. */
export const COMPACT: CalendarDensity = {
  compact: true,
  cellHeight: 32,
  rowGap: 6,
  slotPad: 3,
};

export const CalendarDensityContext = createContext<CalendarDensity>(ROOMY);

export const useCalendarDensity = () => useContext(CalendarDensityContext);
