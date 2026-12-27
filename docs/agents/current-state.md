# Current state (injected at session start)

Short, living summary of where the project is. It's injected into every new
Claude session by `.claude/hooks/session-context.sh`. **Update it in the same
change whenever a release ships, a decision lands, or an open item closes.**
Keep it under ~60 lines; durable reasoning belongs in `docs/adr/`.

_Last updated: 2026-12-27 (1.2.3 prepared, 1.2.2 live)_

## Release

- **2026-12-27: 1.2.3 = search listing release (pm suito-1227-1), internal TestFlight only.**
  App code identical to build 84 (only the version changed). `store.config.json`: JA subtitle
  登録不要 → 固定費管理, keyword 固定費 → 登録不要, whatsNew = maintenance update. Not on the App Store:
  no ASC version, listing not pushed, not submitted (waits for the owner's go).
  **1.2.3 (85) uploaded to TestFlight 2026-12-27** (main `0301a47`, `build-1798337791453.ipa`,
  EAS submission `aa855224`).

- **2026-12-21 (app-trends): 1.2.2 READY_FOR_SALE (LIVE).**
- **2026-12-21: 1.2.2 SUBMITTED (owner go), WAITING_FOR_REVIEW.** PR #159 merged
  (merge commit `018d4ed`, per-change commits kept for revert; pre-change tag
  `revert/pre-ledger-calc`). Version `963a6af2` (AFTER_APPROVAL, build 84 =
  `853f7c4` code), review submission `3bd6bdd1`. whatsNew = simpler day list +
  folding calendar + familiar keypad (store.config.json). Fixed the ai.spec Summary
  nudge baseline (68befbb had captured stale June category rows; CI renders "No spending").

- **2026-12-18: 1.2.1 = crash fix (pm suito-1217-1), internal TestFlight only.** 1.2.0 (79)
  aborted on device (SIGABRT, worklets AnimationFrameBatchinator) when T-C return-to-today
  glided the ring: its fade callback lacked `'worklet'` (callbacks passed to `withApp*`
  wrappers aren't auto-workletized). Rule + guard test: theme/motion.ts,
  theme/workletCallbacks.test.ts. **Build 80 uploaded 2026-12-18** (main `f46a022`,
  `build-1797521572404.ipa`, eas submit OK). **SUBMITTED 2026-12-18 18:48 JST (owner go):**
  version `9da59b85` (AFTER_APPROVAL, build 80), review submission `4f5b675f`,
  WAITING_FOR_REVIEW. Listing pushed with it: JA subtitle 登録不要・シンプル + keywords
  ウィジェット (suito-1212-4), whatsNew "Bug fixes." / 「不具合を修正しました。」. Age rating
  Advertising = yes (checked). Measure suito-1212-4: JA Search imp/day 7d before vs after live.

- App: **Suito** (bundle `com.taigamura.kaji`; ASC listing name is "Suito",
  verified via API 2026-10-03). Version **1.0 is live** on the App Store.
- **1.0.1 (build 69, native tab bar + new search-focused listing) is live**
  (READY_FOR_SALE, checked 2026-10-07). ~40 downloads total (owner-reported
  2026-11-06). Next change = new version.
- **1.1.0 (Suito AI) RELEASED 2026-11-13 (build 75, READY_FOR_SALE).** Future
  versions use releaseType AFTER_APPROVAL (auto-release; owner decision
  2026-11-13). History: 1.1.0 was in review with build 75 (resubmitted 2026-11-06,
  `build-1793958007761.ipa`, main `8f09587`, review submission `423d681e`,
  WAITING_FOR_REVIEW). Build 74 was pulled from review and replaced so the
  first AI release has hold-to-talk auto-save (PR #148). It was MANUAL
  and released by API on 2026-11-13 without the TestFlight device check. ASC version id `3b67fd96-e0f2-4572-9b70-3f9517236199`.
- **2026-11-09 rejection (Guideline 5, China):** ChatGPT mentions aren't
  allowed on the China storefront. Fix: China mainland removed from
  Availability (no Chinese localization; ~0 downloads there), review notes
  say so, build 75 resubmitted as-is (submission `3d58479f`). Re-adding China
  would need ChatGPT stripped from descriptions + the 「ChatGPTで聞く」 button.
- Growth push (PR #146): AI-first listing pushed to 1.1.0 (EN "Suito: AI
  Expense Tracker", JA "Suito - AI家計簿・簡単カレンダー"); new 6.9" screenshots
  (web-captured, custom tab bar) replaced the 6.5" V1 set; In-App Events
  "Meet Suito AI" (6831505029, 11/14–12/14) and New Year (6831506644,
  1/1–1/31/2027) in review (submission `2887d3aa`); featuring nomination
  `bb21c669` SUBMITTED, linked to "Meet Suito AI" 2026-11-18 (PATCH needs
  `attributes.submitted: true` with the relationship; it returned 500 but the
  link stuck, so verify with GET). Event PUBLISHED; rating prompt (expo-store-review) in build 74.
  Launch post drafts in `docs/marketing/launch-1.1/` (not posted).
- **2026-12-19: 1.2.1 LIVE** (build 80 crash fix, READY_FOR_SALE; first seen by app-trends status check 2026-12-18 22:42 UTC).
- **2026-12-10: 1.2.0 LIVE** (READY_FOR_SALE, released 2026-12-09 09:52 UTC; app-trends status check). AdMob app readiness Requires review → **Ready** (ad serving enabled).
- **2026-12-09: 1.2.0 REJECTED** by App Review (app-trends status check; 1.1.0 still live). Reason not fetched: read ASC Resolution Center, fix, resubmit.
- **1.2.0 REJECTED 2026-12-09 (2.3.6 Accurate Metadata, automated): app shows ads
  but the Age Rating "Advertising" descriptor was No.** Fix: `advertising: true` via
  PATCH `/v1/ageRatingDeclarations/{appInfo e3c3ef5f}` (works via API), plus the
  web-UI age-rating wizard re-saved (new Shared Location question). Old submission
  canceled via API; RESUBMITTED with Remove ads in a new submission `ae011c06`
  (WAITING_FOR_REVIEW). Any future ad/IAP change: check the age rating too.
- **1.2.0 (build 79) SUBMITTED 2026-12-05, WAITING_FOR_REVIEW, releaseType
  AFTER_APPROVAL** (version `6755f70b`, review submission `c6e4c406`) together with
  the first IAP "Remove ads" `com.taigamura.kaji.removeads` (¥300). The first
  non-consumable can't be submitted via the API (FIRST_NON_CONSUMABLE_MUST_BE_
  SUBMITTED_ON_VERSION): it was added with the web UI's "Add for Review" on the IAP
  page, then the version added to the same draft. Listing pushed (PR #157): no
  more "no ads" claims, marketing URL set (AdMob app-ads.txt verification next).
- **1.2.0 build 79 uploaded to TestFlight 2026-12-05** (main `a6f6c99`, PR #156: smaller
  hero amount 54/48/38pt + full line box, banner moved to the top; EAS submission
  `0bb74ae9`, ASC state VALID). Next: owner device check, then create the 1.2.0
  version, push listing (marketing URL), attach build + Remove ads IAP, submit.
- **1.2.0 build 78 uploaded to TestFlight 2026-12-04** (main `cacdb41`: flat keypad,
  roomier amount stack PR #153, banner ads + Remove ads PR #154;
  `build-1796383004664.ipa`, EAS submission `53dcd87c`). Build 77 failed: parallel
  Kanpai build on the Mac broke React-Core-prebuilt [CP] Copy XCFrameworks; never
  build two apps at once. Build-78 device feedback fixed on
  `fix/1.2.0-hero-banner-top` (not yet merged/built): Entry hero −18%
  (54/48/38) with the font's full 1.32em line box (glyphs were clipped), and
  the banner moved to the top. Earlier: **1.2.0 build 76 uploaded to TestFlight 2026-12-04** (main `adc20ef` via PR #152,
  `build-1796373980192.ipa`, EAS submission `8ce59744`; both targets verified to
  carry `group.com.taigamura.kaji`). No ASC 1.2.0 version yet; not in review.
  PRD #151, `docs/prd/suito-1.2.md`.
  Owner picks from the Motion Lab (https://claude.ai/artifact/F9XUpQeFHJnbJEdnnXExNY):
  K-D keypad chain, T-C back to today after 5 min, C-C "+ New" + AI category
  suggestion, P-C sink press, S-C ticket-tear rows, V-C number-roll save
  (SaveWave removed), L-A logo draw-in, M-B milestone confetti, R-C receipt
  recap share, W-C/G-D widgets + ＋ Expense control, I-E switch sheet.
  ~113 downloads (owner, 2026-12-04). Widget signing DONE 2026-12-04 (API key only; extension
  reuses `com.taigamura.kaji.quick-entry`; `docs/agents/widgets-credentials.md`).
- Ship with `/ship-ios` (config: `.claude/ship.json`). Build and submit both
  need eas-cli >= 25 now (`npx -y eas-cli@25.3.0`); 21.8.0, still the Mac's
  global, fails with a bare "GraphQL request failed".

## Recent decisions

- **2026-12-18/19 (owner): branch `feat/ledger-calc`, 1.2.2 → TestFlight only (not merged,
  not submitted).** Flat Add expense CTA (no sink/glow; amends ADR-0007 P-C); web bar matches
  the iOS 26 native bar (owner screenshot canonical); Calculator A (classic grid, = two rows
  tall, tinted operators); Day list C2 (day = receipt of one-line rows + TOTAL; month folds to
  compact 30pt cells with totals beside it when the receipt wouldn't fit; pager sized to the
  cursor month, no blank 6th row). Web body now stops above the floating bar like native.
  Options canvas: https://claude.ai/artifact/8aXboTbAETGwzTYNPkLg5f. **Revert:** `main` is
  untouched (`f9f40fb`); tag `revert/pre-ledger-calc` = CTA + bar only; C2 and Calc A are
  separate commits on the branch. **1.2.2 (81) uploaded to TestFlight 2026-12-19** (branch
  `625cf0d`, `build-1797610308660.ipa`, EAS submission `e6e0931c`). Not submitted for review;
  1.2.1 (80) is still the one in App Review.
- **2026-12-19 overnight (owner: "simplify more", "always show ads", auto-go to TestFlight):**
  Day list simplified (rows = category · note · amount, no time; date + day total in the
  header; no rules/count/footer); folded month is full width with 32pt cells and the
  In/Out/Net strip slides away, cell height + strip morph over 320ms (reduced motion: cut).
  Ads: no-fill shows a HouseAd (Remove ads) and retries the banner; Google 3p SKAdNetwork
  list added (ADR-0009 amendment). AI: forecast line must state the month-end projection in
  "you" voice, else a fixed line (`forecastLine`); Swift prompt tightened. Owner may ask to
  revert: these are separate commits after `eee59b8` on `feat/ledger-calc`. **1.2.2 (83) uploaded to
  TestFlight 2026-12-19 03:5x JST** (`84709fd`, `build-1797622123611.ipa`, EAS submission
  `120cd9cf`); not submitted for review. Build 82 died at codesign (errSecInternalComponent)
  while another app's Unity build swapped the Mac's keychain list; rerun after it finished. Compact
  cells then got a smaller number (11pt) and dot stage (owner: "dates and dots a little
  crammed"), via `calendarDensity`. **1.2.2 (84) uploaded to TestFlight 2026-12-19 ~13:xx JST**
  (`853f7c4`, `build-1797653389035.ipa`, EAS submission `288c3867`); not submitted for review.

- **Banner ads + Remove ads (ADR-0009, 2026-12-04, for 1.2.0):** one 320×50
  banner at the TOP of both tabs (under the safe area, above the header;
  moved from above the tab bar after the build-78 device check), hidden under sheets and
  until first-launch moments are done; NPA only, no ATT; ¥300 non-consumable
  `com.taigamura.kaji.removeads` + Restore in Settings. Real AdMob
  ids in release (`platform/adConfig.ts`); Google's test banner unit in __DEV__.
- **Pop motion (ADR-0007, amends 0003, 2026-12-04):** sink press, tear-in,
  number roll, launch draw, milestone confetti; reduced motion still cuts.
- **Widgets via App Group (ADR-0008, amends 0006):** WidgetKit extension;
  JS writes `widget-snapshot.json`; Siri files moved to the group container
  with a Documents fallback. Scheme `suito://` added (`suito://new`).

- **Voice entries save without the Entry sheet (ADR-0006 amendment,
  2026-11-06, build 75):** strip shows "Added ¥850 · Food / Tap to edit" for
  5 s; tap = edit (undo path). No amount → prefilled sheet. Orb dots scale
  with orb size (`orbDot`/`orbPointCount` in `ui/AiOrb.tsx`).
- **Orb → tab-bar accessory (2026-11-06, in build 74+):**
  the orb left its floating Calendar band and now lives in UIKit's
  `tabViewBottomAccessory` (glass strip joined to the bar, Music mini-player
  slot) via `renderBottomAccessoryView`: sphere + "Suito AI" + hint, whole
  strip is the button, on both tabs (accessory belongs to the bar; toggling it
  per tab would rebuild the native TabView). Web/Android: same row as a card
  above the custom bar. `nav/CalendarOrb.tsx` → `nav/OrbAccessory.tsx`.
- **Entry sheet fit loop (ADR-0004 amendment, 2026-11-06):** window factor is
  now only the first guess; the body is measured against its scroll viewport
  and the factor steps down until it fits (min 0.5). Floors: keys 40pt, rows
  36pt; the Expense/Income caption hides below 0.8. Pinned by
  `e2e/entry-fit.spec.ts` (16 Pro / 16 / mini; mini + AI line still scrolls
  ~13pt at the floors).
- **Suito AI 1.1.0 (ADR-0006, PRD #143, branch `feat/suito-ai`):** on-device
  Foundation Models (plain-words entry, monthly letter, model-picked nudges,
  Ask sheet) + ChatGPT share hand-off + Siri App Intents + Spotlight (on by
  default). Swift reads a JS-written snapshot in the app's Documents dir (no
  App Group). Apple cloud model compiled out (privacy gate unverified). Min
  iOS 26; builds on the local Mac. Stamp-card twist dropped. `ja.lproj` now
  exists (Siri JA phrases), so UIKit system strings show in Japanese.

- **App Store listing lives in `store.config.json`** (EAS Metadata format);
  `npm run listing` diffs it against ASC, `-- --push` writes it. Search-focused
  rewrite (title/subtitle/keywords carry search terms) because downloads were
  near zero; ~40 by 2026-11-06. Name/subtitle/keywords/description only change on an editable
  version; promo text can change on the live one.

- **iOS tab bar = system `UITabBar`** (ADR-0005, PR #142). The ＋ is a
  separate glass circle. Web/Android keep the custom `TabBar`. Don't go back to
  faking Liquid Glass; if native doesn't satisfy, revert to the flat bar.
- **Browser + screenshot testing is mandatory** for every implementation
  (CLAUDE.md "Visual testing is mandatory"). Pattern: `e2e/tabbar.spec.ts`.
- Earlier ADRs: 0001 follow OS appearance, 0002 Kippu visual direction,
  0003 motion system, 0004 Entry sheet fits its screen.

## Open items

- **Measure the 2026-12-07 social post** (Suito Short JA+EN on X + Instagram, ~23:30 JST): compare ASC App Analytics 11/30-12/06 vs 12/07-12/13 (downloads, page views, web referrers x.com/instagram), JP vs other territories; API can't (Analytics 403, no Sales role). Steps + baseline: `docs/marketing/social-posts.md`.

- App Privacy published 2026-12-04 (ads data, not linked, no tracking; `docs/app-privacy.md`); privacy policy updated. AdMob app `~6208124505` added; verification waits for the 1.2.0 listing push (marketing URL).

- app-ads.txt: set ASC marketing URL to https://taigamura.github.io/simple-bookkeeping/
  so AdMob can verify; file already live at taigamura.github.io/app-ads.txt.
  orb strip and the Remove ads StoreKit flow (sandbox) on TestFlight.
- **1.2.0 device checklist (TestFlight):** sink shadows (boxShadow, new arch),
  tear clip, number roll + float in week 1, confetti perf, back-to-today after
  5 min, recap PNG capture (Skia offscreen) + share, all widget families +
  StandBy + control deep link, App Group migration from 1.1.0, "EXPENSE"
  caption tight under large amounts (0.95 line height).
- JA keywords full (98/100 chars): adding Zaim/乗り換え means dropping one. 1.2.3 carries the 固定費管理 subtitle (`docs/marketing/aso-1.2.x.md`, pm suito-1227-1): push with `npm run listing -- --push` once 1.2.3 is editable.

- **Device-verify the orb accessory + voice auto-save on build 75 (live, released unchecked):** strip height/
  `inline` placement when the bar minimizes, `NATIVE_ACCESSORY_CLEARANCE` (56,
  estimated) keeps list bottoms clear, Skia sphere at 34pt, hold-to-talk.

- **PRD #145 device checklist (build 73):** orb Skia render, float, and
  position over the native ＋; speech JA/EN offline; receipt OCR on real JP
  receipts; permission prompts. Swift compiles; web e2e + CI green.
- **PRD #145 calls for the owner:** the orb band costs the Calendar ~164px;
  the "Recaps and nudges" switch gates the Calendar lines but not the orb or
  receipt button; agent-picked rules (repeat suggestions skip payments >45
  days old, day notes need 10+ prior entries, forecast slot always reserved).
- **1.0.1 is live without the real-iPhone check** (native glass bar; ＋ opens
  the Entry sheet *above* the bar; nothing hidden behind it). Check on device.
- **Suito AI on-device checklist** (TestFlight): see PRD #143 testing section
  + the Swift slice checklist in the PR. Model quality, Siri phrases, Spotlight,
  inbox merge, hidden state on non-AI iPhones are untestable on web.
- Privacy gate for the Apple cloud model: does Apple count app → Private Cloud
  Compute requests as data collection? Answer before adding the cloud switch.
- **Analytics API is 403 for the EAS ASC key** (needs Admin role): create an
  ONGOING analytics report request once in ASC (or with an Admin key) to get
  the impressions → page views → downloads funnel. Sales reports need the
  vendor number (ASC > Payments and Financial Reports); not recorded yet.
- Post the launch drafts (`docs/marketing/launch-1.1/checklist.md`) once
  1.1.0 is live; screenshots show the web tab bar, retake on device later.
- Track impressions → page views → downloads in ASC Analytics; baseline is
  pre-2026-10-03 (old listing); ~40 downloads as of 2026-11-06.

## Environment gotchas

- WSL has 7 GB RAM: run jest with `--maxWorkers=1`/`2` and Playwright with
  `--workers=1`; default jest workers crashed WSL. Jest ignores `.claude/`
  (agent worktrees).
- e2e `toHaveScreenshot` tolerance (1%) hides text changes, and plain
  `--update-snapshots` only rewrites failures: use `--update-snapshots=all`.
- The Mac build server (`192.168.50.175`) is a 2012 dual-core i5. Builds take
  20–75 min. Spotlight indexing a fresh repo copy can push load past 200 and
  time out fastlane. Run builds with `FASTLANE_XCODEBUILD_SETTINGS_TIMEOUT=120`.
- The iOS 26.3 simulator on the Mac won't reliably foreground apps
  (`simctl launch`/`openurl` hang, Maestro driver times out). Verify on device
  through TestFlight instead.
- Web can't show native iOS UI or Yoga-only layout bugs.
