# PRD — Suito 1.2.0: clearer entry, more pop, widgets

- **Status:** accepted 2026-12-04 (grilling session + Motion Lab picks)
- **Target:** one release, `expo.version` 1.2.0, releaseType AFTER_APPROVAL
- **Why:** 113 downloads. Fix the three entry papercuts the owner hit, give the
  app the "pop" of the owner's Kanpai/wikirace apps, and add the iOS surfaces
  that get an app seen (widgets, Lock Screen, Control Center, a shareable card).
- **Mockups:** Motion Lab artifact (https://claude.ai/artifact/F9XUpQeFHJnbJEdnnXExNY).
  Picks: `K-D · T-C · C-C · P-C · S-C · V-C · L-A · M-B · R-C · W-C · G-D · I-E`.
- **Decisions:** [ADR-0007](../adr/0007-pop-motion.md) (amends ADR-0003),
  [ADR-0008](../adr/0008-widgets-app-group.md) (amends ADR-0006).

## User stories and acceptance

### K-D — Keypad shows the operation chain
Typing `1200 + 300 × 2` must never blank the amount.
- Hero = the operand being typed now (after an operator, hero shows that operator
  dimmed until the next digit). It springs (pop) when the token count changes.
- A dim chain line above the hero shows everything before the current operand,
  formatted (`1,200 + 300 ×`).
- A blue preview line `= ¥1,800` under the hero once the expression has 2+ operands
  (`amountValue` of the expression with any trailing operator stripped; standard
  × ÷ precedence, as `domain/keypad.ts` already evaluates).
- Saving uses the evaluated total (unchanged). `=` collapses the chain to the result.
- Entry fit loop (ADR-0004) still fits on 16 Pro / 16 / mini (`e2e/entry-fit.spec.ts`).

### T-C — Back to today after 5+ minutes away
- Cold start: Calendar opens on today's month with today selected (verify; it already does).
- Returning to the foreground after ≥ 5 min in the background: cursor month → today's
  month, selection → today. < 5 min: keep the user's place.
- Motion: month crossfades; the selection ring glides from the old day's cell to
  today's (spring d16 s200); month title slides. Reduced motion → instant cut.

### C-C — Type a new category; AI suggestion with a marker
- The chip grid ends with a dashed **"+ New"** chip. Tap → becomes an inline text
  field (auto-focus); return/blur with text → the trimmed name is added to that
  type's category list (dedupe, case-insensitive, via `addCategory`) and selected.
  Empty → reverts to "+ New". The new category persists in Settings.
- **AI suggestion:** as the note changes (debounced ~400 ms) and on open from voice/
  plain words, pick the most likely *existing* category:
  1. history heuristic (all devices): exact/fuzzy note match against past entries →
     their category; else keyword table (EN + JA) per default category;
  2. on Apple-Intelligence devices, the existing on-device parse may override.
  If the suggestion differs from the current selection and the user hasn't tapped a
  chip in this sheet, select it, move it to the front of the row (FLIP spring
  d16 s220), and show the label **"✦ Suggested from your note"** (JA: 「✦ メモから提案」)
  above the chips. A manual chip tap clears the label and stops further auto-picks.
- The label row must not break the fit loop.

### P-C — Press feedback: sink into a hard shadow
- `PressScale` gains a `sink` variant: rests on a hard offset shadow
  (keys 4 pt, primary buttons 5 pt; shadow colour = card3 for keys, brandSecondary/deep
  for primary), translates down into it on press: in spring d18 s520, out d9 s260.
- Apply to keypad keys and primary buttons (Save, sheet CTAs). Chips/rows keep the
  current scale press. Reduced motion: no translate, colour change only.

### S-C — Ticket-tear entrances
- Day-list rows (and list rows that use `ListRow` entering) reveal left→right with a
  clip (`inset(0 100% 0 0)` → `inset(0)`), 380 ms, ease `(.2,.8,.2,1)`, 45 ms stagger
  capped at 6. Native: emulate with a width/`overflow:hidden` mask or `scaleX` on a
  mask view (no layout jank). Reduced motion: none.

### V-C — Save moment: number roll
- After save, the day cell's total rolls old → new (AnimatedNumber, ~600 ms), the cell
  bumps (spring d9 s260 from 1.12), and a "+¥850" floats up 40 pt and fades (1 s).
  The new row enters (S-C). Haptic `entrySaved` lands on the bump. Replaces the save
  wave on the cell (keep SaveWave only if it adds nothing confusing; prefer removing).

### L-A — Logo draw-in launch
- `LoadingScreen`: Kippu bars draw left→right (420 ms, second bar +140 ms), dot pops
  (spring d10 s260 m0.7, +420 ms), "Suito" wordmark rises (+560 ms). ≤ 1 s total, never
  blocks a ready app longer than that. Reduced motion: static mark.

### M-B — Milestone confetti card
Rare, earned moments only (each fires at most once per occurrence, persisted):
- month closed under budget (first app open in a new month, budget set, previous
  month spend < budget): "November · ¥7,700 under budget";
- 7-day logging streak (7 consecutive days with ≥1 entry, ending today);
- first entry ever.
Card bounces in (scale .3 → 1.06 → .97 → 1, 560 ms) over a light scrim, ~44 confetti
pieces in brand colours fall behind it (2.2 s), heavy haptic at the peak. Tap or 4 s →
dismiss. Never during the Entry sheet. Reduced motion: card fades, no confetti.

### R-C — Shareable monthly recap (receipt)
- A "Share" action on the monthly letter / Summary month opens a receipt-style card
  (perforated edges, mono): `SUITO · MONTHLY RECEIPT`, month, top 5 categories with %,
  days logged `27/30`, a one-line "vibe" (AI-worded when available, code fallback),
  `THANK YOU · SUITO` footer + App Store QR (App Store URL for app 6788700694).
- Private by default: percentages only. A "Show amounts" toggle adds yen.
- Export as PNG (9:16, 1080×1920) via Skia `makeImageFromView` → share sheet.
  Web: download.

### W-C / G-D — Widgets (see ADR-0008)
- **Small Home widget "Ticket bars":** month spent vs budget as the top bar, today as
  the bottom bar + dot; labels `Dec · of ¥50k`, `¥42,300`, `Today ¥1,850`. No budget →
  the top bar shows the month total against last month.
- **Lock Screen** accessoryCircular: the Kippu mark; accessoryRectangular: today + month.
- **Control Center / Lock Screen control** "＋ Expense" (iOS 18 ControlWidget) → opens
  the app to the Entry sheet (deep link `suito://new`).
- **Large calendar widget "Week focus":** month grid dimmed, current week lit with
  per-day totals (`1.2k`), today filled brand blue, header month + total.
- Data: JS writes a widget snapshot (today, month total, budget, per-day totals for
  the month) to the App Group container on every save/import/delete and on foreground,
  then calls `WidgetCenter.reloadAllTimelines()`. Timeline refresh at midnight.

### I-E — "Switch in 30 seconds"
- First launch with an empty ledger (after onboarding/sample-data choice): a sheet
  "Switch in 30 seconds" with 3 numbered steps (export CSV in Zaim / MoneyForward ME /
  おカネレコ → Choose file → check preview → Import) and a **Choose file** button that
  runs the existing import pipeline. "Start fresh" dismisses. Shown once (persisted).
- Settings: rename export file to `suito-export.csv`; mark Import/Export rows "NEW"
  for 1.2.0 only.
- JA listing keywords: add `Zaim`/`マネーフォワード`乗り換え terms where they fit (100 bytes).

## Non-goals
Generic bank/card CSV mapping; new languages; Android widgets; interactive widget editing.

## Testing
Every slice: red-first Playwright spec in `e2e/` against the web export, asserting
behaviour + geometry, plus inspected `toHaveScreenshot` baselines. Widgets and the
Control are native-only: Swift compile check on the Mac + on-device TestFlight check.
Jest `--maxWorkers=1`; Playwright `--workers=1`; one `e2e:export` at a time.

## Device checklist (TestFlight)
Sink press on native; ticket-tear mask on native; number roll; confetti perf; widgets
(all families, light/dark, StandBy), Control quick-add deep link, App Group data after
save, recap PNG share; today reset after 5 min.
