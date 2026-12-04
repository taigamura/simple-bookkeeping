# ADR-0008 — Widgets via an App Group (amends ADR-0006)

- **Status:** accepted (2026-12-04)
- **Amends:** [ADR-0006](0006-suito-ai.md) amendment "no App Group".
- **Amended 2026-12-04:** the extension reuses the retired build-40 App ID
  `com.taigamura.kaji.quick-entry` (already linked to the group), so signing
  needed only the ASC API key. Steps: `docs/agents/widgets-credentials.md`.

## Context

1.2.0 adds Home, Lock Screen and Control Center widgets (PRD suito-1.2: W-C,
G-D). A WidgetKit extension is a separate process and cannot read the app's
Documents dir, so the 1.1.0 "no App Group" shortcut no longer works.

## Decision

- App Group `group.com.taigamura.kaji` on the app and a new widget extension
  `com.taigamura.kaji.quick-entry` (WidgetKit + ControlWidget, iOS 26 min).
- JS stays the only writer and the only place that does the maths (ADR-0006).
  It writes `widget-snapshot.json` to the App Group container and asks WidgetKit
  to reload timelines. Swift widgets only render.
- The Siri snapshot/inbox move to the App Group container too, with a one-time
  read fallback from Documents so 1.1.0 users lose nothing.
- Bundle ID, App Group capability and provisioning profiles are registered with
  the ASC API key (scripts/asc) or `eas credentials`; the local Mac build stays
  non-interactive.

## Consequences

- One more target to sign; build-server credential sync must include it.
- Widgets cannot be verified on web; they need a TestFlight device check.
