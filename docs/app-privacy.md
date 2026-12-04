# Suito: App Store Connect "App Privacy" answers

Published 2026-12-04 for 1.2.0 (banner ads, ADR-0009). The App Privacy answers
go live on the product page as soon as they're saved, so the 1.1.0 page already
shows them.

**Source of collection:** the Google Mobile Ads SDK only. Entries, AI, widgets
and Siri stay on device. Sentry is compiled in but inert (no DSN in release),
and the Remove ads IAP is handled by Apple. Neither is declared.

**Tracking:** none. Ads are non-personalized (`requestNonPersonalizedAdsOnly`),
there's no ATT prompt and no IDFA access. If ATT or personalized ads are ever
added, flip Device ID / Advertising Data / Product Interaction to "used for
tracking".

| Category | Data type | Linked to user | Tracking | Purposes |
|---|---|---|---|---|
| Location | Coarse Location (IP-derived) | No | No | Third-Party Advertising, Analytics |
| Identifiers | Device ID | No | No | Third-Party Advertising, Analytics |
| Usage Data | Product Interaction | No | No | Third-Party Advertising, Analytics |
| Usage Data | Advertising Data | No | No | Third-Party Advertising, Analytics |
| Diagnostics | Crash Data | No | No | Analytics |
| Diagnostics | Performance Data | No | No | Analytics |
| Diagnostics | Other Diagnostic Data | No | No | Analytics |

Product page result: **Data Not Linked to You**: Diagnostics, Identifiers,
Location, Usage Data.

Privacy policy (`docs/privacy.html`) matches the table: Advertising and Remove
ads sections, effective 2026-12-04.
