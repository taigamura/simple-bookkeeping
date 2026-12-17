/**
 * MilestoneCard — the M-B celebration (PRD suito-1.2, ADR-0007 rule 5).
 *
 * A light scrim over the whole app, ~44 confetti pieces in the brand colours
 * falling behind a card that bounces in (scale .3 → 1.06 → .97 → 1, 560 ms),
 * with a heavy haptic at the peak of the bounce. Tap anywhere, or wait 4 s,
 * and it fades away. Reduced motion: the card fades in, no confetti, no bounce.
 *
 * The host decides *when* (never over the Entry sheet) and persists the
 * milestone as seen; this component only plays it and reports dismissal.
 * Confetti is deterministic per index (no Math.random) so screenshots are
 * stable and the same moment always looks the same.
 */
import { Feather } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { yen, type Milestone } from '../domain';
import { strings } from '../i18n';
import { milestoneReached } from '../platform/haptics';
import {
  Txt,
  durations,
  easings,
  metrics,
  shadows,
  useMotion,
  useTheme,
  withAppDelay,
  withAppSequence,
  withAppTiming,
} from '../theme';

export const CONFETTI_COUNT = 44;
export const CONFETTI_MS = 2200;
export const AUTO_DISMISS_MS = 4000;
/** Bounce keyframes: .3 → 1.06 (peak) → .97 → 1, 560 ms in all. */
const BOUNCE = { peak: 240, dip: 160, settle: 160 } as const;

interface MilestoneCardProps {
  milestone: Milestone;
  symbol: string;
  onDismiss: () => void;
}

function copyFor(milestone: Milestone, symbol: string) {
  const s = strings.moments;
  switch (milestone.kind) {
    case 'first-entry':
      return { icon: 'check' as const, title: s.firstEntryTitle, body: s.firstEntryBody };
    case 'streak':
      return { icon: 'zap' as const, title: s.streakTitle(milestone.days), body: s.streakBody };
    case 'under-budget':
      return {
        icon: 'award' as const,
        title: s.underBudgetTitle(milestone.m, yen(milestone.under, symbol)),
        body: s.underBudgetBody,
      };
  }
}

/** Deterministic 0..1 noise for confetti piece `i`, channel `k`. */
function noise(i: number, k: number): number {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function MilestoneCard({ milestone, symbol, onDismiss }: MilestoneCardProps) {
  const { colors } = useTheme();
  const { enabled } = useMotion();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const scale = useSharedValue(enabled ? 0.3 : 1);
  const opacity = useSharedValue(0);
  const scrim = useSharedValue(0);
  const leaving = useRef(false);
  const copy = copyFor(milestone, symbol);

  const dismiss = () => {
    if (leaving.current) return;
    leaving.current = true;
    const done = () => onDismiss();
    scrim.value = withAppTiming(0, { duration: durations.quick, easing: easings.exit });
    opacity.value = withAppTiming(
      0,
      { duration: durations.quick, easing: easings.exit },
      (finished) => {
        'worklet'; // UI-thread callback; see ui/CalendarGrid.tsx ring fade.
        if (finished) runOnJS(done)();
      },
    );
  };

  useEffect(() => {
    scrim.value = withAppTiming(1, { duration: durations.base, easing: easings.standard });
    let peak: ReturnType<typeof setTimeout> | null = null;
    if (enabled) {
      opacity.value = withAppTiming(1, { duration: durations.quick, easing: easings.standard });
      scale.value = withAppSequence(
        withAppTiming(1.06, { duration: BOUNCE.peak, easing: easings.standard }),
        withAppTiming(0.97, { duration: BOUNCE.dip, easing: easings.inOut }),
        withAppTiming(1, { duration: BOUNCE.settle, easing: easings.inOut }),
      );
      peak = setTimeout(milestoneReached, BOUNCE.peak);
    } else {
      opacity.value = withAppTiming(1, { duration: durations.base, easing: easings.standard });
      milestoneReached();
    }
    const auto = setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => {
      if (peak) clearTimeout(peak);
      clearTimeout(auto);
    };
    // Plays once per mount; the host remounts (keyed) for a new milestone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  const palette = [colors.positive, colors.brandSecondary, colors.warning, colors.deep, colors.positive];

  return (
    <View
      style={StyleSheet.absoluteFill}
      testID="milestone-overlay"
      onLayout={(e: LayoutChangeEvent) => setSize(e.nativeEvent.layout)}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={dismiss}
        accessibilityRole="button"
        accessibilityLabel={`${strings.moments.milestoneA11y}: ${copy.title}`}
        accessibilityHint={strings.moments.dismissHint}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]} />
        {enabled && size && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {Array.from({ length: CONFETTI_COUNT }, (_, i) => (
              <ConfettiPiece
                key={i}
                index={i}
                width={size.width}
                height={size.height}
                color={palette[i % palette.length]}
              />
            ))}
          </View>
        )}
        <View style={styles.center} pointerEvents="box-none">
          <Animated.View
            testID="milestone-card"
            style={[styles.card, shadows.card, { backgroundColor: colors.card }, cardStyle]}
          >
            <View style={[styles.badge, { backgroundColor: colors.positive }]}>
              <Feather name={copy.icon} size={26} color={colors.onPositive} />
            </View>
            <Txt variant="screenTitle" tone="ink" style={styles.title}>
              {copy.title}
            </Txt>
            <Txt variant="secondary" tone="muted" style={styles.body}>
              {copy.body}
            </Txt>
            <Txt variant="microLabel" tone="dim" style={styles.hint}>
              {strings.moments.dismissHint}
            </Txt>
          </Animated.View>
        </View>
      </Pressable>
    </View>
  );
}

function ConfettiPiece({
  index,
  width,
  height,
  color,
}: {
  index: number;
  width: number;
  height: number;
  color: string;
}) {
  const progress = useSharedValue(0);
  const piece = useMemo(() => {
    const w = 6 + Math.round(noise(index, 1) * 4);
    return {
      x: noise(index, 2) * (width - w),
      startY: -24 - noise(index, 3) * height * 0.35,
      drift: (noise(index, 4) - 0.5) * 60,
      spin: (noise(index, 5) - 0.5) * 1080,
      delay: Math.round(noise(index, 6) * 400),
      w,
      h: w * (noise(index, 7) > 0.5 ? 1.6 : 1),
      round: noise(index, 8) > 0.7,
    };
  }, [index, width, height]);

  useEffect(() => {
    progress.value = withAppDelay(
      piece.delay,
      withAppTiming(1, {
        duration: CONFETTI_MS - piece.delay,
        easing: Easing.bezier(0.45, 0, 0.75, 1),
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fall = height - piece.startY + 40;
  const style = useAnimatedStyle(() => ({
    opacity: progress.value < 0.85 ? 1 : (1 - progress.value) / 0.15,
    transform: [
      { translateX: piece.drift * progress.value },
      { translateY: fall * progress.value },
      { rotate: `${piece.spin * progress.value}deg` },
    ],
  }));

  return (
    <Animated.View
      testID="confetti-piece"
      style={[
        styles.piece,
        {
          left: piece.x,
          top: piece.startY,
          width: piece.w,
          height: piece.h,
          backgroundColor: color,
          borderRadius: piece.round ? piece.w / 2 : 1.5,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(12,14,24,0.28)' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  card: {
    width: 288,
    maxWidth: '86%',
    borderRadius: metrics.cardRadius,
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 18,
    alignItems: 'center',
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: { textAlign: 'center' },
  body: { textAlign: 'center', marginTop: 8, lineHeight: 18 },
  hint: { marginTop: 18 },
  piece: { position: 'absolute' },
});
