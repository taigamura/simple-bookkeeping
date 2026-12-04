# ADR-0009 — Banner ads + a one-time "Remove ads"

- **Status:** accepted (2026-12-04), ships in 1.2.0; native placement awaits
  on-device verification
- **Ported from:** Kanpai (`src/ads/*`, `src/iap/*`), same library majors
  (`react-native-google-mobile-ads` 16, `react-native-iap` 16)

## Context

Suito is free with no revenue. The owner wants a non-intrusive ad and a cheap
way to turn it off, without making first launch or the sheets worse.

## Decision

- **One fixed banner above the tab bar, on both tabs.** Standard 320×50,
  centred, docked once in Root (`bannerDock`, outside the tab layers so it
  doesn't ride the tab swap).
  - iOS: above the system `UITabBar` and its bottom-accessory orb strip. The
    bar height comes from `useBottomTabBarHeight` inside the native scenes
    (`NativeTabHost` `onBarHeight`); the strip adds
    `NATIVE_ACCESSORY_CLEARANCE` (56, still an estimate).
  - Web/Android: above the custom bar's orb card, or the bar itself.
  - Tab bodies reserve the band (50 + 8pt gap, on top of an 8pt gap below)
    from launch so arming the ad doesn't shove content; a no-fill collapses it
    for the session.
  - Never over a sheet: the dock is `display: none` while any sheet is open
    (kept mounted so the ad isn't re-requested per sheet).
- **Quiet first launch.** Nothing loads, SDK init included, until the app has
  been idle `AD_START_DELAY_MS` (1.5 s) with no sheet up, so the switch sheet
  and launch logo come up clean.
- **Non-personalized only.** `requestNonPersonalizedAdsOnly: true`; no App
  Tracking Transparency prompt, no `expo-tracking-transparency`, no IDFA.
  SKAdNetwork: Google's own id (`cstr6suwn9.skadnetwork`) via the plugin.
  (Kanpai ships none; add Google's third-party buyer list if fill is poor.)
- **Real ids in release, test unit in dev.** Suito's AdMob app id
  (`ca-app-pub-6862698457969651~6208124505`, app.json plugin) and banner unit
  (`…/6918570940`) live in one module, `platform/adConfig.ts`. `__DEV__`
  builds always request Google's test banner unit
  (`ca-app-pub-3940256099942544/2934735716`), so dev and the simulator never
  request live ads.
- **app-ads.txt** is live at `taigamura.github.io/app-ads.txt`; AdMob verifies
  it via the App Store marketing URL
  (`https://taigamura.github.io/simple-bookkeeping/`).
- **"Remove ads" = non-consumable `com.taigamura.kaji.removeads`** (¥300,
  Family Sharing). Settings' first section: "Remove ads" with StoreKit's
  localized price, and "Restore purchases". Owning it hides the banner at
  once; `adsRemoved` persists in the state blob (additive, default false, a
  bad value degrades to false).
  - Launch re-validation reads current entitlements (no `AppStore.sync`, so
    it never prompts) and only *upgrades*: a missing entitlement on launch
    (offline, signed out) never turns ads back on for someone who paid.
    Restore (`restorePurchases` = sync, may prompt) is the explicit path.
  - Backups neither grant nor revoke it: restore keeps the device's value.
- **Web** renders a same-size placeholder and buys through a localStorage fake
  App Store (`platform/iap.web.ts`), which `e2e/ads.spec.ts` drives.

## Consequences

- App Privacy in App Store Connect must declare ads data (AdMob collects
  device/usage data even for NPA) before 1.2.0 ships, and the ASC marketing
  URL must point at the app-ads.txt host so AdMob can verify.
- The e2e suite's default storage owns Remove ads (`e2e/seed.ts`) so older
  specs keep their geometry; only `ads.spec.ts` shows the banner.
- Device-only: the real banner fill, its position against the iOS 26 bar and
  accessory (incl. the minimized/inline bar), the StoreKit sheet, Ask to Buy,
  Family Sharing.
