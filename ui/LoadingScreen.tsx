import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import {
  easings,
  springs,
  useMotion,
  withAppSequence,
  withAppSpring,
  withAppTiming,
  Txt,
} from '../theme';
import { useTheme } from '../theme/ThemeProvider';
import { strings } from '../i18n';

const lightIcon = require('../assets/splash-icon.png');
const darkIcon = require('../assets/splash-icon-dark.png');

/**
 * Kippu mark geometry, from `assets/brand/kippu-mark.svg` (viewBox units):
 * bars (6,9) 30×9 and (6,23) 18×9 with rx 4.5, dot centred (31.5,27.5) r 4.5.
 * The drawn box is 30×23 units; it is scaled to the native splash's mark size.
 *
 * The native splash uses a 200pt image whose mark occupies 80% of its width.
 */
const NATIVE_IMAGE_SIZE = 200;
const MARK_WIDTH = NATIVE_IMAGE_SIZE * 0.8;
const MARK_SCALE = MARK_WIDTH / 30;
const BAR_HEIGHT = 9 * MARK_SCALE;
const MARK_HEIGHT = 23 * MARK_SCALE;
const LOWER_TOP = 14 * MARK_SCALE;
const LOWER_WIDTH = 18 * MARK_SCALE;
const DOT_SIZE = 9 * MARK_SCALE;
/** The wordmark sits this far below the mark, and rises this far into place. */
const WORD_GAP = 18;
const WORD_RISE = 10;
export const WORDMARK = 'Suito';

/**
 * L-A logo draw-in (ADR-0007), measured from the first React frame (ms).
 *
 * The first frame is the native splash raster (an opaque picture of the
 * *finished* mark), so nothing can be seen to draw until it has gone: it holds
 * one frame's worth and then fades quickly, and the top bar starts drawing the
 * moment it has cleared. From there the PRD's cadence: second bar +140, dot
 * pops at +420 (spring d10 s260 m0.7), wordmark rises at +560.
 *
 * Budget: `ASSEMBLY_DURATION + EXIT_DURATION` ≤ 1s, so a ready app is never
 * held behind the overlay for longer than that (pinned in the unit test and
 * `e2e/launch-logo.spec.ts`).
 */
const HANDOFF_HOLD = 40;
const HANDOFF_FADE = 120;
const DRAW_START = HANDOFF_HOLD + HANDOFF_FADE;
const BAR_DRAW = 420;
const LOWER_DELAY = 140;
const DOT_DELAY = 420;
const WORD_DELAY = 560;
const WORD_DURATION = 200;

/** Time for every piece to land; the exit is a separate short crossfade. */
export const ASSEMBLY_DURATION = 860;
export const EXIT_DURATION = 140;

/**
 * The draw-in timeline, exported so its invariants (order, cadence, the 1s
 * budget, nothing drawing under the raster) are asserted rather than left as
 * a comment that drifts.
 */
export const TIMELINE = {
  handoffClear: HANDOFF_HOLD + HANDOFF_FADE,
  top: { start: DRAW_START, travel: BAR_DRAW },
  lower: { start: DRAW_START + LOWER_DELAY, travel: BAR_DRAW },
  dot: { start: DRAW_START + DOT_DELAY },
  word: { start: DRAW_START + WORD_DELAY, travel: WORD_DURATION },
} as const;

interface LoadingScreenProps {
  /** The Calendar is mounted behind this screen and can safely be revealed. */
  ready: boolean;
  /** Called after the mark has drawn in and this screen has faded away. */
  onFinished: () => void;
}

/**
 * Native-splash handoff and Kippu mark draw-in (ADR-0007 L-A).
 *
 * The first React frame is the exact same 200pt raster as the native splash,
 * avoiding a size jump. It fades out and the mark draws itself at the same
 * apparent 160pt size: each bar grows from its left cap to full length (a
 * width animation on a 2-view stage, cheap and pill-shaped throughout), the
 * dot pops with an overshooting spring, and the "Suito" wordmark rises in
 * beneath. Once the app is genuinely ready, this overlay fades to the
 * already-mounted Calendar. Reduced Motion renders the complete raster (a
 * static mark) and reveals the Calendar without scheduling any animation.
 */
export function LoadingScreen({ ready, onFinished }: LoadingScreenProps) {
  const { colors, mode } = useTheme();
  const { enabled, resolved } = useMotion();
  const [assemblyComplete, setAssemblyComplete] = useState(resolved && !enabled);
  const onFinishedRef = useRef(onFinished);

  const handoffOpacity = useSharedValue(1);
  // Bars rest at full length (invisible) so that no frame ever shows a
  // partially-drawn bar unless the draw-in is actually running.
  const topWidth = useSharedValue(MARK_WIDTH);
  const lowerWidth = useSharedValue(LOWER_WIDTH);
  const topOpacity = useSharedValue(0);
  const lowerOpacity = useSharedValue(0);
  const dotScale = useSharedValue(0);
  const dotOpacity = useSharedValue(0);
  const wordY = useSharedValue(0);
  const wordOpacity = useSharedValue(0);
  const screenOpacity = useSharedValue(1);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    screenOpacity.value = 1;

    if (!resolved || !enabled) {
      handoffOpacity.value = 1;
      topWidth.value = MARK_WIDTH;
      lowerWidth.value = LOWER_WIDTH;
      topOpacity.value = 0;
      lowerOpacity.value = 0;
      dotOpacity.value = 0;
      wordY.value = 0;
      wordOpacity.value = 0;
      setAssemblyComplete(resolved);
      return;
    }

    setAssemblyComplete(false);
    handoffOpacity.value = 1;
    topWidth.value = 0;
    lowerWidth.value = 0;
    topOpacity.value = 0;
    lowerOpacity.value = 0;
    dotScale.value = 0;
    dotOpacity.value = 0;
    wordY.value = WORD_RISE;
    wordOpacity.value = 0;

    // The first short hold guarantees iOS paints one matching handoff frame.
    handoffOpacity.value = withAppSequence(
      withAppTiming(1, { duration: HANDOFF_HOLD }),
      withAppTiming(0, { duration: HANDOFF_FADE, easing: easings.exit }),
    );
    const draw = (width: typeof topWidth, opacity: typeof topOpacity, start: number, to: number) => {
      width.value = withAppSequence(
        withAppTiming(0, { duration: start }),
        withAppTiming(to, { duration: BAR_DRAW, easing: easings.tear }),
      );
      opacity.value = withAppSequence(
        withAppTiming(0, { duration: start }),
        withAppTiming(1, { duration: 1 }),
      );
    };
    draw(topWidth, topOpacity, TIMELINE.top.start, MARK_WIDTH);
    draw(lowerWidth, lowerOpacity, TIMELINE.lower.start, LOWER_WIDTH);
    dotOpacity.value = withAppSequence(
      withAppTiming(0, { duration: TIMELINE.dot.start }),
      withAppTiming(1, { duration: 80 }),
    );
    dotScale.value = withAppSequence(
      withAppTiming(0, { duration: TIMELINE.dot.start }),
      withAppSpring(1, springs.dotPop),
    );
    wordOpacity.value = withAppSequence(
      withAppTiming(0, { duration: TIMELINE.word.start }),
      withAppTiming(1, { duration: WORD_DURATION, easing: easings.standard }),
    );
    wordY.value = withAppSequence(
      withAppTiming(WORD_RISE, { duration: TIMELINE.word.start }),
      withAppTiming(0, { duration: WORD_DURATION, easing: easings.standard }),
    );

    const timer = setTimeout(() => setAssemblyComplete(true), ASSEMBLY_DURATION);
    return () => clearTimeout(timer);
    // Reanimated shared values have stable identity by contract; the motion
    // decision is the only input that should restart the assembly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, resolved]);

  useEffect(() => {
    if (!resolved || !ready || !assemblyComplete) return;

    if (!enabled) {
      onFinishedRef.current();
      return;
    }

    screenOpacity.value = withAppTiming(0, {
      duration: EXIT_DURATION,
      easing: easings.exit,
    });
    const timer = setTimeout(() => onFinishedRef.current(), EXIT_DURATION);
    return () => clearTimeout(timer);
    // `screenOpacity` is a stable Reanimated shared value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assemblyComplete, enabled, ready, resolved]);

  const screenStyle = useAnimatedStyle(() => ({ opacity: screenOpacity.value }));
  const handoffStyle = useAnimatedStyle(() => ({ opacity: handoffOpacity.value }));
  const topStyle = useAnimatedStyle(() => ({
    opacity: topOpacity.value,
    width: topWidth.value,
  }));
  const lowerStyle = useAnimatedStyle(() => ({
    opacity: lowerOpacity.value,
    width: lowerWidth.value,
  }));
  const dotStyle = useAnimatedStyle(() => ({
    opacity: dotOpacity.value,
    transform: [{ scale: dotScale.value }],
  }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateY: wordY.value }],
  }));

  return (
    <Animated.View
      testID="loading-screen"
      accessible
      accessibilityLabel={strings.a11y.loadingKaji}
      style={[styles.root, { backgroundColor: colors.bg }, screenStyle]}
    >
      <View style={styles.markStage}>
        <Animated.Image
          testID="splash-handoff-icon"
          source={mode === 'dark' ? darkIcon : lightIcon}
          accessibilityIgnoresInvertColors
          resizeMode="contain"
          style={[styles.handoffIcon, handoffStyle]}
        />
        <View style={styles.mark} accessibilityElementsHidden>
          <Animated.View
            testID="logo-bar-top"
            style={[styles.topBar, { backgroundColor: colors.positive }, topStyle]}
          />
          <Animated.View
            testID="logo-bar-lower"
            style={[styles.lowerBar, { backgroundColor: colors.brandSecondary }, lowerStyle]}
          />
          <Animated.View
            testID="logo-dot"
            style={[styles.dot, { backgroundColor: colors.positive }, dotStyle]}
          />
        </View>
        <Animated.View style={[styles.word, wordStyle]} accessibilityElementsHidden>
          <Txt testID="logo-wordmark" variant="screenTitle" style={{ color: colors.ink }}>
            {WORDMARK}
          </Txt>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markStage: {
    width: NATIVE_IMAGE_SIZE,
    height: NATIVE_IMAGE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handoffIcon: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: NATIVE_IMAGE_SIZE,
    height: NATIVE_IMAGE_SIZE,
  },
  mark: {
    width: MARK_WIDTH,
    height: MARK_HEIGHT,
  },
  topBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
  },
  lowerBar: {
    position: 'absolute',
    left: 0,
    top: LOWER_TOP,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
  },
  dot: {
    position: 'absolute',
    right: 0,
    top: LOWER_TOP,
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
  },
  /** Below the mark, outside its box, so the mark stays centred on the raster. */
  word: {
    position: 'absolute',
    top: (NATIVE_IMAGE_SIZE + MARK_HEIGHT) / 2 + WORD_GAP,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
