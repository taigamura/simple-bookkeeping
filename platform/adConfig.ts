/**
 * Ads + "Remove ads" configuration (ADR-0009). The ONE place ad ids live in JS;
 * the AdMob *app* id also lives in app.json's `react-native-google-mobile-ads`
 * plugin entry (it is baked into Info.plist at prebuild, so JS can't set it).
 *
 * Release builds request Suito's real banner unit. __DEV__ builds (simulator,
 * dev client) always request Google's TEST unit, so development never
 * requests or taps a live ad (invalid-traffic risk for the AdMob account).
 */
import { Platform } from 'react-native';

/** Suito's AdMob app id (iOS). Mirrors app.json → plugins → iosAppId. */
export const ADMOB_IOS_APP_ID = 'ca-app-pub-6862698457969651~6208124505';
/** Google's test banner unit: every __DEV__ build. */
export const BANNER_UNIT_ID_TEST = 'ca-app-pub-3940256099942544/2934735716';

/** Suito's real banner unit per platform (release builds). */
const REAL_BANNER_UNIT_ID: Partial<Record<typeof Platform.OS, string>> = {
  ios: 'ca-app-pub-6862698457969651/6918570940',
};

/** The unit the banner requests: test in dev, real in release. */
export function bannerUnitId(): string {
  if (__DEV__) return BANNER_UNIT_ID_TEST;
  return REAL_BANNER_UNIT_ID[Platform.OS] || BANNER_UNIT_ID_TEST;
}

/** Non-personalized ads only: no ATT prompt, no IDFA (ADR-0009). */
export const AD_REQUEST_OPTIONS = { requestNonPersonalizedAdsOnly: true } as const;

/** Standard 320×50 banner. The slot is this tall on every platform. */
export const BANNER_HEIGHT = 50;
export const BANNER_WIDTH = 320;

/**
 * Quiet launch: the banner (and the SDK init) waits this long after the app is
 * idle with no sheet open, so first launch's switch sheet comes up clean and
 * cold starts don't flash an ad over the launch logo.
 */
export const AD_START_DELAY_MS = 1500;

/** Non-consumable in App Store Connect (¥300, Family Sharing on). */
export const REMOVE_ADS_SKU = 'com.taigamura.kaji.removeads';
