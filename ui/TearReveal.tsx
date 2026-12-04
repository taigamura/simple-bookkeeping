/**
 * TearReveal — the ticket-tear entrance (ADR-0007 S-C): its child is revealed
 * left → right, as if torn off a stub, over `durations.tear` on `easings.tear`.
 *
 * ## The clip, without a clip
 *
 * The web mockup is a `clip-path: inset(0 100% 0 0)` → `inset(0)` animation.
 * React Native has no clip-path, and animating a mask's `width` would be a
 * layout animation (every frame re-measures the row and its siblings). So the
 * clip is emulated with two counter-translated views, transforms only:
 *
 * - the **window** (`overflow: hidden`) starts one full width to the left and
 *   slides right to 0;
 * - the **content** inside it starts one full width to the *right* and slides
 *   left to 0.
 *
 * The two translations cancel, so the content never moves on screen; only the
 * window's right edge sweeps across it — exactly the visible effect of the
 * inset clip, on the UI thread, with no layout work. The width comes from the
 * first `onLayout`; until it is known the row is held invisible (one frame), so
 * it never flashes in unclipped.
 *
 * ## Stagger without plumbing
 *
 * Rows that mount in the same burst (a day's list swapping in) tear in 45ms
 * apart, capped at 6 (`tearDelay`). Callers may pass `index`; when they don't,
 * the index is the row's position in its mount burst — rows mounting within
 * `BURST_MS` of the first one count up from 0. List rows render in list order,
 * so this is the list index without threading it through every screen.
 *
 * Motion off: no transforms, no delay; the wrappers are inert.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { durations, easings, tearDelay, useMotion, withAppDelay, withAppTiming } from '../theme';

/** Rows mounting within this window of the first share one stagger sequence. */
const BURST_MS = 120;
let burstStart = -Infinity;
let burstCount = 0;

/** Next index in the current mount burst (exported for tests). */
export function nextBurstIndex(now: number = Date.now()): number {
  if (now - burstStart > BURST_MS) {
    burstStart = now;
    burstCount = 0;
  }
  return burstCount++;
}

interface TearRevealProps {
  /** Position in the list, for the stagger. Defaults to the mount-burst index. */
  index?: number;
  children: React.ReactNode;
}

export function TearReveal({ index, children }: TearRevealProps) {
  const { enabled } = useMotion();
  // Decided once, at mount: an entrance is a mount-time event.
  const [play] = useState(() => enabled);
  const [order] = useState(() => (play ? (index ?? nextBurstIndex()) : 0));
  const width = useSharedValue(0);
  // 0 = fully clipped, 1 = fully revealed.
  const progress = useSharedValue(play ? 0 : 1);
  const [measured, setMeasured] = useState(!play);

  useEffect(() => {
    if (!play || !measured) return;
    progress.value = withAppDelay(
      tearDelay(order),
      withAppTiming(1, { duration: durations.tear, easing: easings.tear }),
    );
    // progress is a stable shared value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, measured, order]);

  const onLayout = (e: LayoutChangeEvent) => {
    width.value = e.nativeEvent.layout.width;
    if (!measured) setMeasured(true);
  };

  const windowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -(1 - progress.value) * width.value }],
  }));
  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - progress.value) * width.value }],
  }));

  return (
    <Animated.View
      testID="tear-window"
      onLayout={play ? onLayout : undefined}
      style={[styles.window, play && windowStyle, !measured && styles.hidden]}
    >
      <Animated.View testID="tear-content" style={play ? contentStyle : undefined}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  window: { overflow: 'hidden', width: '100%', alignSelf: 'stretch' },
  hidden: { opacity: 0 },
});

