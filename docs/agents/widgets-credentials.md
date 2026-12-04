# Widgets: signing and credentials (1.2.0, ADR-0008)

**Status: DONE 2026-12-04**, with no Apple ID login.

| Target (Xcode)          | Bundle id                        | Profile on EAS (production)        |
|-------------------------|----------------------------------|------------------------------------|
| `Suito` (app)           | `com.taigamura.kaji`             | `3Z2L39MHVX` (2026-12-04, has group) |
| `SuitoWidgets` (appex)  | `com.taigamura.kaji.quick-entry` | `NJ6WZ3N62R` (2026-08-13, has group) |

Both carry `com.apple.security.application-groups = [group.com.taigamura.kaji]`,
signed with distribution cert `DG6TML3788` (serial `7A298F…9F9E`, team `6R43H3SA48`).

## How it was done (repeatable)

The ASC API key can't create an App Group or link one to an App ID. Both already
existed, so neither was needed:
- `group.com.taigamura.kaji` was created for the build-40 quick-entry extension
  (PR #122 era), and `com.taigamura.kaji.quick-entry` is still linked to it.
  The widget extension **reuses that App ID** (`BUNDLE_SUFFIX` in
  `plugins/withSuitoWidgets.js`).
- The app ID's group link survived: EAS had only switched the APP_GROUPS
  capability off after the revert. It was switched back on via ASC API:
  `POST /v1/bundleIdCapabilities {capabilityType: APP_GROUPS, bundleId: P9DHX44JG9}`.
  Apple then marked the old app profile `FPT7944FQ7` INVALID.
- EAS made a new app profile with the API key (no Apple ID):
  ```sh
  EXPO_ASC_API_KEY_PATH=~/.appstoreconnect/keys/AuthKey_FM2QG63KF9.p8 \
  EXPO_ASC_KEY_ID=FM2QG63KF9 EXPO_ASC_ISSUER_ID=427cba56-68b8-42ec-b1a8-2f71d5195e53 \
  EXPO_APPLE_TEAM_ID=6R43H3SA48 EXPO_APPLE_TEAM_TYPE=INDIVIDUAL \
  npx -y eas-cli@25.3.0 credentials:configure-build -p ios -e production
  ```
  It needs a TTY. Answer **no** to "reuse the original profile?" for the invalid
  app profile, then **yes** to "Generate a new Apple Provisioning Profile?".
  (A pty driver lives in the session scratchpad; `script -q` works too.)

## Gotchas

- A brand-new extension App ID would need the developer portal (or an Apple ID
  `eas credentials` session) to tick the App Group. The API can't do that link.
- Any capability change on an App ID invalidates its profiles. Rerun the
  command above before the next build.
- The Mac's local build fetches both profiles from EAS. It has no ASC key, so it
  can't regenerate profiles itself. Don't pass `--freeze-credentials` right after
  a credentials change.

## Verify the signed build (after the first 1.2.0 build)

```sh
unzip -q build-*.ipa -d /tmp/ipa
codesign -d --entitlements :- /tmp/ipa/Payload/Suito.app | grep -A3 application-groups
codesign -d --entitlements :- /tmp/ipa/Payload/Suito.app/PlugIns/SuitoWidgets.appex | grep -A3 application-groups
```
