/**
 * Web stand-in for the AdMob banner (ADR-0009). AdMob is native-only; this is
 * a same-size (320×50) placeholder in the same dock, so the e2e suite can pin
 * the banner's geometry (above the bar, clear of content, gone under sheets
 * and after Remove ads) on the exported web build.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { strings } from '../i18n';
import { BANNER_HEIGHT, BANNER_WIDTH } from '../platform/adConfig';
import { Txt, useTheme } from '../theme';

export function BannerAdSlot(_props: { onFailed: () => void }) {
  const { colors } = useTheme();
  return (
    <View
      testID="ad-banner"
      accessibilityLabel={strings.ads.bannerLabel}
      style={[styles.box, { backgroundColor: colors.card2, borderColor: colors.border }]}
    >
      <Txt variant="microLabel" tone="dim">
        {strings.ads.bannerLabel}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: BANNER_WIDTH,
    height: BANNER_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
