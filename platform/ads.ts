/**
 * AdMob SDK bootstrap (ADR-0009), ported from Kanpai's `src/ads/ads.ts`.
 *
 * Guarded require: Jest and any build without the native module (Expo Go,
 * a stale dev client) get `null` and the app runs ad-free instead of crashing
 * on `TurboModuleRegistry.getEnforcing`. Web uses `ads.web.ts`.
 *
 * Init is deferred: Root calls `initAds()` only once the quiet-launch gate
 * opens (no first-launch sheet up, `AD_START_DELAY_MS` idle), so the SDK's
 * own start-up work never lands on a cold launch.
 */
let Ads: any = null;
try {
  Ads = require('react-native-google-mobile-ads');
} catch {
  Ads = null;
}

/** The native ads module, or null when this build can't show ads. */
export function adsModule(): any {
  return Ads;
}

export function adsAvailable(): boolean {
  return !!Ads;
}

let init: Promise<void> | null = null;

/** Initialize the Mobile Ads SDK once. Safe to call repeatedly. */
export function initAds(): Promise<void> {
  if (!Ads) return Promise.resolve();
  if (!init) {
    init = (async () => {
      try {
        await Ads.default().initialize();
      } catch (e) {
        if (__DEV__) console.log('[suito/ads] SDK init failed:', e);
        init = null; // retry on the next arm
      }
    })();
  }
  return init;
}
