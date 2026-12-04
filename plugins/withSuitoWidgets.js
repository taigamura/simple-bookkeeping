// Config plugin for the Suito widgets (ADR-0008, PRD suito-1.2 W-C / G-D). No dependency:
// @bacons/apple-targets would do the same, but it is one more moving part against Expo 57 for
// a single extension, and this mirrors withSuitoAppIntents.js.
//
// 1. App Group `group.com.taigamura.kaji` on the app (entitlements).
// 2. A WidgetKit extension target `SuitoWidgets` (com.taigamura.kaji.quick-entry, iOS 26):
//    copies plugins/widgets/*.swift + plugins/widgets/shared/*.swift into ios/SuitoWidgets/,
//    writes its Info.plist and entitlements (same App Group), adds the target, its Sources
//    phase and build settings, makes the app depend on it and embeds the .appex
//    ("Embed Foundation Extensions", before the app's script phases to avoid a build cycle).
// 3. plugins/widgets/shared/*.swift (the "＋ Expense" control's AppIntent) also go into the
//    app target: a control that opens the app needs its intent in the app.
// 4. extra.eas.build.experimental.ios.appExtensions, so eas-cli knows the extension's bundle id
//    and entitlements for credentials (managed workflow has no ios/ dir at resolve time).
//
// Idempotent; re-runs on every prebuild.

const fs = require('fs');
const path = require('path');
const { withXcodeProject, withEntitlementsPlist, IOSConfig } = require('expo/config-plugins');

const APP_GROUP = 'group.com.taigamura.kaji';
const TARGET_NAME = 'SuitoWidgets';
// Reuses the App ID of the retired build-40 quick-entry extension: it is
// already linked to group.com.taigamura.kaji on the developer portal, which the
// ASC API key can't do for a new App ID (ADR-0008 amendment 2026-12-04).
const BUNDLE_SUFFIX = '.quick-entry';
const DEPLOYMENT_TARGET = '26.0';
const QUICK_ADD_KEY = 'suito.quickAddRequestedAt';
const SOURCE_DIR = path.join(__dirname, 'widgets');
const SHARED_DIR = path.join(SOURCE_DIR, 'shared');
const GROUPS_KEY = 'com.apple.security.application-groups';
const EMBED_PHASE = 'Embed Foundation Extensions';

const swiftFiles = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.swift'))
        .sort()
    : [];

function widgetBundleId(config) {
  const appId = config.ios && config.ios.bundleIdentifier;
  if (!appId) throw new Error('withSuitoWidgets: expo.ios.bundleIdentifier is required');
  return appId + BUNDLE_SUFFIX;
}

function infoPlist(config) {
  const version = config.version || '1.0.0';
  const build = (config.ios && config.ios.buildNumber) || '1';
  // Literal versions (eas-cli rewrites every target's Info.plist with the resolved versions).
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key>
  <string>${config.name || 'Suito'}</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key>
  <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key>
  <string>${version}</string>
  <key>CFBundleVersion</key>
  <string>${build}</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.widgetkit-extension</string>
  </dict>
</dict>
</plist>
`;
}

const ENTITLEMENTS = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>${GROUPS_KEY}</key>
  <array>
    <string>${APP_GROUP}</string>
  </array>
</dict>
</plist>
`;

function section(project, isa) {
  const objects = project.hash.project.objects;
  if (!objects[isa]) objects[isa] = {};
  return objects[isa];
}

function entries(sec) {
  return Object.entries(sec).filter(([k]) => !k.endsWith('_comment'));
}

const unquote = (s) => (typeof s === 'string' ? s.replace(/^"(.*)"$/, '$1') : s);

function findTarget(project, name) {
  return entries(section(project, 'PBXNativeTarget')).find(([, t]) => unquote(t.name) === name);
}

function appTarget(project, projectName) {
  const hit = findTarget(project, projectName);
  if (hit) return hit;
  return entries(section(project, 'PBXNativeTarget')).find(
    ([, t]) => unquote(t.productType) === 'com.apple.product-type.application',
  );
}

function buildSettingsOf(project, target) {
  const list = section(project, 'XCConfigurationList')[target.buildConfigurationList];
  const configs = section(project, 'XCBuildConfiguration');
  return (list ? list.buildConfigurations : []).map((c) => configs[c.value]).filter(Boolean);
}

function widgetBuildSettings(config, appSettings, isDebug) {
  const s = {
    PRODUCT_NAME: `"${TARGET_NAME}"`,
    PRODUCT_BUNDLE_IDENTIFIER: `"${widgetBundleId(config)}"`,
    INFOPLIST_FILE: `"${TARGET_NAME}/Info.plist"`,
    CODE_SIGN_ENTITLEMENTS: `"${TARGET_NAME}/${TARGET_NAME}.entitlements"`,
    IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
    SDKROOT: 'iphoneos',
    TARGETED_DEVICE_FAMILY: (appSettings && appSettings.TARGETED_DEVICE_FAMILY) || '"1"',
    SWIFT_VERSION: '5.0',
    CLANG_ENABLE_MODULES: 'YES',
    APPLICATION_EXTENSION_API_ONLY: 'YES',
    GENERATE_INFOPLIST_FILE: 'NO',
    SKIP_INSTALL: 'YES',
    LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
    MARKETING_VERSION: config.version || '1.0.0',
    CURRENT_PROJECT_VERSION: (config.ios && config.ios.buildNumber) || '1',
    SWIFT_OPTIMIZATION_LEVEL: isDebug ? '"-Onone"' : '"-O"',
    SWIFT_ACTIVE_COMPILATION_CONDITIONS: isDebug ? 'DEBUG' : '""',
    DEBUG_INFORMATION_FORMAT: isDebug ? 'dwarf' : '"dwarf-with-dsym"',
  };
  // Signing follows the app (EAS / Xcode set the profile per target).
  for (const key of ['DEVELOPMENT_TEAM', 'CODE_SIGN_STYLE', 'CODE_SIGN_IDENTITY']) {
    if (appSettings && appSettings[key] !== undefined) s[key] = appSettings[key];
  }
  return s;
}

function writeWidgetFiles(config, iosDir) {
  const dir = path.join(iosDir, TARGET_NAME);
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const [srcDir, file] of [
    ...swiftFiles(SOURCE_DIR).map((f) => [SOURCE_DIR, f]),
    ...swiftFiles(SHARED_DIR).map((f) => [SHARED_DIR, f]),
  ]) {
    fs.copyFileSync(path.join(srcDir, file), path.join(dir, file));
    files.push(file);
  }
  fs.writeFileSync(path.join(dir, 'Info.plist'), infoPlist(config));
  fs.writeFileSync(path.join(dir, `${TARGET_NAME}.entitlements`), ENTITLEMENTS);
  return files;
}

/** The shared intent compiled into the app as `<Name>+App.swift` (unique file ref paths). */
function addSharedToApp(project, iosDir, projectName) {
  for (const file of swiftFiles(SHARED_DIR)) {
    const appFile = file.replace(/\.swift$/, '+App.swift');
    fs.copyFileSync(path.join(SHARED_DIR, file), path.join(iosDir, projectName, appFile));
    IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
      filepath: path.join(projectName, appFile),
      groupName: projectName,
      project,
    });
  }
}

function addWidgetTarget(project, config, projectName, swift) {
  if (findTarget(project, TARGET_NAME)) return; // re-run without --clean
  const [appUuid, app] = appTarget(project, projectName);
  const appSettings = (buildSettingsOf(project, app).find((c) => c.name === 'Release') || {}).buildSettings;

  // Group with the sources (paths relative to ios/SuitoWidgets).
  const group = project.addPbxGroup(swift, TARGET_NAME, TARGET_NAME);
  const mainGroup = project.getFirstProject().firstProject.mainGroup;
  section(project, 'PBXGroup')[mainGroup].children.push({ value: group.uuid, comment: TARGET_NAME });

  // Target (+ an embed phase on the app, which we rename and move below).
  const target = project.addTarget(TARGET_NAME, 'app_extension', TARGET_NAME, widgetBundleId(config));
  project.addBuildPhase(swift, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
  project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);
  project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', target.uuid);

  for (const cfg of buildSettingsOf(project, target.pbxNativeTarget)) {
    cfg.buildSettings = widgetBuildSettings(config, appSettings, cfg.name === 'Debug');
  }

  // The app builds the extension first (the helper silently skips if these sections are missing,
  // which they are in Expo's single-target template).
  section(project, 'PBXTargetDependency');
  section(project, 'PBXContainerItemProxy');
  project.addTargetDependency(appUuid, [target.uuid]);

  // Embed phase: name it like Xcode does, mark the .appex RemoveHeadersOnCopy, and move it
  // right after the app's Frameworks phase (after a script phase it makes a build cycle).
  const copyPhases = section(project, 'PBXCopyFilesBuildPhase');
  const phaseEntry = app.buildPhases.find((p) => p.comment === 'Copy Files' && copyPhases[p.value]);
  if (phaseEntry) {
    const phase = copyPhases[phaseEntry.value];
    phase.name = `"${EMBED_PHASE}"`;
    copyPhases[`${phaseEntry.value}_comment`] = EMBED_PHASE;
    phaseEntry.comment = EMBED_PHASE;
    const buildFiles = section(project, 'PBXBuildFile');
    for (const f of phase.files) {
      if (buildFiles[f.value]) buildFiles[f.value].settings = { ATTRIBUTES: ['RemoveHeadersOnCopy'] };
      f.comment = `${TARGET_NAME}.appex in ${EMBED_PHASE}`;
    }
    app.buildPhases.splice(app.buildPhases.indexOf(phaseEntry), 1);
    const frameworks = app.buildPhases.findIndex((p) => p.comment === 'Frameworks');
    app.buildPhases.splice(frameworks >= 0 ? frameworks + 1 : app.buildPhases.length, 0, phaseEntry);
  }

  // Target attributes (Xcode shows the extension under the app; team follows the app).
  const pbx = project.getFirstProject().firstProject;
  pbx.attributes = pbx.attributes || {};
  pbx.attributes.TargetAttributes = pbx.attributes.TargetAttributes || {};
  const appAttrs = pbx.attributes.TargetAttributes[appUuid] || {};
  pbx.attributes.TargetAttributes[target.uuid] = {
    CreatedOnToolsVersion: '26.0',
    ...(appAttrs.DevelopmentTeam ? { DevelopmentTeam: appAttrs.DevelopmentTeam } : {}),
    ...(appAttrs.ProvisioningStyle ? { ProvisioningStyle: appAttrs.ProvisioningStyle } : {}),
  };
}

function stripUndefined(project) {
  for (const [, ref] of entries(section(project, 'PBXFileReference'))) {
    for (const key of Object.keys(ref)) {
      if (ref[key] === undefined || ref[key] === 'undefined') delete ref[key];
    }
  }
}

function withAppExtensionsForEas(config) {
  const extension = {
    targetName: TARGET_NAME,
    bundleIdentifier: widgetBundleId(config),
    entitlements: { [GROUPS_KEY]: [APP_GROUP] },
  };
  const extra = (config.extra = config.extra || {});
  const eas = (extra.eas = extra.eas || {});
  const build = (eas.build = eas.build || {});
  const experimental = (build.experimental = build.experimental || {});
  const ios = (experimental.ios = experimental.ios || {});
  const list = (ios.appExtensions = (ios.appExtensions || []).filter((e) => e.targetName !== TARGET_NAME));
  list.push(extension);
  return config;
}

function addAppGroup(entitlements) {
  const groups = Array.isArray(entitlements[GROUPS_KEY]) ? entitlements[GROUPS_KEY] : [];
  if (!groups.includes(APP_GROUP)) groups.push(APP_GROUP);
  entitlements[GROUPS_KEY] = groups;
  return entitlements;
}

const withSuitoWidgets = (config) => {
  config = withAppExtensionsForEas(config);
  config = withEntitlementsPlist(config, (cfg) => {
    cfg.modResults = addAppGroup(cfg.modResults);
    return cfg;
  });
  config = withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const projectRoot = cfg.modRequest.projectRoot;
    const projectName = cfg.modRequest.projectName || IOSConfig.XcodeUtils.getProjectName(projectRoot);
    const iosDir = path.join(projectRoot, 'ios');
    const swift = writeWidgetFiles(cfg, iosDir);
    addSharedToApp(project, iosDir, projectName);
    addWidgetTarget(project, cfg, projectName, swift);
    stripUndefined(project);
    return cfg;
  });
  return config;
};

module.exports = withSuitoWidgets;
module.exports.APP_GROUP = APP_GROUP;
module.exports.TARGET_NAME = TARGET_NAME;
module.exports.DEPLOYMENT_TARGET = DEPLOYMENT_TARGET;
module.exports.QUICK_ADD_KEY = QUICK_ADD_KEY;
module.exports.widgetBundleId = widgetBundleId;
module.exports.infoPlist = infoPlist;
module.exports.addAppGroup = addAppGroup;
module.exports.withAppExtensionsForEas = withAppExtensionsForEas;
module.exports.addWidgetTarget = addWidgetTarget;
