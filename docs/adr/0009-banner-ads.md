# ADR-0009 — Banner ads + a one-time "Remove ads"

- **Status:** accepted (2026-12-04), ships in 1.2.0; placement amended
  2026-12-04 (top, not bottom) after the build-78 device check
- **Ported from:** Kanpai (`src/ads/*`, `src/iap/*`), same library majors
  (`react-native-google-mobile-ads` 16, `react-native-iap` 16)

## Context

Suito is free with no revenue. The owner wants a non-intrusive ad and a cheap
way to turn it off, without making first launch or the sheets worse.

## Decision

- **One fixed banner at the top, on both tabs** (amended 2026-12-04, see
  below). Standard 320×50, centred, docked once in Root (`bannerDock`,
  outside the tab layers so it doesn't ride the tab swap), 4pt under the
  safe-area top (native: the `SafeAreaView` edge; web: the phone frame top),
  above each screen's header.
  - Tab bodies reserve the band (4 + 50) from launch as top padding so arming
    the ad doesn't shove content; the screens' own 12pt top padding is the gap
    under it. A no-fill collapses it for the session.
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
- Device-only: the real banner fill, its position under the status bar /
  Dynamic Island, the StoreKit sheet, Ask to Buy, Family Sharing.

## Amendment (2026-12-04): banner at the top, after a device check

Build 78 on an iPhone: the banner docked above the system tab bar and the
orb accessory strip felt intrusive, stacked right where the thumb works. It
moved to the top of both tabs, under the safe area and above the screen
header. The bottom clearance added for it is gone (the iOS scenes pad only
the bar and the orb strip again, so `NativeTabHost`'s `onBarHeight` and the
`NATIVE_ACCESSORY_CLEARANCE`-based banner offset were removed); the bodies pad
the top band instead. Same hide rules and still exactly one banner. Pinned by
`e2e/ads.spec.ts` (banner under the frame top, above the header, nothing
overlapping it, scrolled or not, far from the bar).

## Amendment (2026-12-19): no-fill keeps the band (owner: "always show ads")

On device the banner vanished for whole sessions: one no-fill collapsed the
band until relaunch. Now:

- **The band is never collapsed by a no-fill.** `HouseAd` (Suito's own quiet
  card, same 320×50 box) covers it and offers the one-time Remove ads (price
  fetched once it shows). No tracking, no network of its own.
- **The real banner is retried** by remounting the slot on a backoff (30 s,
  60 s, 2 min, 4 min, then every 5 min); a fill (`onAdLoaded`) clears the house
  card.
- **Fill:** `skAdNetworkItems` now carries Google's full third-party buyer
  list (50 ids from developers.google.com/admob/ios/3p-skadnetworks, fetched
  2026-12-19), as this ADR said to do if fill was poor.
- Web: `?adfill=none` simulates a no-fill; pinned by `e2e/ads.spec.ts`
  ("no fill: a house card…") and `nav/Root.ads.test.tsx`.
- Considered and not done: interstitial / app-open (intrusive), rewarded (no
  reward to give), native ads in the day list (reads as an entry).
  Anchored adaptive banners could raise eCPM but change the band height per
  device; revisit with real fill data.
