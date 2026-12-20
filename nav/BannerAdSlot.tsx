/**
 * The AdMob banner itself (ADR-0009), ported from Kanpai's `BannerAdSlot`.
 * Root owns placement (`bannerDock` in Root.tsx: one dock at the top of both tabs,
 * under the safe area, hidden under sheets); this only fills the 320×50 box.
 *
 * - Non-personalized only (`AD_REQUEST_OPTIONS`): no ATT prompt, no IDFA.
 * - No native module (Jest, Expo Go, stale dev client) → nothing renders.
 * - No fill / error → `onFailed`: Root covers the band with Suito's own
 *   HouseAd and remounts this slot on a backoff to retry (2026-12-19; it used
 *   to collapse the band for the session). A fill → `onLoaded`.
 *
 * Web renders a same-size placeholder instead (BannerAdSlot.web.tsx).
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { strings } from '../i18n';
import { AD_REQUEST_OPTIONS, BANNER_HEIGHT, BANNER_WIDTH, bannerUnitId } from '../platform/adConfig';
import { adsModule } from '../platform/ads';

export function BannerAdSlot({ onFailed, onLoaded }: { onFailed: () => void; onLoaded?: () => void }) {
  const Ads = adsModule();
  if (!Ads) return null;
  return (
    <View testID="ad-banner" accessibilityLabel={strings.ads.bannerLabel} style={styles.box}>
      <Ads.BannerAd
        unitId={bannerUnitId()}
        size={Ads.BannerAdSize.BANNER}
        requestOptions={AD_REQUEST_OPTIONS}
        onAdLoaded={() => onLoaded?.()}
        onAdFailedToLoad={(e: unknown) => {
          if (__DEV__) console.log('[suito/ads] banner failed:', e);
          onFailed();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: BANNER_WIDTH, height: BANNER_HEIGHT, overflow: 'hidden' },
});
