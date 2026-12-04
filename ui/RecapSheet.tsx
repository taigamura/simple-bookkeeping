/**
 * RecapSheet — preview, privacy toggle and Share for the monthly receipt
 * (R-C). Opened from the Summary month header and from the monthly letter.
 *
 * Hosted in its own transparent `Modal` rather than Root's single gorhom sheet
 * host, so Summary can open it without threading a new sheet kind through
 * `nav/Root.tsx`; a second gorhom modal would also fight Root's for the
 * web-only inert-sheet class on <html> (see `nav/BottomSheet.tsx`).
 *
 * Private by default: the receipt shows percentages only until "Show amounts"
 * is switched on, and the toggle resets every open.
 *
 * Export: native mounts a full-resolution copy of the receipt offscreen
 * (1080 px / pixel ratio wide, no entrance) only while exporting, and
 * `shareImage` snapshots that with Skia. Web re-draws the same model onto a
 * canvas and downloads the PNG.
 */
import { Feather } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MonthlyRecap } from '../domain/recap';
import { strings } from '../i18n';
import { shareImage } from '../platform/shareImage';
import { glowFor, metrics, useTheme, Txt } from '../theme';
import { PressScale } from './PressScale';
import { RecapReceipt } from './RecapReceipt';
import { drawReceipt } from './recapCanvas';
import {
  EXPORT_HEIGHT,
  EXPORT_WIDTH,
  RECEIPT,
  receiptFilename,
  receiptModel,
} from './recapModel';

export interface RecapSheetProps {
  /** The month to print; null = closed. */
  recap: MonthlyRecap | null;
  symbol: string;
  onClose: () => void;
}

/** Everything in the panel that isn't the receipt (header, toggle, hint, CTA, gaps). */
const PANEL_CHROME = 268;
/** Dimmed strip kept above the panel so the backdrop can always be tapped. */
const TOP_STRIP = 44;

export function RecapSheet({ recap, symbol, onClose }: RecapSheetProps) {
  return (
    <Modal visible={recap !== null} transparent animationType="fade" onRequestClose={onClose}>
      {recap && <RecapPanel recap={recap} symbol={symbol} onClose={onClose} />}
    </Modal>
  );
}

function RecapPanel({ recap, symbol, onClose }: { recap: MonthlyRecap; symbol: string; onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [showAmounts, setShowAmounts] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportRef = useRef<View>(null);
  const model = useMemo(() => receiptModel(recap, showAmounts, symbol), [recap, showAmounts, symbol]);

  // Fit the 9:16 receipt into what's left of the screen, never wider than its grid.
  const room = windowHeight - insets.top - insets.bottom - TOP_STRIP - PANEL_CHROME;
  const width = Math.floor(Math.min(RECEIPT.width, (room * 9) / 16));

  // Native: wait one frame for the offscreen copy to lay out, then snapshot it.
  useEffect(() => {
    if (!exporting) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void shareImage({
        filename: receiptFilename(recap),
        width: EXPORT_WIDTH,
        height: EXPORT_HEIGHT,
        view: exportRef,
        drawWeb: (ctx, w, h) => drawReceipt(ctx, model, w, h),
      })
        .catch(() => false)
        .finally(() => {
          if (!cancelled) setExporting(false);
        });
    }, 60);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [exporting, model, recap]);

  const web = Platform.OS === 'web';
  const cta = web ? strings.recap.saveImage : strings.recap.shareImage;

  return (
    <View style={styles.root}>
      <Pressable
        style={[StyleSheet.absoluteFill, styles.backdrop]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={strings.nav.close}
      />
      <View
        testID="recap-sheet"
        style={[
          styles.panel,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            paddingBottom: insets.bottom + 16,
          },
        ]}
      >
        <View style={styles.header}>
          <Txt variant="microLabel" tone="dim" style={styles.flex}>
            {strings.recap.sheetTitle}
          </Txt>
          <PressScale
            scale="control"
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={strings.nav.close}
            hitSlop={8}
            style={({ pressed }) => [
              styles.close,
              { backgroundColor: colors.card2, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Feather name="x" size={15} color={colors.muted} />
          </PressScale>
        </View>

        <View style={styles.preview}>
          <RecapReceipt model={model} width={width} />
        </View>

        <View style={[styles.toggleRow, { backgroundColor: colors.card2 }]}>
          <View style={styles.flex}>
            <Txt variant="optionLabel" tone="ink">
              {strings.recap.showAmounts}
            </Txt>
            <Txt variant="secondary" tone="dim" style={styles.hint}>
              {strings.recap.privateHint}
            </Txt>
          </View>
          <Switch
            value={showAmounts}
            onValueChange={setShowAmounts}
            accessibilityLabel={strings.recap.showAmounts}
            trackColor={{ false: colors.card3, true: colors.positive }}
            thumbColor={colors.onDeep}
            {...({ activeThumbColor: colors.onDeep } as object)}
            ios_backgroundColor={colors.card3}
          />
        </View>

        <PressScale
          scale="surface"
          onPress={() => setExporting(true)}
          disabled={exporting}
          accessibilityRole="button"
          accessibilityLabel={cta}
          style={({ pressed }) => [
            styles.cta,
            glowFor(colors.positive),
            { backgroundColor: colors.positive, opacity: pressed || exporting ? 0.8 : 1 },
          ]}
        >
          <Feather name={web ? 'download' : 'share'} size={17} color={colors.onPositive} />
          <Txt variant="listItem" tone="onPositive">
            {cta}
          </Txt>
        </PressScale>
      </View>

      {exporting && !web && (
        <View style={styles.offscreen} pointerEvents="none">
          <RecapReceipt
            ref={exportRef}
            model={model}
            width={EXPORT_WIDTH / PixelRatio.get()}
            animate={false}
            testID="recap-receipt-export"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(0,0,0,.5)' },
  flex: { flex: 1 },
  panel: {
    width: '100%',
    maxWidth: metrics.webMaxWidth,
    alignSelf: 'center',
    borderTopLeftRadius: metrics.sheetRadius,
    borderTopRightRadius: metrics.sheetRadius,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: metrics.screenPadX,
    paddingTop: 14,
    gap: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  close: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { alignItems: 'center' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: metrics.iconTileRadius + 5,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  hint: { marginTop: 2 },
  cta: {
    height: metrics.ctaHeight,
    borderRadius: metrics.ctaRadius,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  offscreen: { position: 'absolute', left: -10000, top: 0 },
});
