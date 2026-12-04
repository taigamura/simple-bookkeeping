/**
 * Web build: no AdMob. `adsAvailable()` is true so the web placeholder banner
 * (nav/BannerAdSlot.web.tsx) renders in the slot and e2e can pin its geometry.
 */
export function adsModule(): null {
  return null;
}

export function adsAvailable(): boolean {
  return true;
}

export function initAds(): Promise<void> {
  return Promise.resolve();
}
