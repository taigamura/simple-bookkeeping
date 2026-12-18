/**
 * Suito's own card in the banner band (2026-12-19, owner: "always show ads").
 * When AdMob has no fill, the band used to collapse for the session, so the
 * ad simply vanished. Now this quiet card holds the banner's exact 320×50 box
 * and offers the one-time Remove ads, while Root retries the real banner
 * behind it. No tracking, no network: it's a button to Suito's own IAP.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { strings } from '../i18n';
import { BANNER_HEIGHT, BANNER_WIDTH } from '../platform/adConfig';
import { Txt, metrics, useTheme } from '../theme';
import { PressScale } from '../ui';

export function HouseAd({ price, busy, onBuy }: { price: string | null; busy: boolean; onBuy: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale
      testID="ad-house"
      scale="surface"
      onPress={busy ? undefined : onBuy}
      accessibilityRole="button"
      accessibilityLabel={`${strings.ads.houseA11y}${price ? `, ${price}` : ''}`}
      style={[styles.box, { backgroundColor: colors.card, borderColor: colors.line }]}
    >
      <Txt variant="secondary" tone="muted" numberOfLines={1} style={styles.title}>
        {strings.ads.houseTitle}
      </Txt>
      <View style={[styles.pill, { backgroundColor: colors.positive }]}>
        <Txt variant="secondary" tone="onPositive" numberOfLines={1} style={styles.pillText}>
          {price ? `${strings.ads.removeAds} · ${price}` : strings.ads.removeAds}
        </Txt>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  box: {
    width: BANNER_WIDTH,
    height: BANNER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  title: { flex: 1 },
  pill: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: metrics.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: { fontWeight: '600' },
});
