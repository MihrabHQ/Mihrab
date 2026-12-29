/**
 * CarPlay (docs/carplay-plan.md): the next prayer on the car's Dashboard,
 * and the app in the car, with the entitlement Apple granted on 2026-12-11.
 *
 * What is held here is what cannot be seen until it goes wrong on a
 * device: that the app alone asks for the entitlement (not its extensions,
 * not the Mac), that the iPad and the Mac keep one scene, and that a
 * request from the car is done by the code the other car uses.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { NativeModules, Platform } from 'react-native';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

const plist = read('ios/PrayerApp/Info.plist');
const pbx = read('ios/PrayerApp.xcodeproj/project.pbxproj');
const scene = read('ios/PrayerApp/CarPlaySceneDelegate.swift');
const store = read('ios/PrayerApp/MihrabCarPlay.swift');
const activity = read('ios/MihrabLiveActivity/PrayerLiveActivityWidget.swift');

describe('the next prayer on the Dashboard', () => {
  it('has the small family, from iOS 18, on the one widget the bundle names', () => {
    expect(activity).toMatch(
      /if #available\(iOS 18\.0, macCatalyst 27\.3, \*\) \{\s+return prayerActivityConfiguration\(\)\.supplementalActivityFamilies\(\[\.small\]\)\s+\} else \{\s+return prayerActivityConfiguration\(\)/,
    );
    expect(read('ios/MihrabLiveActivity/MihrabLiveActivityBundle.swift').match(/PrayerLiveActivityWidget\(\)/g)).toHaveLength(1);
  });

  it('says which prayer, its time and how long, and nothing else', () => {
    const small = activity.slice(activity.indexOf('private struct SmallLiveActivityView'));
    const body = small.slice(0, small.indexOf('\n}\n'));
    expect(body).toContain('Text(aim.label)');
    expect(body).toContain('Text(aim.timeText)');
    expect(body).toContain('CountdownText(');
    expect(body).not.toMatch(/PrayerStrip|PrayerProgressBar|Button\(/);
    // The system's own colours in a car; the accent for the countdown alone.
    expect(body).toContain('.foregroundStyle(.primary)');
    expect(body).toContain('.foregroundStyle(.secondary)');
  });

  it('is drawn by family: the tile where the system asks for small, the card everywhere else', () => {
    expect(activity).toMatch(/switch family \{\s+case \.small: SmallLiveActivityView\(state: state\)\s+default: LockScreenLiveActivityView\(state: state\)/);
  });
});

describe('who is signed with the entitlement', () => {
  it('the app is, since Apple granted it, and its extensions and the Mac are not', () => {
    expect(read('ios/PrayerApp/PrayerApp.entitlements')).toContain('<key>com.apple.developer.carplay-audio</key>\n\t<true/>');
    for (const f of [
      'ios/PrayerWidgetExtension/PrayerWidgetExtension.entitlements',
      'ios/MihrabLiveActivity/MihrabLiveActivity.entitlements',
      // The Mac is signed by hand with these, and a restricted entitlement
      // no Mac profile backs stops the app from launching (2.11.0's kind).
      'ios/PrayerApp/Catalyst.entitlements',
      'ios/PrayerApp/Catalyst-keychain.entitlements',
      'ios/PrayerWidgetExtension/CatalystExtension.entitlements',
    ]) {
      expect(read(f)).not.toContain('carplay');
    }
  });

  it('every build of the app is signed with the one file: the Simulator has none of its own any more', () => {
    expect(pbx).not.toContain('PrayerApp-CarPlay.entitlements');
    expect(pbx).not.toContain('CODE_SIGN_ENTITLEMENTS[sdk=');
    expect(pbx.match(/CODE_SIGN_ENTITLEMENTS = PrayerApp\/PrayerApp\.entitlements;/g)).toHaveLength(2);
  });
});

describe('the scenes', () => {
  const manifest = (key: string) => {
    const at = plist.indexOf(`<key>${key}</key>`);
    expect(at).toBeGreaterThan(-1);
    return plist.slice(at, plist.indexOf('</dict>\n\t</dict>', at));
  };

  it('the iPad and the Mac keep one window and no car', () => {
    const everywhere = manifest('UIApplicationSceneManifest');
    expect(everywhere).toMatch(/UIApplicationSupportsMultipleScenes<\/key>\s+<false\/>/);
    expect(everywhere).not.toContain('CPTemplateApplicationScene');
  });

  it('the iPhone has the same window scene, and the car’s beside it', () => {
    const iphone = manifest('UIApplicationSceneManifest~iphone');
    expect(iphone).toMatch(/UIApplicationSupportsMultipleScenes<\/key>\s+<true\/>/);
    expect(iphone).toContain('<string>$(PRODUCT_MODULE_NAME).SceneDelegate</string>');
    expect(iphone).toMatch(
      /CPTemplateApplicationSceneSessionRoleApplication<\/key>[\s\S]*<string>CPTemplateApplicationScene<\/string>[\s\S]*<string>\$\(PRODUCT_MODULE_NAME\)\.CarPlaySceneDelegate<\/string>/,
    );
  });

  it('nothing of CarPlay is built for the Mac', () => {
    expect(scene).toMatch(/^#if canImport\(CarPlay\) && !targetEnvironment\(macCatalyst\)$/m);
    expect(store).not.toMatch(/^import CarPlay$/m);
    expect(read('ios/PrayerApp/MihrabTurbo.h')).toMatch(/#if __has_include\(<CarPlay\/CarPlay\.h>\) && !TARGET_OS_MACCATALYST\s+#import <CarPlay\/CarPlay\.h>/);
  });

  it('the project has the car’s three files in the app', () => {
    for (const f of ['MihrabCarPlay.swift', 'MihrabCarPlay.mm', 'CarPlaySceneDelegate.swift']) {
      expect(pbx).toContain(`${f} in Sources`);
    }
  });
});

describe('the car’s screens', () => {
  it('are drawn from what JavaScript last wrote, kept for a car that comes first', () => {
    expect(store).toContain('UserDefaults.standard.set(kept, forKey: CarPlayStore.treeKey)');
    expect(store).toMatch(/private init\(\) \{\s+tree = CarPlayStore\.read\(CarPlayStore\.treeKey\)\s+live = CarPlayStore\.read\(CarPlayStore\.liveKey\)/);
    // The same version of the documents as src/car/carCatalogue.ts writes.
    expect(store).toContain('private static let version = 2');
    expect(read('src/car/carCatalogue.ts')).toMatch(/return \{\s+v: 2,\s+tabs,/);
  });

  it('send no more rows or sections than the car says it will draw', () => {
    expect(scene).toContain('if count >= CPListTemplate.maximumItemCount { break }');
    expect(scene).toContain('if out.count >= CPListTemplate.maximumSectionCount { break }');
    expect(scene).toContain('tabs.prefix(CPTabBarTemplate.maximumTabCount)');
  });

  it('refill the lists in place when the same tabs have other rows', () => {
    expect(scene).toMatch(/if tabBar != nil, !ids\.isEmpty, ids == tabIds \{\s+for \(id, list\) in lists \{ list\.updateSections\(sections\(id\)\) \}\s+return/);
  });

  it('a row asks the app, and plays nothing itself; a request with nobody listening waits and starts the engine', () => {
    expect(scene).toContain('CarPlayStore.shared.request(["action": "playId", "mediaId": id])');
    expect(scene).not.toMatch(/AVPlayer|MPMusicPlayer|\.play\(\)/);
    expect(store).toMatch(/if let listener \{\s+listener\(body\)\s+\} else \{\s+pending\.append\(body\)\s+needsEngine\?\(\)/);
    expect(read('ios/PrayerApp/AppDelegate.swift')).toMatch(/CarPlayStore\.shared\.needsEngine = \{ \[weak self\] in\s+self\?\.startEngineForCar\(\)/);
  });

  it('the playing screen has the Tilawah widget’s four controls', () => {
    for (const control of ['prevAyah', 'shuffle', 'speed', 'nextAyah']) {
      expect(scene).toContain(`self?.control("${control}")`);
    }
    const task = read('src/widget/tilawahWidgetTask.ts');
    for (const control of ['prevAyah', 'shuffle', 'speed', 'nextAyah']) expect(task).toContain(`case '${control}':`);
  });
});

describe('what the car asks, done by the app', () => {
  const native = {
    setCatalogue: jest.fn(async () => {}),
    setError: jest.fn(async () => {}),
    setShuffle: jest.fn(async () => {}),
    takePending: jest.fn(async () => [] as object[]),
    finished: jest.fn(async () => {}),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  };
  const was = Platform.OS;

  function load() {
    const car = { play: jest.fn(async () => {}), control: jest.fn(async () => {}) };
    let out: { start: () => void; handle: (r: object) => Promise<void> } | undefined;
    jest.isolateModules(() => {
      jest.doMock('../src/car/carPlaybackTask', () => ({ carPlaybackTask: car.play }));
      jest.doMock('../src/widget/tilawahWidgetTask', () => ({ tilawahWidgetTask: car.control }));
      const m = require('../src/car/carPlay');
      out = { start: m.startCarPlay, handle: m.handleCarPlayRequest };
    });
    return { ...out!, car };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as { OS: string }).OS = 'ios';
    (NativeModules as Record<string, unknown>).MihrabCarPlay = native;
  });
  afterEach(() => {
    (Platform as { OS: string }).OS = was;
    delete (NativeModules as Record<string, unknown>).MihrabCarPlay;
    jest.dontMock('../src/car/carPlaybackTask');
    jest.dontMock('../src/widget/tilawahWidgetTask');
  });

  it('a row goes to the car’s task, a button to the widget’s', async () => {
    const { handle, car } = load();
    await handle({ action: 'playId', mediaId: 's:18' });
    expect(car.play).toHaveBeenCalledWith({ action: 'playId', mediaId: 's:18' });
    await handle({ action: 'control', control: 'nextAyah' });
    expect(car.control).toHaveBeenCalledWith({ action: 'nextAyah' });
    expect(car.play).toHaveBeenCalledTimes(1);
  });

  it('one at a time, in the order asked, and one that fails does not stop the next', async () => {
    const { handle, car } = load();
    const order: string[] = [];
    car.play.mockImplementationOnce(async () => {
      await new Promise<void>(r => setTimeout(r, 5));
      order.push('first');
      throw new Error('could not');
    });
    car.play.mockImplementationOnce(async () => {
      order.push('second');
    });
    void handle({ action: 'playId', mediaId: 's:1' });
    await handle({ action: 'playId', mediaId: 's:2' });
    expect(order).toEqual(['first', 'second']);
  });

  it('tells the Tilawah widget’s button that it is done, and the car’s nothing', async () => {
    const { handle } = load();
    const turn = () => new Promise<void>(r => setImmediate(r));
    await handle({ action: 'control', control: 'play' });
    await turn();
    expect(native.finished).not.toHaveBeenCalled();
    await handle({ action: 'control', control: 'play', id: 'tap-1' });
    await turn();
    expect(native.finished).toHaveBeenCalledWith('tap-1');
  });

  it('takes what the car asked before it was listening, and says whether surahs are shuffled', async () => {
    native.takePending.mockResolvedValueOnce([{ action: 'playId', mediaId: 's:36' }]);
    const { start, car } = load();
    start();
    await new Promise<void>(r => setImmediate(r));
    await new Promise<void>(r => setImmediate(r));
    expect(native.addListener).toHaveBeenCalledWith('MihrabCarPlayRequest');
    expect(car.play).toHaveBeenCalledWith({ action: 'playId', mediaId: 's:36' });
    expect(native.setShuffle).toHaveBeenCalledTimes(1);
    start();
    expect(native.takePending).toHaveBeenCalledTimes(1);
  });

  it('does nothing where there is no CarPlay', () => {
    (Platform as { OS: string }).OS = 'android';
    const { start } = load();
    start();
    expect(native.takePending).not.toHaveBeenCalled();
  });

  it('is started with the app, beside the catalogue it draws from', () => {
    expect(read('index.js')).toMatch(/afterLaunch\(startCarCatalogueSync\);[\s\S]{0,220}startCarPlay\(\);/);
    const catalogue = read('src/car/carCatalogue.ts');
    expect(catalogue).toContain("if (Platform.OS === 'ios') {\n    await MihrabCarPlay.setCatalogue(doc);");
    expect(read('src/car/carPlaybackTask.ts')).toContain("if (Platform.OS === 'ios') await MihrabCarPlay.setError(message);");
  });
});
