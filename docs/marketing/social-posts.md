# Social posts log + how to measure impact

Newest first. Each entry is something an agent can check against App Store
Connect trends later.

## 2026-12-07 ~23:30 JST: Suito Short (JA + EN) on X and Instagram

- **Posted by:** owner, on X (Twitter) and Instagram, both languages.
- **Videos:** `iCloud Drive/Suito/suito-short-ja-9x16.mp4` (25s) and
  `suito-short-en-9x16.mp4` (23s). Source: `~/dev/explainer-studio`
  (`src/suito/SuitoShort.tsx`, entry `src/suito/short-entry.tsx`, commit `7661302`).
- **Captions:** JA "話すだけ、撮るだけの家計簿。" / X "個人開発の家計簿アプリ「Suito」、話すだけで記録できます🎙️"
  with App Store reply link; EN "Track spending by just talking." / X "My solo-built
  expense tracker Suito now lets you log spending by just talking 🎙️". No ad claims.
- **Links used:** JA `https://apps.apple.com/jp/app/id6788700694`, EN
  `https://apps.apple.com/app/id6788700694` (no campaign token, so ASC can't
  attribute directly; see below).
- **Confounders in the same window:** 1.2.0 (widgets, banner ads, Remove ads)
  went into review 2026-12-05 and auto-releases on approval; any listing/ASO effect
  from 1.2.0 overlaps this post. In-App Event "Meet Suito AI" ran 11/14 to 12/14.

### Baseline (before the post)
- ~113 total downloads (owner, 2026-12-04). ~40 by 2026-11-06.
- Earlier weeks were near zero organic per day; no per-day numbers recorded yet.

### How to check (agent)
- **Automated: run `/app-trends` (or ask Chief; it runs in Chief's rounds); promo memory = vault `skills/app-trends/promos.jsonl`. The API notes below are superseded: key FM2QG63KF9 has no Sales/Admin (403); analytics come from the signed-in ASC web session (2026-12-08).**
The ASC API key `FM2QG63KF9` **cannot** read Analytics (403) or Sales reports
(needs the Sales role + vendor number, neither set up). So:
1. **Web UI (works today):** with the owner signed in to App Store Connect in the
   browser, open App Analytics for Suito (app 6788700694):
   - Overview: Impressions, Product Page Views, Downloads (First-Time), by day.
   - Sources: "Web Referrer" and "App Referrer" (x.com / t.co / instagram.com) and
     "App Store Browse/Search".
   - Compare 2026-11-30..12-06 (7 days before) with 2026-12-07..12-13 (7 days after),
     split by territory (JP vs others: the JA post should move JP, the EN post the rest).
2. **Platform side:** X post analytics (impressions, link clicks on the reply) and
   Instagram Insights (reach, profile visits, link-in-bio taps). Ask the owner, or
   read them in the signed-in browser.
3. **Better next time:** use an ASC campaign link
   (`https://apps.apple.com/app/apple-store/id6788700694?pt=<provider token>&ct=x-short-1207&mt=8`)
   so Sources › Campaigns attributes downloads per post. Provider token is in
   ASC › App Analytics › Campaign link generator.
4. **To unblock API access:** owner grants the key the Sales role (ASC › Users and
   Access › Integrations) and records the vendor number; then
   `GET /v1/salesReports` (DAILY, SUMMARY) gives per-day units by territory.

Record findings under this entry: dates compared, downloads before/after, referrer
counts, and whether the 1.2.0 release date overlaps.

### Verdict (app-trends 2026-12-17, ASC data through 12-15 UTC)
- 7d before vs 7d after: impressions 1439→662, page views 76→38, first-time downloads 31→8. No x.com/t.co/instagram referrers listed (<5).
- 1.2.0 went live 12-10 (inside the after-window); In-App Event "Meet Suito AI" ended 12-14. The drop most likely follows the event/ASO window ending, not the post.
- No measurable lift from the post. Live source worth watching: ChatGPT app referrer (18 page views, last 7d).
