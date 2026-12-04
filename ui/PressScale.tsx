/**
 * PressScale — a Pressable that springs inward while held.
 *
 * Kaji's controls previously reported a press by swapping a fill color or
 * dropping opacity. That works, but it is a *state* change: it tells you the
 * button is pressed, not that your touch was received. A scale change is
 * motion, and motion is what reads as acknowledgement — the same reason iOS
 * buttons shrink rather than merely tint.
 *
 * Two sizes of feedback (`pressScale` in theme/motion): small square controls
 * take the bigger factor because a 3% change on a 34px button is invisible,
 * while wide surfaces take the smaller one because the same factor on a
 * full-width CTA looks like the layout is collapsing.
 *
 * ## `sink` — the physical press (ADR-0007 P-C)
 *
 * Keypad keys and primary buttons don't scale; they *sink*. Passing
 * `sink="key"` or `sink="primary"` (one prop, nothing else changes) makes the
 * element rest on a hard offset shadow (`sinkDepth`: 4pt keys / 5pt primary;
 * `card3` / `brandSecondary`) and translate down into it while held — in on
 * `springs.sinkIn`, out on the underdamped `springs.sinkOut` so the release
 * visibly rebounds.
 *
 * The shadow is the element's own `boxShadow` (0 blur), so it follows the
 * caller's border radius and needs no wrapper view — a wrapper would break
 * callers whose `style` sizes the button in percent of *its* parent (the
 * keypad's `width: '23%'`). Because a box-shadow travels with its element, the
 * shadow's offset is driven in lock-step with the translate (`depth - y`):
 * the element moves down by `y` while its shadow shrinks by `y`, so the
 * shadow's bottom edge stays put on the surface and the element reads as
 * pressing into it. Reduced motion keeps the resting shadow and the caller's
 * pressed tint, and never translates.
 *
 * The scale is driven from `onPressIn`/`onPressOut` rather than Pressable's
 * `({ pressed })` style callback, because that callback only re-renders on
 * press state changes — it cannot express the *return* journey, so a release
 * would snap back with no animation at all.
 *
 * Callers may still pass the function form of `style` to keep an existing
 * pressed-state tint. It is resolved here against locally-tracked press state
 * and handed to the animated component as a plain array: reanimated has to
 * *see* the animated style inside the `style` prop to attach to it, and a
 * function style is opaque to it (the scale would silently never apply). The
 * extra render this costs is one Pressable would have done anyway for a
 * function style.
 *
 * Under reduced motion the component holds scale 1 and falls back to a plain
 * Pressable with the caller's original style contract untouched (plus the
 * resting shadow for `sink`).
 */
import React, { useCallback, useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { pressScale, sinkDepth, springs, useMotion, useTheme, withAppSpring } from '../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type SinkKind = keyof typeof sinkDepth;

export interface PressScaleProps extends Omit<PressableProps, 'style'> {
  /**
   * How far to press in. `control` (0.94) for small square targets — icon
   * buttons, the FAB; `surface` (0.98) for wide ones — option tiles, rows.
   * Defaults to `control`. Ignored when `sink` is set.
   */
  scale?: keyof typeof pressScale;
  /**
   * Press by sinking into a hard offset shadow instead of scaling (ADR-0007
   * P-C): `key` for keypad keys, `primary` for filled CTAs (Save, sheet CTAs).
   */
  sink?: SinkKind;
  /**
   * Same contract as Pressable's `style`, including the `({ pressed })`
   * function form — so a caller can keep its existing pressed-state tint and
   * gain the scale on top.
   */
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  children?: React.ReactNode;
}

/** The resting hard shadow for a sink kind, as a plain (non-animated) style. */
export function sinkShadow(depth: number, color: string, offset = depth): ViewStyle {
  'worklet';
  return {
    boxShadow: [{ offsetX: 0, offsetY: offset, blurRadius: 0, spreadDistance: 0, color }],
  };
}

export function PressScale({
  scale = 'control',
  sink,
  style,
  onPressIn,
  onPressOut,
  disabled,
  children,
  ...rest
}: PressScaleProps) {
  const { enabled } = useMotion();
  const { colors } = useTheme();
  const progress = useSharedValue(1);
  const sunk = useSharedValue(0);
  const target = pressScale[scale];
  const depth = sink ? sinkDepth[sink] : 0;
  // A disabled primary rests on the neutral key shadow, not the brand one, so
  // a greyed-out CTA doesn't read as a live blue button.
  const shadowColor = sink === 'primary' && !disabled ? colors.brandSecondary : colors.card3;
  // A disabled control must not appear to respond at all — Pressable swallows
  // the press, but onPressIn still fires on some platforms, so gate here too.
  const animate = enabled && !disabled;

  const [pressed, setPressed] = useState(false);

  const handlePressIn = useCallback<NonNullable<PressableProps['onPressIn']>>(
    (event) => {
      setPressed(true);
      if (sink) sunk.value = withAppSpring(depth, springs.sinkIn);
      else progress.value = withAppSpring(target, springs.press);
      onPressIn?.(event);
    },
    [onPressIn, progress, sunk, sink, depth, target],
  );

  const handlePressOut = useCallback<NonNullable<PressableProps['onPressOut']>>(
    (event) => {
      setPressed(false);
      if (sink) sunk.value = withAppSpring(0, springs.sinkOut);
      else progress.value = withAppSpring(1, springs.press);
      onPressOut?.(event);
    },
    [onPressOut, progress, sunk, sink],
  );

  const animatedStyle = useAnimatedStyle(() => {
    if (!sink) return { transform: [{ scale: progress.value }] };
    return {
      transform: [{ translateY: sunk.value }],
      ...sinkShadow(depth, shadowColor, depth - sunk.value),
    };
  });

  if (!animate) {
    const restingShadow = sink ? sinkShadow(depth, shadowColor) : undefined;
    const plainStyle: PressableProps['style'] =
      typeof style === 'function'
        ? (state) => [style(state), restingShadow]
        : [style, restingShadow];
    return (
      <Pressable
        {...rest}
        disabled={disabled}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={sink ? plainStyle : (style as PressableProps['style'])}
      >
        {children}
      </Pressable>
    );
  }

  const base = typeof style === 'function' ? style({ pressed }) : style;

  return (
    <AnimatedPressable
      {...rest}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[base, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
