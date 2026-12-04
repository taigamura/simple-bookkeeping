import fs from 'fs';
import path from 'path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('./withSuitoWidgets.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const xcode = require('xcode');

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const appJson = JSON.parse(read('app.json')).expo;

/** Expo 57 prebuild output for this app before this plugin ran (Suito target only). */
function fixtureProject() {
  const project = xcode.project(path.join(__dirname, '__fixtures__', 'expo57-app.pbxproj'));
  project.parseSync();
  return project;
}

const objects = (project: { hash: { project: { objects: Record<string, Record<string, any>> } } }, isa: string) =>
  Object.entries(project.hash.project.objects[isa] ?? {}).filter(([k]) => !k.endsWith('_comment'));

const unquote = (s: string) => s.replace(/^"(.*)"$/, '$1');

function targets(project: any) {
  return objects(project, 'PBXNativeTarget').map(([uuid, t]) => ({ uuid, ...t, name: unquote(t.name) }));
}

function settings(project: any, target: any) {
  const list = project.hash.project.objects.XCConfigurationList[target.buildConfigurationList];
  return list.buildConfigurations.map((c: { value: string }) => project.hash.project.objects.XCBuildConfiguration[c.value]);
}

const WIDGET_SWIFT = ['SuitoWidgetsBundle.swift', 'SuitoWidgetData.swift'];

describe('withSuitoWidgets', () => {
  it('uses one App Group everywhere: plugin, app.json, the module and the widget sources', () => {
    expect(plugin.APP_GROUP).toBe('group.com.taigamura.kaji');
    expect(appJson.ios.entitlements['com.apple.security.application-groups']).toEqual([plugin.APP_GROUP]);
    for (const file of [
      'modules/suito-ai/ios/SuitoAppGroup.swift',
      'plugins/widgets/SuitoWidgetData.swift',
      'plugins/widgets/shared/SuitoQuickAddIntent.swift',
    ]) {
      const groups = [...read(file).matchAll(/"(group\.[\w.]+)"/g)].map((m) => m[1]);
      expect(groups).toEqual([plugin.APP_GROUP]);
    }
  });

  it('uses one quick-add defaults key in the intent and the module', () => {
    for (const file of ['modules/suito-ai/ios/SuitoAppGroup.swift', 'plugins/widgets/shared/SuitoQuickAddIntent.swift']) {
      expect(read(file)).toContain(`"${plugin.QUICK_ADD_KEY}"`);
    }
  });

  it('opens suito://new, and app.json registers the suito scheme and this plugin', () => {
    expect(appJson.scheme).toBe('suito');
    expect(appJson.plugins).toContain('./plugins/withSuitoWidgets.js');
    expect(read('plugins/widgets/shared/SuitoQuickAddIntent.swift')).toContain('"suito://new"');
    expect(read('plugins/widgets/SuitoWidgetData.swift')).toContain('"suito://new"');
  });

  it('registers every widget and the control in the bundle', () => {
    const bundle = read('plugins/widgets/SuitoWidgetsBundle.swift');
    const declared = fs
      .readdirSync(path.join(__dirname, 'widgets'))
      .filter((f) => f.endsWith('.swift'))
      .flatMap((f) => [...read(`plugins/widgets/${f}`).matchAll(/struct (\w+): (?:Widget|ControlWidget) \{/g)].map((m) => m[1]));
    expect(declared.sort()).toEqual(['SuitoLockWidget', 'SuitoQuickAddControl', 'SuitoTicketWidget', 'SuitoWeekWidget']);
    for (const name of declared) expect(bundle).toContain(`${name}()`);
  });

  it('derives the extension bundle id from the app', () => {
    expect(plugin.widgetBundleId(appJson)).toBe('com.taigamura.kaji.quick-entry');
    expect(() => plugin.widgetBundleId({ ios: {} })).toThrow();
  });

  it('writes a WidgetKit Info.plist with the app version', () => {
    const plist = plugin.infoPlist({ name: 'Suito', version: '1.2.0', ios: { buildNumber: '80' } });
    expect(plist).toContain('<string>com.apple.widgetkit-extension</string>');
    expect(plist).toMatch(/CFBundleShortVersionString<\/key>\s*<string>1\.2\.0</);
    expect(plist).toMatch(/CFBundleVersion<\/key>\s*<string>80</);
  });

  it('adds the App Group to the app entitlements once', () => {
    const once = plugin.addAppGroup({});
    const twice = plugin.addAppGroup(once);
    expect(twice['com.apple.security.application-groups']).toEqual([plugin.APP_GROUP]);
    expect(plugin.addAppGroup({ 'com.apple.security.application-groups': ['group.other'] })['com.apple.security.application-groups']).toEqual([
      'group.other',
      plugin.APP_GROUP,
    ]);
  });

  it('declares the extension for eas-cli credentials, once', () => {
    const cfg = plugin.withAppExtensionsForEas(plugin.withAppExtensionsForEas({ ...appJson, extra: { eas: { projectId: 'x' } } }));
    expect(cfg.extra.eas.projectId).toBe('x');
    expect(cfg.extra.eas.build.experimental.ios.appExtensions).toEqual([
      {
        targetName: 'SuitoWidgets',
        bundleIdentifier: 'com.taigamura.kaji.quick-entry',
        entitlements: { 'com.apple.security.application-groups': [plugin.APP_GROUP] },
      },
    ]);
  });

  describe('Xcode target', () => {
    const config = { ...appJson, version: '1.2.0', ios: { ...appJson.ios, buildNumber: '80' } };

    function build() {
      const project = fixtureProject();
      plugin.addWidgetTarget(project, config, 'Suito', WIDGET_SWIFT);
      const all = targets(project);
      return { project, all, app: all.find((t) => t.name === 'Suito')!, widget: all.find((t) => t.name === 'SuitoWidgets')! };
    }

    it('adds an app-extension target with the widget sources', () => {
      const { project, widget } = build();
      expect(unquote(widget.productType)).toBe('com.apple.product-type.app-extension');
      const sources = objects(project, 'PBXSourcesBuildPhase').find(([uuid]) =>
        widget.buildPhases.some((p: { value: string }) => p.value === uuid),
      )![1];
      const names = sources.files.map((f: { comment: string }) => unquote(f.comment.replace(/ in Sources$/, '')));
      expect(names.sort()).toEqual([...WIDGET_SWIFT].sort());
    });

    it('sets bundle id, iOS 26, entitlements, plist and versions on every configuration', () => {
      const { project, widget } = build();
      const configs = settings(project, widget);
      expect(configs.map((c: { name: string }) => c.name).sort()).toEqual(['Debug', 'Release']);
      for (const c of configs) {
        const s = c.buildSettings;
        expect(unquote(s.PRODUCT_BUNDLE_IDENTIFIER)).toBe('com.taigamura.kaji.quick-entry');
        expect(s.IPHONEOS_DEPLOYMENT_TARGET).toBe(plugin.DEPLOYMENT_TARGET);
        expect(unquote(s.CODE_SIGN_ENTITLEMENTS)).toBe('SuitoWidgets/SuitoWidgets.entitlements');
        expect(unquote(s.INFOPLIST_FILE)).toBe('SuitoWidgets/Info.plist');
        expect(s.MARKETING_VERSION).toBe('1.2.0');
        expect(s.CURRENT_PROJECT_VERSION).toBe('80');
        expect(s.APPLICATION_EXTENSION_API_ONLY).toBe('YES');
      }
    });

    it('makes the app depend on the extension and embeds it before any script phase', () => {
      const { project, app, widget } = build();
      const deps = project.hash.project.objects.PBXTargetDependency;
      expect(app.dependencies.map((d: { value: string }) => deps[d.value].target)).toEqual([widget.uuid]);

      const phases = app.buildPhases.map((p: { comment: string }) => p.comment);
      const embed = phases.indexOf('Embed Foundation Extensions');
      expect(embed).toBe(phases.indexOf('Frameworks') + 1);
      expect(embed).toBeLessThan(phases.indexOf('Bundle React Native code and images'));

      const copy = project.hash.project.objects.PBXCopyFilesBuildPhase[app.buildPhases[embed].value];
      expect(copy.dstSubfolderSpec).toBe(13); // PlugIns
      expect(copy.files).toHaveLength(1);
      const buildFile = project.hash.project.objects.PBXBuildFile[copy.files[0].value];
      expect(buildFile.fileRef).toBe(widget.productReference);
    });

    it('is idempotent', () => {
      const { project } = build();
      plugin.addWidgetTarget(project, config, 'Suito', WIDGET_SWIFT);
      expect(targets(project).filter((t) => t.name === 'SuitoWidgets')).toHaveLength(1);
    });

    it('serialises to a project the parser reads back', () => {
      const { project } = build();
      const tmp = path.join(require('os').tmpdir(), `suito-widgets-${process.pid}.pbxproj`);
      fs.writeFileSync(tmp, project.writeSync());
      const again = xcode.project(tmp);
      again.parseSync();
      fs.unlinkSync(tmp);
      expect(targets(again).map((t) => t.name).sort()).toEqual(['Suito', 'SuitoWidgets']);
    });
  });
});
