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

---

# Rank check + next listing proposal (2026-12-26)

pm item suito-1226-1. Docs only: nothing applied, no version created. The proposal is for the next App Store version.

## Finding
- **1.2.1 (subtitle シンプル) did not recover search.** Search impressions/day: 63 for 12-10..18 (1.2.0), 99 for 12-19..24, but 140 and 206 of that fall on release days (12-19, 12-21); 12-22..24 average 54. Target was ≥100.
- **The 12-10 step is mostly Suito's own, not shared with kanpai.** See the table. kanpai barely moved in the six days when Suito lost 70%.
- **Losing 広告なし from the subtitle is still the leading suspect, not proven.** ASC keywords for 1.1.0 and 1.2.0 are identical, and the name didn't change in 66fdc88, so the subtitle word was the only indexed text that changed at 1.2.0. Today Suito is unranked for 家計簿 広告なし. No rank from before 1.2.0 was recorded, so the loss of that rank can't be shown.
- **We don't rank for any head term** (家計簿, 家計簿 アプリ, かんたん家計簿, お小遣い帳, 節約, 貯金, 予算管理). We have 3 ratings; the top-10 medians for these run from about 670 to 74,000. Wording alone is unlikely to change that (pm's read).

### Shared cause? Suito vs kanpai, App Store Search impressions/day (mean)
| window | Suito | kanpai |
|---|---|---|
| 12-03..08, before 1.2.0 | 178 | 134 |
| 12-10..15, first 6 full days of 1.2.0 | 53 (−70%) | 112 (−16%) |
| 12-10..18, all of 1.2.0 | 63 (−65%) | 98 (−27%) |
| 12-19..24, 1.2.1 / 1.2.2 | 99 | 76 |
| 12-22..24, no Suito release | 54 | 57 |

- Release days: Suito 1.2.0 12-09 (253), 1.2.1 12-19 (140), 1.2.2 12-21 (206); kanpai 1.0.6 12-21 (132). Release days are left out of the first three windows.
- The two apps do share day-to-day movement: the 12-02 spike (763 / 398, cause unknown), and daily log changes correlate 0.55 with 12-02 and Suito's release days removed (n=37 days). So some of the level is common.
- **What can't be settled:** how much. kanpai is one control app, in another category, with its own slide from 12-15. Suito also dipped to 90 on 12-08, before 1.2.0 was live.
- Data: app-trends `history/{suito,kanpai}.json`, `analytics.totals`, `imp|app store search`, through 12-24.

## Method
As in kanpai `docs/STATE.md` and wikirace-jp `docs/aso.md`. Rank = position of id 6788700694 in the iTunes Search API (JP, up to 200 results); this approximates in-store order. Autocomplete (`MZSearchHints`): `self` = suggested when typed in full, `prefix` = suggested from its first 2 characters. Seven terms re-measured about 25 min later gave the same rank. Live name, subtitle and keywords were read from the ASC API the same day and match `store.config.json`.

No older Suito ranks exist in this repo; **this is the first baseline**.

## Ranked terms (22 of 76)
| term | autocomplete | top-10 median ratings | our rank | results |
|---|---|---|---|---|
| suito | self | 2 | 1 | 6 |
| AI家計簿 | self | 4 | 4 | 197 |
| 家計簿 予測 | – | 1.5 | 13 | 78 |
| 家計簿 AI | self | 11.5 | 30 | 196 |
| レシート 読み取り 家計簿 | prefix | 37120.5 | 33 | 191 |
| お小遣い帳 シンプル | self+prefix | 8539 | 38 | 189 |
| オフライン 家計簿 | – | 1.5 | 46 | 196 |
| 家計簿 登録不要 | – | 74327.5 | 54 | 191 |
| カレンダー家計簿 | self | 4097.5 | 55 | 194 |
| 家計簿 音声入力 | – | 11828 | 61 | 187 |
| 家計簿 オフライン | – | 13775.5 | 65 | 191 |
| やりくり | self | 457 | 67 | 190 |
| 簡単カレンダー | self | 33026 | 72 | 189 |
| 支出 カレンダー | prefix | 5445 | 81 | 189 |
| 家計簿 ウィジェット | self | 11.5 | 97 | 193 |
| 家計簿 カレンダー | – | 40929 | 100 | 190 |
| 一人暮らし 家計簿 | prefix | 55145 | 144 | 191 |
| レシート読み取り | self | 37120.5 | 148 | 182 |
| 現金出納帳 | self+prefix | 34.5 | 158 | 177 |
| 家計簿 シンプル | – | 12061 | 184 | 193 |
| かけいぼ | self+prefix | 55642 | 186 | 188 |
| 話すだけ 家計簿 | – | 249 | 188 | 189 |

## Unranked, least crowded first
| term | autocomplete | top-10 median ratings | our rank | results |
|---|---|---|---|---|
| チャット 家計簿 | – | 0 | – | 67 |
| レシート 撮る だけ | – | 0.5 | – | 134 |
| 家計簿 2027 | self | 1 | – | 28 |
| 家計簿 連携なし | – | 1.5 | – | 111 |
| 家計簿 Siri | – | 1.5 | – | 23 |
| 変動費 | – | 2 | – | 36 |
| 家計簿 声 | – | 3 | – | 43 |
| 固定費管理 | self+prefix | 7 | – | 196 |
| 登録不要 | – | 13 | – | 142 |
| 家計簿 csv | self | 23 | – | 191 |
| サブスク管理 | self+prefix | 40.5 | – | 191 |
| 家計簿 広告なし 無料 | – | 82 | – | 198 |
| 固定費 | self+prefix | 87.5 | – | 194 |
| 家計簿 予算 | self | 473 | – | 195 |
| 食費管理 | self+prefix | 532 | – | 193 |
| 節約 | self+prefix | 673 | – | 174 |
| 予算 | self+prefix | 988.5 | – | 189 |
| 予算管理 | self+prefix | 988.5 | – | 192 |
| 記帳 | self+prefix | 1169 | – | 184 |
| 支出 記録 | prefix | 1798 | – | 193 |
| 家計簿 可愛い | self | 2032 | – | 182 |
| 支出管理 | self+prefix | 2201 | – | 187 |
| 出費管理 | self+prefix | 2201 | – | 186 |
| 音声入力 | self+prefix | 3419 | – | 184 |
| 貯金 | self+prefix | 5035 | – | 181 |
| 貯金 アプリ | self+prefix | 5035 | – | 168 |
| 家計簿 広告なし | self | 7913 | – | 185 |
| 出納帳 | self+prefix | 7933 | – | 180 |
| お小遣い帳 | self+prefix | 8539 | – | 186 |
| おこづかい帳 | self+prefix | 8539 | – | 186 |
| シンプル家計簿 | self+prefix | 12061 | – | 190 |
| 支出 | self+prefix | 17932 | – | 184 |
| すいとう | – | 20103.5 | – | 190 |
| お金管理 | self+prefix | 20821.5 | – | 183 |
| 収支 | self+prefix | 21462.5 | – | 186 |
| 家計簿 学生 | self | 21728.5 | – | 176 |
| 家計簿 簡単 | – | 26051 | – | 190 |
| 家計簿 メモ | self | 26051 | – | 190 |
| かんたん家計簿 | self | 31124 | – | 187 |
| お金 管理 | prefix | 35598 | – | 186 |
| レシート家計簿 | self | 37120.5 | – | 186 |
| レシート 管理 | self | 37120.5 | – | 188 |
| 収支管理 | self+prefix | 39194 | – | 193 |
| 家計簿 夫婦 | self | 39669 | – | 189 |
| 家計簿 手入力 | self | 41426 | – | 182 |
| 家計簿 | self+prefix | 55642 | – | 188 |
| 家計簿 無料 | self+prefix | 55642 | – | 191 |
| 家計簿 一人暮らし | – | 55642 | – | 189 |
| 家計簿 おしゃれ | – | 55642 | – | 188 |
| 家計簿 レシート | self+prefix | 73985 | – | 185 |
| 家計簿 アプリ | self+prefix | 74327.5 | – | 183 |
| 家計簿 自動 | self | 77317.5 | – | 185 |
| レシート スキャン | self+prefix | 91222.5 | – | 187 |
| 家計管理 | self | 106412 | – | 192 |

A low median with no autocomplete means few searches, not an opportunity.

## Proposal: next version, JA only
| field | now | proposed |
|---|---|---|
| name | Suito - AI家計簿・簡単カレンダー | no change (AI家計簿 #4 is our best generic rank) |
| subtitle | レシート読み取り・音声入力・登録不要・シンプル (23/30) | レシート読み取り・音声入力・**固定費管理**・シンプル (24/30) |
| keywords | …お金,**固定費**,サブスク… (98/100) | …お金,**登録不要**,サブスク… (99/100) |

Full keywords:
`無料,かんたん,かけいぼ,節約,貯金,予算,収支,支出,お小遣い帳,おこづかい,出納帳,すいとう,やりくり,ウィジェット,お金,登録不要,サブスク,一人暮らし,オフライン,自動,スキャン,予測,記帳`

- **固定費管理 in:** suggested by autocomplete in full and from 2 characters, with a top-10 median of 7 ratings: the best demand-to-competition ratio measured. サブスク管理 (40.5) is next.
- **管理 is in no indexed field today**, and all of 固定費管理, サブスク管理, 予算管理, 収支管理, 支出管理, お金管理 are unranked. Adding it lets Apple combine it with サブスク, 予算, 収支, 支出 and お金 from the keywords.
- **登録不要 out of the subtitle:** autocomplete suggests neither 登録不要 nor 家計簿 登録不要. It stays indexed in keywords, and the description still says it. Cost: searchers no longer see it under the name.
- **シンプル stays:** お小遣い帳 シンプル is #38 with real demand.
- **Honest:** repeating entries for rent and subscriptions (daily, monthly, yearly) exist. There is no dedicated 固定費 screen, so don't promise more than that. No 広告なし in any form: the app has a banner.
- Expected (pm's estimate, not measured): a top-100 rank for 固定費管理 or サブスク管理. That alone may not bring back 100 impressions/day.

## Apply and measure
Status 2026-12-27: `store.config.json` carries this proposal for 1.2.3 (pm suito-1227-1); not pushed to App Store Connect. Confound when measuring: the New Year In-App Event, 1/1–1/31.

1. With the next version in Prepare for Submission: edit `store.config.json`, then `npm run listing -- --push`.
2. Two weeks after it is live, re-measure these terms. Success = top 100 for 固定費管理 or サブスク管理, with AI家計簿 still in the top 10.
3. Search impressions/day: compare 7 days without a release against 54 (12-22..24, only 3 days). Don't count release days.
