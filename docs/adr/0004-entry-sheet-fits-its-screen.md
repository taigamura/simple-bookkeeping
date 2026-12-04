# ADR-0004 — The Entry sheet fits its screen

- **Status:** accepted (2026-07-31)
- **Amends:** the "fixed-form, non-scrollable" contract between
  `screens/EntrySheet.tsx` and `nav/BottomSheet.tsx`

## Context

The Entry sheet was built as a fixed-form layout with no scroll, deliberately:
you should see the amount, the categories and the keypad at once, because
entering an expense is a single glance-and-tap.

That intent did not survive contact with a short screen. The form has an
intrinsic height of ~760px that never varied with the device, while the sheet
caps itself at the container height minus its chrome. `enableDynamicSizing` is
off and the host's manual `contentHeight` path only ever grew the sheet *up to*
that cap — nothing ever shrank the form. So below roughly an 810px window the
content simply overran its box, and because the CTA sits at the bottom, the
button the user opened the sheet to press was the first thing clipped away, with
no scroll to reach it.

Measured on dev web before the fix — identical with motion on and off, so this
was structural and not a consequence of ADR-0003:

| frame | sheet height | content height | CTA bottom | reachable |
|------:|-------------:|---------------:|-----------:|:---------:|
| 900   | 766          | 760            | 873        | yes       |
| 760   | 626          | 760            | 873        | **no**    |
| 680   | 546          | 760            | 873        | **no**    |
| 620   | 486          | 760            | 873        | **no**    |

## Decision

Two mechanisms, doing two different jobs.

**1. The CTA is pinned.** The form is now a scrollable body plus a footer holding
the CTA (and, in edit mode, Delete). The footer lives outside the scroll view and
is laid out against the bottom of the sheet, so the primary action is reachable
at any height whatsoever. This is the correctness guarantee.

**2. The form scales toward its screen.** A compact factor derived from the
window height shrinks the keypad, the hero amount, the option rows and the
vertical gaps. This is *not* a correctness mechanism — it is what stops an
ordinary phone from having to scroll a form that was designed not to.

The factor is derived from the **window**, not from a measured available height.
Measuring would close a loop — scale → intrinsic height → sheet detent →
available height → scale — that can visibly oscillate before settling. The
window is an independent input, so the factor resolves in one pass.

**Scaling stops at hard floors**, not at whatever fits: keypad keys never go
below 44px tall, option rows below 40px, glyphs below 18px. A control that keeps
shrinking to fit eventually becomes a control you cannot reliably hit, and a
calculator you mis-tap is worse than one you have to scroll. Below the floors the
remainder is taken as scroll.

`SHEET_CHROME` and `WEB_FRAME_INSET` are now exported from `nav/BottomSheet.tsx`
so the form computes its budget from the host's own constants instead of keeping
a second copy that would drift. No behaviour in the host changed.

## Consequences

- Every window height from 560px up now shows a reachable CTA, verified by
  driving dev web and actually completing a save at each one — geometry alone is
  not proof that a button works.
- Body height now scales 760 → 677 → 620 → 606 (floored) as the window shrinks.
  At an 800px window only the last keypad row scrolls.
- `EntrySheet` gained a `ScrollContainer` prop, following the same pattern
  Settings/Budgets/Repeats already use (#44): plain `ScrollView` by default so
  the component renders standalone in tests, `BottomSheetScrollView` in the real
  app so an in-sheet drag scrolls the body instead of fighting the sheet's pan
  gesture.
- The height reported to the host is now **body + pinned footer**, measured
  separately and summed. Reporting the body alone would ask for a sheet exactly
  too short to show the CTA — the original bug. The test that asserted the old
  single-measurement contract was rewritten, and two tests were added: one
  pinning the sum, one asserting the CTA is not a descendant of the scrollable
  body.
- `useCompactScale` deliberately approximates the safe-area insets rather than
  calling `useSafeAreaInsets()`, which throws outside a `SafeAreaProvider` and
  would make the component unrenderable in isolation. Being a few pixels out
  only nudges a soft heuristic.

## Open

- The compact factor is continuous, so two devices a few pixels apart render
  fractionally different keypads. Snapping to two or three named sizes would be
  more predictable to design against, at the cost of a worse fit on the
  in-between screens.
- Nothing signals that the body scrolls beyond the keypad being visibly cut off.
  On the shortest screens a fade or a rule at the scroll boundary would make the
  affordance explicit.

## Amendment (2026-11-06): measure, then step down

Reported on an iPhone 16 Pro: the form still scrolled, worst with the AI text
line (~50pt over). The window heuristic's constants (760pt natural height,
approximate safe area) had drifted from the real form, and the 0.72 floor plus
44pt keys stopped it short. Now the window factor is only the first guess:
after layout the body's height is compared with its scroll viewport, and while
it overflows the factor multiplies down (at least 3% per step) to a 0.5 floor.
This does not reopen the loop rejected above: Entry always opens at the max
detent (`defaultHeightRatio={1}`), so the viewport does not depend on the
factor, and the factor only ever decreases while the sheet is open. Floors
lowered: keys 40pt (they are ~85pt wide), option rows 36pt; the redundant
Expense/Income caption hides below 0.8. Safe-area insets are read from
`SafeAreaInsetsContext` when present. Pinned by `e2e/entry-fit.spec.ts`.

## Amendment (2026-12-04): the hero keeps its full line box

Build 78 on an iPhone: the hero amount's ¥/digit/comma tops and bottoms were
clipped by a line box trimmed below the font's own (1.08em, 0.95em when
compact). The hero now always uses JetBrains Mono's full box (1.32em) and is
18% smaller instead (`heroAmountSize` 54/48/38, was 66/58/46); on the
tightest forms it eases a further ×0.85 toward the 0.5 floor, so the fit loop
still converges. Pinned by `e2e/keypad-chain.spec.ts` (text content area
inside the hero box, no overflow, clear of the chain/preview rows) and
`e2e/entry-fit.spec.ts`.
