# Widgets: signing and credentials (1.2.0, ADR-0008)

**Status: NOT DONE.** Nothing below has been run. No bundle id, App Group, capability
or profile was created when the widgets landed. Do this once, before the first 1.2.0
build. Until it's done, the Mac build fails at signing: there is no profile for
`com.taigamura.kaji.widgets`, and the app's current profile has no App Group.

## What the build needs

| Target (Xcode)          | Bundle id                    | Entitlement                                                    |
|-------------------------|------------------------------|----------------------------------------------------------------|
| `Suito` (app)           | `com.taigamura.kaji`         | `com.apple.security.application-groups = [group.com.taigamura.kaji]` |
| `SuitoWidgets` (appex)  | `com.taigamura.kaji.widgets` | same App Group                                                 |

Both need an **App Store** provisioning profile that contains the App Group. The app's
existing profile was made without it, so it has to be **regenerated**. Profiles copy
the App ID's capabilities when they're created.

`plugins/withSuitoWidgets.js` writes
`expo.extra.eas.build.experimental.ios.appExtensions` (target `SuitoWidgets`, its
bundle id and entitlements), so eas-cli sees both targets in this managed project.
Check it with `npx expo config --type public | grep -A8 appExtensions`.

## Why the ASC API key alone can't do it

The key (`FM2QG63KF9`, `scripts/asc/asc.py`) can register bundle ids, turn on
capabilities and create profiles. It **cannot create an App Group or link one to an
App ID**: the public ASC API has no App Group resource. eas-cli says this too
(`capabilityIdentifiers.js`: "Does not support App Store Connect API (CI)", and it
skips App Group syncing under a token-only session). One step needs an Apple ID
(cookie) session or the developer portal.

## Recommended: one interactive eas-cli run (WSL, ~5 min, Apple ID + 2FA)

Run this from a checkout of the widgets branch, so the app config has the extension:

```sh
cd ~/dev/simple-bookkeeping && git switch feat/1.2.0-widgets   # or the merged 1.2.0 branch
npx -y eas-cli@25.3.0 credentials:configure-build -p ios -e production
```

1. When asked how to log in to Apple, choose **Apple ID** (not the API key). Account
   `taigamura`, team = the team that owns `com.taigamura.kaji`.
2. **Target `Suito`**: eas syncs capabilities. It turns on App Groups for
   `com.taigamura.kaji`, creates `group.com.taigamura.kaji` and links it. Then it
   reports that the current profile doesn't match the entitlements. Accept
   **regenerate the provisioning profile**, and keep the existing distribution
   certificate.
3. **Target `SuitoWidgets`**: accept registering `com.taigamura.kaji.widgets`. eas
   turns on App Groups and links the group. Accept a new App Store profile with
   the **same distribution certificate**.
4. Check: `npx -y eas-cli@25.3.0 credentials -p ios` → production. Both targets
   should show a profile, and the app's profile should be newer than today's date.

After that, the Mac's non-interactive local build (`/ship-ios`, `.claude/ship.json`)
fetches both profiles from EAS. **Leave out `--freeze-credentials` on the first
1.2.0 build**: it reuses the cached profile paths, which point at the old app
profile and have nothing for the extension.

## Manual alternative (portal + ASC API), if eas-cli login fails

1. **Portal** (developer.apple.com → Certificates, IDs & Profiles → Identifiers →
   App Groups → +): create `group.com.taigamura.kaji`, description "Suito".
2. **ASC API**: register the extension id:
   ```
   POST /v1/bundleIds
   {"data":{"type":"bundleIds","attributes":{"identifier":"com.taigamura.kaji.widgets","name":"Suito Widgets","platform":"IOS"}}}
   ```
3. **ASC API**: turn on App Groups for both ids (the app's id comes from
   `GET /v1/bundleIds?filter[identifier]=com.taigamura.kaji`):
   ```
   POST /v1/bundleIdCapabilities
   {"data":{"type":"bundleIdCapabilities","attributes":{"capabilityType":"APP_GROUPS"},
    "relationships":{"bundleId":{"data":{"type":"bundleIds","id":"<BUNDLE_ID_RESOURCE_ID>"}}}}}
   ```
4. **Portal**: Identifiers → each of the two App IDs → App Groups → Configure → tick
   `group.com.taigamura.kaji` → Save. The API can't do this link.
5. **ASC API**: create the profiles. The distribution cert id comes from
   `GET /v1/certificates?filter[certificateType]=DISTRIBUTION`. First
   `DELETE /v1/profiles/<old app profile id>` (find it with
   `GET /v1/bundleIds/<app id>/profiles`). Then, once for each bundle id:
   ```
   POST /v1/profiles
   {"data":{"type":"profiles","attributes":{"name":"Suito AppStore 1.2.0","profileType":"IOS_APP_STORE"},
    "relationships":{"bundleId":{"data":{"type":"bundleIds","id":"<id>"}},
                     "certificates":{"data":[{"type":"certificates","id":"<dist cert id>"}]}}}}
   ```
   Use the name `"Suito Widgets AppStore 1.2.0"` for the extension's profile.
6. **EAS**: attach the profiles. Run `npx -y eas-cli@25.3.0 credentials -p ios` →
   production → pick each target → Provisioning Profile → use an existing one from
   the Apple account. This is interactive and needs the Apple ID again, so the
   recommended path is less work.

## Verify the signed build (Mac, after the first 1.2.0 build)

```sh
unzip -q build-*.ipa -d /tmp/ipa
codesign -d --entitlements :- /tmp/ipa/Payload/Suito.app | grep -A3 application-groups
codesign -d --entitlements :- /tmp/ipa/Payload/Suito.app/PlugIns/SuitoWidgets.appex | grep -A3 application-groups
```

Both should list `group.com.taigamura.kaji`. Then check on a TestFlight device:
add the widgets, save an entry, and confirm they update. The device checklist is in
`docs/prd/suito-1.2.md`.
