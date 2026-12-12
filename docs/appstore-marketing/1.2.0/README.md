# 1.2.0 App Store panels (JA + EN)

Draft by pm (item suito-1212-1). Leads with the 1.2 features; the live 1.1.0 set stays in `../1.1.0/`.
Also fixes a now-wrong claim: 1.1.0 panel 6 says "No ads / 広告なし", but 1.2.0 shows a banner.

| # | Screen | EN | JA |
|---|---|---|---|
| 1 | Entry: keypad chain + AI category (K-D, C-C) | See the whole sum as you type | 計算式のまま入力できる |
| 2 | Home Screen widgets (W-C, G-D) | Your month on the Home Screen | ホーム画面で今月がわかる |
| 3 | Voice entry | Hold and speak to add an entry | 話すだけで記録できる |
| 4 | Receipt scan | Snap a receipt, skip the typing | レシートを撮るだけ |
| 5 | Calendar forecast + repeat suggestion | A calendar that looks ahead | カレンダーが先を読む |
| 6 | Monthly receipt share (R-C) | Share your month, not your numbers | 月のふりかえりをシェア |

Sizes: `6.9-inch/` 1320×2868, `6.7-inch/` 1284×2778. Contact sheets: `contact-en.png`, `contact-ja.png`.

## Caveats
- Panel 1 is captured after `=` (2,990 + 1,990 × 2 =), so the hero shows the finished total ¥6,970. The app
  collapses the chain line on `=`, so no formula shows in the shot; EN subtitle carries it. (Owner fix 2026-12-12:
  the earlier mid-chain shot's hero read ¥2.)
- Panel 2 is an HTML recreation (`tools/widgets.html`) of `plugins/widgets/SuitoTicketWidget.swift` and
  `SuitoWeekWidget.swift` (same colours, sizes, labels, formatting; seed data), since widgets can't render on web.
  Swap in a real device Home Screen screenshot when one exists.
- Web captures (`?ai=fake`), seed = 1.1.0 ledger (today Tue 20 Oct 2026), `adsRemoved: true` so the web ad
  placeholder isn't in the shots. The real free app shows a banner at the top.
- The Calendar shot shows today (forecast + repeat suggestion), not the 1.1 Sat-17 day note: Firefox ignores taps on
  the pager's day cells.

## Rebuild
```
cd ~/dev/simple-bookkeeping && npm run e2e:export && E2E_PORT=4181 node e2e/serve.mjs &
cd / && python3 -m http.server 8791 --bind 127.0.0.1 &
cd docs/appstore-marketing/1.2.0/tools
export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=true   # Firefox; Chromium screenshots hang on this box
for l in en ja; do for s in keypad voice calendar receipt recap; do node cap.mjs $l $s; done; done
node render-widgets.mjs
python3 sb.py raw/<in>.png <staged>.png ...   # iOS status bar on every shot (incl. widgets)
# stage as src/<size>/<lang>-<n>-<name>.png (order in config.json), set srcDir/outDir, then:
PW_ROOT=~/dev/simple-bookkeeping node render-panels.mjs config.json
```
