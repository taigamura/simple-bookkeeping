# ADR-0007 — Pop motion (amends ADR-0003)

- **Status:** accepted (2026-12-04)
- **Amends:** [ADR-0003](0003-motion-system.md) — "nothing decorates" is relaxed;
  "nothing loops" still holds except the AI orb (ADR-0003 amendment) and the
  launch loader below.
- **Amended 2026-12-04 (device check, build 76):** keypad keys are flat again
  ("raised keys on calc are unnecessary"); sink stays on primary CTAs only.
- **Source:** PRD [suito-1.2](../prd/suito-1.2.md); owner picks in the Motion Lab
  (`P-C · S-C · V-C · L-A · M-B · T-C`), modelled on the owner's Kanpai and
  wikirace-jp apps.

## Decision

Suito keeps ADR-0003's rules (finger → spring, data → timing, everything behind
`useMotion()` and the `withApp*` wrappers), with a louder vocabulary:

1. **Physical press.** Keys and primary buttons sit on a hard offset shadow and
   sink into it (in d18 s520, out d9 s260). Release has visible rebound. This
   replaces "critically damped, no rebound" for those surfaces.
2. **Ticket-tear entrances.** Rows reveal left→right (380 ms, 45 ms stagger, max 6).
3. **Save = number roll.** The day total rolls, the cell bumps, "+¥X" floats up.
4. **Launch draws the mark.** Bars draw in, dot pops, wordmark rises (≤ 1 s).
5. **Milestones may celebrate.** Under-budget month, 7-day streak and first entry
   get a bouncing card with confetti. They are rare by construction (once per
   occurrence, persisted), so they don't become noise on the fiftieth save.

Reduced motion still cuts to the end state everywhere; confetti never plays.

## Consequences

- New tokens in `theme/motion.ts`: `springs.sinkIn`, `springs.sinkOut`,
  `springs.bump`, `durations.tear`, `staggerTear`, `confetti`.
- The 400 ms ceiling (ADR-0003 rule 2) now has three sanctioned exceptions: the
  number roll (600 ms), the launch draw (≤ 1 s) and milestones.
