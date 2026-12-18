/**
 * Calendar density (Day list C2, owner pick 2026-12-18). The Calendar screen
 * folds its month to a compact grid when the selected day's receipt would not
 * fit under the full-size month; the grid and its day cells read the density
 * from here rather than threading a prop through MonthPager → PeriodPager →
 * CalendarGrid → DayCell.
 */
import { createContext, useContext } from 'react';

import { metrics } from '../theme';

export interface CalendarDensity {
  compact: boolean;
  cellHeight: number;
  rowGap: number;
  slotPad: number;
}

export const ROOMY: CalendarDensity = {
  compact: false,
  cellHeight: metrics.dayCellHeight,
  rowGap: 6,
  slotPad: 3,
};

/** Number over dot still fits: 16 (number) + 2 (gap) + 10 (indicator) = 28. */
export const COMPACT: CalendarDensity = {
  compact: true,
  cellHeight: 30,
  rowGap: 3,
  slotPad: 1.5,
};

export const CalendarDensityContext = createContext<CalendarDensity>(ROOMY);

export const useCalendarDensity = () => useContext(CalendarDensityContext);
