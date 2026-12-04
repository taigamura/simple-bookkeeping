/**
 * RecapReceipt — the shareable monthly receipt (R-C, Motion Lab pick R-C).
 *
 * A 9:16 frame in the brand's deep blue holding a strip of receipt paper with
 * zig-zag torn edges top and bottom: `SUITO · MONTHLY RECEIPT`, the month,
 * dotted-leader category lines (`FOOD ........ 38%`), a perforation, the days
 * logged and the month's vibe, then `THANK YOU · SUITO` over an App Store QR.
 * All mono (JetBrains Mono, already loaded app-wide). Colours are fixed paper
 * tones rather than theme tokens — see `RECEIPT_COLORS`.
 *
 * Drawn on a 270-unit grid and scaled by `width`, so the same component is the
 * sheet preview and, rendered offscreen at 1080 px / pixel ratio, the native
 * export source for Skia's `makeImageFromView`.
 *
 * Motion (ADR-0003 restraint): one entrance only. Parts fade up on a 90 ms
 * stagger and the category lines build in one after another, like a receipt
 * printing. Nothing loops; reduced motion, or `animate={false}` (the export
 * copy), renders the end state.
 */
import React, { forwardRef } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { strings } from '../i18n';
import { ReduceMotion, durations, mono, useMotion } from '../theme';
import type { QrMatrix } from './qrCode';
import { RECEIPT, RECEIPT_COLORS as C, type ReceiptLine, type ReceiptModel } from './recapModel';

/** Stagger between receipt parts (Motion Lab R-C). */
export const RECAP_PART_STAGGER = 90;
/** Stagger between category lines as they "print". */
const ROW_STAGGER = 50;

export interface RecapReceiptProps {
  model: ReceiptModel;
  /** Rendered width in points; height is always width × 16/9. */
  width?: number;
  /** Play the entrance. Off for the offscreen export copy. */
  animate?: boolean;
  testID?: string;
}

export const RecapReceipt = forwardRef<View, RecapReceiptProps>(function RecapReceipt(
  { model, width = RECEIPT.width, animate = true, testID = 'recap-receipt' },
  ref,
) {
  const { enabled } = useMotion();
  const play = animate && enabled;
  const u = width / RECEIPT.width;
  const height = (width * 16) / 9;

  const up = (delay: number) =>
    play
      ? FadeInDown.delay(delay).duration(durations.base).reduceMotion(ReduceMotion.Never)
      : undefined;
  const fade = (delay: number) =>
    play ? FadeIn.delay(delay).duration(durations.base).reduceMotion(ReduceMotion.Never) : undefined;

  const t = textStyles(u);
  const rowsEnd = RECAP_PART_STAGGER + (model.lines.length + (model.total ? 1 : 0)) * ROW_STAGGER;
  const statsAt = rowsEnd + RECAP_PART_STAGGER;
  const footerAt = statsAt + RECAP_PART_STAGGER;

  return (
    <View
      ref={ref}
      collapsable={false}
      testID={testID}
      accessible
      accessibilityLabel={strings.recap.receiptA11y(model.title)}
      style={{
        width,
        height,
        backgroundColor: C.frame,
        paddingHorizontal: RECEIPT.padX * u,
        paddingVertical: RECEIPT.padY * u,
      }}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: C.paper,
          overflow: 'hidden',
          paddingHorizontal: RECEIPT.innerX * u,
          paddingTop: RECEIPT.innerTop * u,
          paddingBottom: RECEIPT.innerBottom * u,
        }}
      >
        <Teeth u={u} paperWidth={width - 2 * RECEIPT.padX * u} edge="top" />
        <Teeth u={u} paperWidth={width - 2 * RECEIPT.padX * u} edge="bottom" />

        <Animated.View entering={up(0)} style={styles.center}>
          <Text style={t.header}>{model.header}</Text>
          <Text style={t.title} numberOfLines={1}>
            {model.title}
          </Text>
          <Text style={t.serial}>{model.serial}</Text>
        </Animated.View>

        <Perforation u={u} />

        {model.empty !== null && (
          <Animated.View entering={fade(RECAP_PART_STAGGER)}>
            <Text style={[t.row, styles.centerText, { color: C.muted }]}>{model.empty}</Text>
          </Animated.View>
        )}
        {model.lines.map((line, i) => (
          <Animated.View key={`${line.label}-${i}`} entering={fade(RECAP_PART_STAGGER + i * ROW_STAGGER)}>
            <Row line={line} u={u} />
          </Animated.View>
        ))}
        {model.total && (
          <Animated.View
            entering={fade(RECAP_PART_STAGGER + model.lines.length * ROW_STAGGER)}
            style={{ marginTop: 3 * u, borderTopWidth: Math.max(1, 0.75 * u), borderColor: C.perforation }}
          >
            <Row line={model.total} u={u} strong />
          </Animated.View>
        )}

        <Perforation u={u} />

        <Animated.View entering={up(statsAt)}>
          {model.stats.map((line) => (
            <Row key={line.label} line={line} u={u} strong />
          ))}
        </Animated.View>

        <View style={styles.flex} />
        <Perforation u={u} />

        <Animated.View entering={up(footerAt)} testID="recap-footer" style={styles.footer}>
          <Qr matrix={model.qr} size={RECEIPT.qr * u} />
          <View style={{ flex: 1, marginLeft: 12 * u, gap: 3 * u }}>
            <Text style={t.thanks}>{model.thanks}</Text>
            <Text style={t.scan}>{model.scan}</Text>
            <Text style={t.scan}>apps.apple.com</Text>
          </View>
        </Animated.View>
      </View>
    </View>
  );
});

function Row({ line, u, strong = false }: { line: ReceiptLine; u: number; strong?: boolean }) {
  const t = textStyles(u);
  const color = line.muted ? C.muted : C.ink;
  return (
    <View style={[styles.row, { height: RECEIPT.rowHeight * u }]}>
      <Text style={[t.row, { color, maxWidth: '58%' }]} numberOfLines={1}>
        {line.label}
      </Text>
      {/* Leader dots: an over-long run clipped by its box. Not numberOfLines —
          react-native-web would end the run with an ellipsis glyph. */}
      <View style={[styles.flex, styles.leaderBox, { height: RECEIPT.rowHeight * u }]}>
        <Text style={[t.leader, { width: 700 * u, lineHeight: RECEIPT.rowHeight * u }]}>
          {' '}
          {'.'.repeat(100)}
        </Text>
      </View>
      {line.value !== '' && (
        <Text
          testID={line.percent ? 'recap-percent' : undefined}
          style={[t.row, { color, fontFamily: strong || !line.muted ? mono.bold : mono.medium }]}
        >
          {' '}
          {line.value}
        </Text>
      )}
      {line.amount !== undefined && (
        <Text style={[t.row, { color, width: 64 * u, textAlign: 'right' }]} numberOfLines={1}>
          {line.amount}
        </Text>
      )}
    </View>
  );
}

/** Dashed tear line between receipt sections. */
function Perforation({ u }: { u: number }) {
  return (
    <View style={[styles.perforation, { marginVertical: 10 * u }]}>
      {Array.from({ length: 26 }, (_, i) => (
        <View
          key={i}
          style={{ width: 4 * u, height: Math.max(1, 1 * u), backgroundColor: C.perforation }}
        />
      ))}
    </View>
  );
}

/**
 * The torn edge: a row of frame-coloured diamonds centred on the paper's edge.
 * The paper clips them, so each shows as a triangular notch.
 */
function Teeth({ u, paperWidth, edge }: { u: number; paperWidth: number; edge: 'top' | 'bottom' }) {
  const pitch = RECEIPT.tooth * u;
  const side = pitch / Math.SQRT2;
  const count = Math.ceil(paperWidth / pitch) + 1;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: i * pitch - side / 2,
            [edge]: -side / 2,
            width: side,
            height: side,
            backgroundColor: C.frame,
            transform: [{ rotate: '45deg' }],
          }}
        />
      ))}
    </>
  );
}

/** QR modules, merged into horizontal runs to keep the view count low. */
function Qr({ matrix, size }: { matrix: QrMatrix; size: number }) {
  const quiet = 2;
  const n = matrix.length + quiet * 2;
  const cell = size / n;
  const runs: { x: number; y: number; len: number }[] = [];
  matrix.forEach((row, y) => {
    let start = -1;
    row.forEach((dark, x) => {
      if (dark && start < 0) start = x;
      if ((!dark || x === row.length - 1) && start >= 0) {
        const end = dark ? x + 1 : x;
        runs.push({ x: start, y, len: end - start });
        start = -1;
      }
    });
  });
  return (
    <View
      testID="recap-qr"
      accessibilityLabel="App Store QR code"
      style={{ width: size, height: size, backgroundColor: '#FFFFFF' }}
    >
      {runs.map((r, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: (r.x + quiet) * cell,
            top: (r.y + quiet) * cell,
            width: r.len * cell + 0.25,
            height: cell + 0.25,
            backgroundColor: C.ink,
          }}
        />
      ))}
    </View>
  );
}

function textStyles(u: number): Record<string, TextStyle> {
  return {
    header: {
      fontFamily: mono.semibold,
      fontSize: 7.5 * u,
      letterSpacing: 1.3 * u,
      color: C.accent,
    },
    title: {
      fontFamily: mono.bold,
      fontSize: 19 * u,
      letterSpacing: -0.4 * u,
      color: C.ink,
      marginTop: 6 * u,
    },
    serial: {
      fontFamily: mono.regular,
      fontSize: 7.5 * u,
      letterSpacing: 0.8 * u,
      color: C.muted,
      marginTop: 3 * u,
    },
    row: {
      fontFamily: mono.medium,
      fontSize: 10 * u,
      color: C.ink,
    },
    leader: {
      fontFamily: mono.regular,
      fontSize: 10 * u,
      color: C.perforation,
      overflow: 'hidden',
    },
    thanks: {
      fontFamily: mono.bold,
      fontSize: 8.5 * u,
      letterSpacing: 1 * u,
      color: C.ink,
    },
    scan: {
      fontFamily: mono.regular,
      fontSize: 7 * u,
      letterSpacing: 0.6 * u,
      color: C.muted,
    },
  };
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { alignItems: 'center' },
  centerText: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  leaderBox: { overflow: 'hidden', justifyContent: 'center' },
  perforation: { flexDirection: 'row', justifyContent: 'space-between' },
  footer: { flexDirection: 'row', alignItems: 'center' },
});
