# ASO 1.2.x: recover JA Search impressions without an ad-free claim

pm item suito-1212-4, 2026-12-13.

## Why
- ASC App Analytics (app-trends `history/suito.json`, through 2026-12-11): first-time downloads 15 in 12-05..11 vs 31 in 11-28..12-04.
- App Store Search impressions/day: ~106–170 (11-28..12-07, 645 spike 12-02), then 72 (12-08), 207 (12-09, 1.2.0 release), 51 (12-10), 40 (12-11). Search page views 1–2/day vs 3–9 before. ChatGPT referrals flat, so the loss is Search.
- 1.2.0 listing (66fdc88) changed the JA subtitle `レシート読み取り・音声入力・登録不要・広告なし` → `…・ウィジェット`. Subtitle is search-indexed with more weight than the keyword field; 広告なし is a common 家計簿 query word. Leading suspect, not proven (2 post-release days; 12-08 is pre-release and already low; 1.2 panels went live ~12-12 too).
- 広告なし can't come back: 1.2.0 has a banner ad and a ¥300 Remove ads purchase. No 広告なし / 広告非表示 / no ads anywhere in the listing, keywords included (a hidden keyword aimed at ad-free searchers would bring people the app then disappoints).

## Change (JA only)
| field | before (1.2.0 live) | after |
|---|---|---|
| subtitle | レシート読み取り・音声入力・登録不要・ウィジェット (25) | レシート読み取り・音声入力・登録不要・シンプル (23) |
| keywords | …やりくり,**シンプル**,お金… (96/100) | …やりくり,**ウィジェット**,お金… (98/100) |

Rationale:
- **シンプル** to the subtitle: true (the app's whole pitch), a high-volume 家計簿 modifier (家計簿 シンプル), and the closest honest match to what 広告なし searchers want (an uncluttered app). Moving it from keywords to subtitle raises its weight.
- **ウィジェット** to keywords: still indexed for 家計簿 ウィジェット, at lower weight. It was the word that displaced 広告なし.
- No duplicates between title/subtitle and keywords. 無料 stays in keywords only (pricing words in visible metadata risk guideline 2.3.7).
- EN unchanged: 66fdc88 didn't touch the EN subtitle, and the drop is a JA Search drop.

## Ship
Subtitle and keywords only change on an editable version. `npm run listing` (12-13) printed "No editable version". With the next version in Prepare for Submission: `npm run listing -- --push`, then submit with it.

## Measure
- Metric: App Store Search impressions/day (JA storefront if split), then Search page views and first-time downloads from Search.
- Compare 7 days before vs 7 days after the listing goes live (date = the version's Ready for Sale day). Baseline to beat: ~140/day (pre-1.2.0); success = back to ≥100/day.
- Confound: 1.2 panels (live ~12-12) change tap-through, not impressions; impressions are the cleaner signal for this change.
- If impressions don't recover within 7 days of the new subtitle, the subtitle wasn't the cause: look at ranking for 家計簿 / 家計簿 アプリ and the 12-08 dip.
