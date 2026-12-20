/**
 * CalendarGrid — the 7-column month grid with a weekday header. Renders leading
 * blank cells for the month's starting weekday, then a `DayCell` per day carrying
 * its signed daily net. Selection is owned by the parent (Calendar screen).
 *
 * The month is grouped into explicit Sunday-first week rows of exactly seven
 * `flex: 1` cells (#40). The earlier layout laid every cell out in one
 * `flexWrap` row at `100/7 %` width; on device those seven percentage widths
 * could round past 100% and wrap the 7th cell onto a new line, collapsing the
 * week to 6 columns (Sunday looked skipped). Fixed-count rows guarantee 7.
 *
 * `pulseDay`/`pulseNonce` are pure pass-through to the one `DayCell` whose
 * `day` matches `pulseDay` — the landing-pulse ring a just-saved entry gets is
 * owned entirely by `DayCell`; this component only routes the nonce to the
 * right cell.
 *
 * `glide` (PRD suito-1.2 T-C): when the app returns to today after 5+ minutes
 * away, a selection ring glides from the old day's cell to today's
 * (spring d16 s200), holds a beat, and fades. The old day's position is read
 * in *this* grid (same day number, clamped) when the old selection was in
 * another month. Reduced motion: no ring at all; the selection just cuts.
 * A glide older than `GLIDE_FRESH_MS` is ignored, so a grid remounting later
 * (tab switch, pager rebuild) never replays it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import {
  daysInMonth,
  firstWeekday,
  signedAmount,
  WEEKDAYS,
  type CalendarView,
  type RecurrenceDate,
  type Transaction,
} from '../domain';
import {
  Txt,
  durations,
  easings,
  metrics,
  useMotion,
  useTheme,
  withAppDelay,
  withAppSpring,
  withAppTiming,
} from '../theme';
import { DayCell } from './DayCell';
import { useCalendarDensity } from './calendarDensity';

/** A request to glide the selection ring from `fromDay` onto the selected day. */
export interface TodayGlide {
  fromDay: number;
  /** Bumped per return-to-today so two in a row both play. */
  nonce: number;
  /** `Date.now()` when requested; stale requests are ignored. */
  at: number;
}

/** The T-C glide spring (PRD: d16 s200). */
export const GLIDE_SPRING = { damping: 16, stiffness: 200, mass: 1 } as const;
const GLIDE_FRESH_MS = 1500;
/** How long the ring rests on today before fading. */
const GLIDE_HOLD_MS = 700;
/** Default slot padding (roomy density; see calendarDensity.ts). */
const SLOT_PAD = 3;
const RING_OUTSET = 3;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface CalendarGridProps {
  y: number;
  m: number;
  /** Entries already filtered to (y, m). */
  monthEntries: Transaction[];
  selectedDay: number;
  today?: RecurrenceDate;
  /** Day-cell variant; defaults to the design's dot variant. */
  view?: CalendarView;
  /** The day, within this month, that should play the landing pulse. */
  pulseDay?: number;
  /** Nonce for that pulse — see `DayCell`'s `pulse` prop. */
  pulseNonce?: number;
  /** Return-to-today ring glide onto `selectedDay` (T-C). */
  glide?: TodayGlide | null;
  onSelectDay: (day: number) => void;
  /** Reports this grid's natural height (the pager sizes itself to the cursor month's). */
  onHeight?: (height: number) => void;
}

/**
 * Group month (y, m) into Sunday-first weeks of exactly seven cells: leading
 * `null`s for the starting weekday, one entry per day, then trailing `null`s so
 * the final week is also seven wide (keeps the `flex: 1` columns aligned). Pure
 * grouping over the existing date-math helpers — no date logic changes here.
 */
export function monthWeeks(y: number, m: number): (number | null)[][] {
  const lead = firstWeekday(y, m);
  const total = daysInMonth(y, m);
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: total }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function CalendarGrid({
  y,
  m,
  monthEntries,
  selectedDay,
  today,
  view,
  pulseDay,
  pulseNonce,
  glide,
  onSelectDay,
  onHeight,
}: CalendarGridProps) {
  const weeks = monthWeeks(y, m);
  const { colors } = useTheme();
  const density = useCalendarDensity();
  const slotPad = density.slotPad;
  const { enabled } = useMotion();

  // Cell geometry, relative to the grid: row y/height + slot x/width.
  const rows = useRef<Record<number, { y: number; h: number }>>({});
  const slots = useRef<Record<string, { x: number; w: number }>>({});
  const cellRect = (day: number): Rect | null => {
    const lead = weeks[0].findIndex((d) => d !== null);
    const index = lead + day - 1;
    const wi = Math.floor(index / 7);
    const di = index % 7;
    const row = rows.current[wi];
    const slot = slots.current[`${wi}-${di}`];
    if (!row || !slot) return null;
    return { x: slot.x + slotPad, y: row.y, w: slot.w - slotPad * 2, h: row.h };
  };

  const animatedH = density.animatedCellHeight;
  const weekStyle = useAnimatedStyle(() => (animatedH ? { height: animatedH.value } : {}));

  const [ringOn, setRingOn] = useState(false);
  const ringX = useSharedValue(0);
  const ringY = useSharedValue(0);
  const ringW = useSharedValue(0);
  const ringH = useSharedValue(0);
  const ringOpacity = useSharedValue(0);
  const playedNonce = useRef<number | null>(null);

  useEffect(() => {
    if (!glide || !enabled || playedNonce.current === glide.nonce) return;
    if (Date.now() - glide.at > GLIDE_FRESH_MS) return;
    playedNonce.current = glide.nonce;
    let tries = 0;
    let frame: number | null = null;
    const start = () => {
      const from = cellRect(Math.min(glide.fromDay, daysInMonth(y, m)));
      const to = cellRect(selectedDay);
      if (!from || !to) {
        // A freshly mounted page may not have laid out yet; give it a few frames.
        if (tries++ < 20) frame = requestAnimationFrame(start);
        return;
      }
      ringX.value = from.x;
      ringY.value = from.y;
      ringW.value = from.w;
      ringH.value = from.h;
      ringOpacity.value = 1;
      setRingOn(true);
      ringX.value = withAppSpring(to.x, GLIDE_SPRING);
      ringY.value = withAppSpring(to.y, GLIDE_SPRING);
      ringW.value = withAppSpring(to.w, GLIDE_SPRING);
      ringH.value = withAppSpring(to.h, GLIDE_SPRING);
      ringOpacity.value = withAppDelay(
        GLIDE_HOLD_MS,
        withAppTiming(0, { duration: durations.base, easing: easings.exit }, (finished) => {
          // Runs on the UI thread: without 'worklet' it is a Remote Function and
          // calling it throws → SIGABRT on device (1.2.0 crash, pm suito-1217-1).
          'worklet';
          if (finished) runOnJS(setRingOn)(false);
        }),
      );
    };
    start();
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glide?.nonce, enabled]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    left: ringX.value - RING_OUTSET,
    top: ringY.value - RING_OUTSET,
    width: ringW.value + RING_OUTSET * 2,
    height: ringH.value + RING_OUTSET * 2,
  }));

  // Build the daily totals once. Calling dayNet() from every cell filters the
  // whole month once per day, which becomes noticeable for a busy ledger.
  const dailyNets = new Map<number, number>();
  for (const entry of monthEntries) {
    dailyNets.set(entry.day, (dailyNets.get(entry.day) ?? 0) + signedAmount(entry));
  }

  return (
    <View onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height) : undefined}>
      <View style={styles.headerRow}>
        {WEEKDAYS.map((wd, i) => (
          <View key={i} style={styles.headSlot}>
            <Txt variant="microLabel" tone="dim">
              {wd}
            </Txt>
          </View>
        ))}
      </View>

      <View style={[styles.grid, { rowGap: density.rowGap }]}>
        {weeks.map((week, wi) => (
          <Animated.View
            key={wi}
            style={[styles.weekRow, animatedH && weekStyle]}
            testID="calendar-week"
            onLayout={(e: LayoutChangeEvent) => {
              const { y: rowY, height } = e.nativeEvent.layout;
              rows.current[wi] = { y: rowY, h: height };
            }}
          >
            {week.map((day, di) => (
              <View
                key={di}
                style={[styles.slot, { paddingHorizontal: slotPad }]}
                onLayout={(e: LayoutChangeEvent) => {
                  const { x, width } = e.nativeEvent.layout;
                  slots.current[`${wi}-${di}`] = { x, w: width };
                }}
              >
                {day != null && (
                  <DayCell
                    day={day}
                    net={dailyNets.get(day) ?? 0}
                    selected={day === selectedDay}
                    today={today?.y === y && today.m === m && today.day === day}
                    view={view}
                    pulse={day === pulseDay ? pulseNonce : undefined}
                    onPress={onSelectDay}
                  />
                )}
              </View>
            ))}
          </Animated.View>
        ))}
        {ringOn && (
          <Animated.View
            pointerEvents="none"
            testID="selection-glide-ring"
            style={[styles.ring, { borderColor: colors.positive }, ringStyle]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A calendar row: seven equal flex columns, so exactly 7 fit per row on every
  // platform (no subpixel wrap). Shared by the weekday header and the day rows.
  weekRow: { flexDirection: 'row' },
  headerRow: { flexDirection: 'row', marginBottom: 6 },
  grid: { rowGap: 6 },
  headSlot: { flex: 1, alignItems: 'center' },
  // Each column is 1/7 of the row; its DayCell stretches to fill the padding box.
  slot: { flex: 1, paddingHorizontal: SLOT_PAD },
  ring: {
    position: 'absolute',
    borderWidth: 2,
    borderRadius: metrics.dayCellRadius + RING_OUTSET,
  },
});
