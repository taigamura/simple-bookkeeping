/**
 * Keypad — a 4-column entry calculator in the classic phone-calculator shape
 * (see the grid note below): digits, `00`, arithmetic operators, clear, equals, ⌫. It is presentational: each press reports a `KeypadKey`
 * and the parent applies `pressKey` from the domain.
 *
 * Every key is a flat `PressScale` (`control` scale) with the `pressed`→`card3`
 * fill swap. Keys were raised on a sink shadow in the first 1.2.0 build
 * (ADR-0007 P-C) and flattened again after the device check (owner,
 * 2026-12-04: "raised keys on calc are unnecessary"); the sink press stays on
 * primary CTAs only.
 *
 * ## Compact sizing
 *
 * The pad is the tallest single block in the Entry sheet (~296px of a ~760px
 * form), so it is the first thing that has to give when the sheet is opened on
 * a short screen. `scale` shrinks the key height, the row gap and the glyph —
 * but **not** below `MIN_KEY_HEIGHT`. A key that keeps shrinking to fit
 * eventually becomes a key you cannot reliably hit, and a calculator you
 * mis-tap is worse than one you have to scroll to; the Entry sheet takes the
 * remainder as scroll rather than asking for more here.
 *
 * Key *width* is untouched: it is a percentage of the row, so keys stay wide
 * targets even at the floor, and the 4-column grid never reflows.
 */
import { Feather } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { KeypadKey } from '../domain';
import { strings } from '../i18n';
import { keypadTap } from '../platform/haptics';
import { useTheme, metrics, Txt } from '../theme';
import { PressScale } from './PressScale';

/**
 * Classic calculator shape (owner pick, 2026-12-18, canvas option A):
 *
 *   C  ⌫  ÷  ×
 *   7  8  9  −
 *   4  5  6  +
 *   1  2  3  =   (= two rows tall)
 *   0 ───  00
 *
 * React Native flex has no row spans, so the pad is a top row plus a body of
 * two columns: a 3-wide digit block (wrap) and the − + = operator column.
 * Widths are percentages of the pad so the 4 columns line up without a layout
 * pass: a key is 23%, the three gaps share the remaining 8%.
 */
const TOP: KeypadKey[] = ['clear', 'del', 'divide', 'multiply'];
const DIGITS: KeypadKey[] = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00'];
const OPS: KeypadKey[] = ['subtract', 'add', 'equals'];

const KEY_W = 23;
const GAP_W = (100 - KEY_W * 4) / 3;
const BLOCK_W = KEY_W * 3 + GAP_W * 2;
/** Inside the digit block, percentages are of the block, not the pad. */
const IN_BLOCK_KEY = `${(KEY_W / BLOCK_W) * 100}%` as const;
const IN_BLOCK_WIDE = `${((KEY_W * 2 + GAP_W) / BLOCK_W) * 100}%` as const;

type KeyRole = 'digit' | 'op' | 'equals' | 'edit';
const roleOf = (key: KeypadKey): KeyRole =>
  key === 'equals'
    ? 'equals'
    : key === 'add' || key === 'subtract' || key === 'multiply' || key === 'divide'
      ? 'op'
      : key === 'clear' || key === 'del'
        ? 'edit'
        : 'digit';

/** #RRGGBB + alpha → rgba(). */
function tint(hex: string, a: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

const DISPLAY: Partial<Record<KeypadKey, string>> = {
  clear: 'C',
  divide: '÷',
  multiply: '×',
  add: '+',
  subtract: '−',
  equals: '=',
};

/**
 * Smallest key height we will render. Keys are ~23% of the sheet width (about
 * 85pt, nearly twice iOS's 44pt target horizontally), so a 40pt-tall key is
 * still a ~3400pt² target; going this far is what lets the whole form fit an
 * ordinary iPhone without a scroll.
 */
const MIN_KEY_HEIGHT = 40;

export function Keypad({
  onKey,
  scale = 1,
}: {
  onKey: (key: KeypadKey) => void;
  /** Compact factor in (0, 1] applied to key height, row gap and glyph size. */
  scale?: number;
}) {
  const { colors, mode } = useTheme();
  const keyHeight = Math.max(MIN_KEY_HEIGHT, Math.round(metrics.keypadKeySize * scale));
  const rowGap = Math.max(5, Math.round(metrics.keypadGap * scale));
  const digitSize = Math.max(18, Math.round(22 * scale));
  const iconSize = Math.max(16, Math.round(20 * scale));
  const accessibilityLabels: Partial<Record<KeypadKey, string>> = {
    clear: strings.keypad.clear,
    add: strings.keypad.add,
    subtract: strings.keypad.subtract,
    multiply: strings.keypad.multiply,
    divide: strings.keypad.divide,
    equals: strings.keypad.equals,
    del: strings.keypad.delete,
  };

  const fills: Record<KeyRole, { rest: string; pressed: string; ink: string }> = {
    digit: { rest: colors.card2, pressed: colors.card3, ink: colors.ink },
    op: {
      rest: tint(colors.positive, mode === 'dark' ? 0.22 : 0.12),
      pressed: tint(colors.positive, mode === 'dark' ? 0.32 : 0.2),
      ink: colors.positive,
    },
    equals: { rest: colors.positive, pressed: colors.brandSecondary, ink: colors.onPositive },
    edit: { rest: colors.card3, pressed: colors.hair, ink: colors.muted },
  };

  const renderKey = (key: KeypadKey, width: `${number}%`, height: number) => {
    const fill = fills[roleOf(key)];
    return (
      <PressScale
        key={key}
        scale="control"
        onPress={() => {
          keypadTap();
          onKey(key);
        }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabels[key] ?? key}
        style={({ pressed }) => [
          styles.key,
          { width, height, backgroundColor: pressed ? fill.pressed : fill.rest },
        ]}
      >
        {key === 'del' ? (
          <Feather name="delete" size={iconSize} color={fill.ink} />
        ) : (
          <Txt variant="summaryNet" style={{ fontSize: digitSize, color: fill.ink }}>
            {DISPLAY[key] ?? key}
          </Txt>
        )}
      </PressScale>
    );
  };

  return (
    <View testID="keypad" style={{ rowGap }}>
      <View style={styles.row}>{TOP.map((key) => renderKey(key, `${KEY_W}%`, keyHeight))}</View>
      <View style={styles.row}>
        <View style={[styles.block, { width: `${BLOCK_W}%`, rowGap }]}>
          {DIGITS.map((key) =>
            renderKey(key, key === '0' ? IN_BLOCK_WIDE : IN_BLOCK_KEY, keyHeight),
          )}
        </View>
        <View style={{ width: `${KEY_W}%`, rowGap }}>
          {OPS.map((key) =>
            renderKey(key, '100%', key === 'equals' ? keyHeight * 2 + rowGap : keyHeight),
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  block: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  key: {
    borderRadius: metrics.keypadKeyRadius,
    alignItems: 'center',
    justifyContent: 'center',
    // width/height are supplied per-render (see MIN_KEY_HEIGHT and the grid note).
  },
});
