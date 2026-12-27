/**
 * What must not be loaded, or asked of the phone, before the first screen
 * (docs/first-frame-plan.md §4.10). Metro defers a named import to its first
 * use and not a default one, so a library slips back in with one ordinary
 * line; each of these was found by a trace, weeks after it had.
 */
import fs from 'fs';
import path from 'path';
import { afterFirstPaint, expectWindow, markFirstPaint, startAfterFirstPaint, whenNotLaunching, _resetFirstPaintForTests } from '../src/boot/firstPaint';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');

it('the file library does not ask for every storage folder as it loads', () => {
  const lib = read('node_modules/react-native-blob-util/fs.js');
  expect(lib).toContain('(constants ??= ReactNativeBlobUtil.getConstants())[name]');
  expect(lib).not.toMatch(/^const constants = /m);
});

it.each(['src/hooks/usePrayerDay.ts', 'src/quran/quranDownloadResume.ts', 'src/quran/tajweedAutoDownload.ts'])('%s asks for NetInfo when it needs it', f => {
  expect(read(f)).not.toMatch(/^import (?!type).*@react-native-community\/netinfo/m);
});

it('an outline of a country is read when a point may be in it', () => {
  expect(read('src/utils/norwayRegion.ts')).not.toMatch(/^import .*norwayShape/m);
});

it('the timeline is the first thing the bundle runs', () => {
  const first = read('index.js').split('\n').find(l => l.startsWith('import'));
  expect(first).toBe("import './src/boot/bootTimeline';");
});

it('Android: the faces are registered by the end of onCreate, beside the libraries', () => {
  const app = read('android/app/src/main/java/com/prayer_times/MainApplication.kt');
  const at = (s: string) => app.indexOf(s);
  expect(at('Thread({ registerBundledFonts() }')).toBeGreaterThan(0);
  expect(at('Thread({ registerBundledFonts() }')).toBeLessThan(at('libraries.get()'));
  expect(at('faces.join()')).toBeGreaterThan(at('reactHost.start()'));
  expect(at('faces.join()')).toBeLessThan(at('BootTimes.app(appStart'));
});

it("Android: React Native's libraries load beside our own first steps, and are there before anything uses them", () => {
  const app = read('android/app/src/main/java/com/prayer_times/MainApplication.kt');
  const at = (s: string) => app.indexOf(s);
  const load = at('FutureTask { loadReactNative(this) }');
  expect(load).toBeGreaterThan(at('CrashRecorder.install(this)'));
  expect(load).toBeLessThan(at('LaunchSnapshot.preload(this)'));
  expect(at('swapLeftAndRightInRTL(this, false)')).toBeLessThan(at('reactHost.start()'));
  expect(at('AlertEventGate.install(this)')).toBeLessThan(at('reactHost.start()'));
  expect(at('libraries.get()')).toBeLessThan(at('reactHost.start()'));
});

it("the surahs' names do not bring the file library with them", () => {
  expect(read('src/quran/quran.ts')).not.toMatch(/^import (?!type).*react-native-blob-util/m);
});

it('what no first screen shows starts after it', () => {
  const index = read('index.js');
  expect(index).toContain('afterLaunch(startTilawahWidgetSync)');
  expect(index).toContain('afterLaunch(startCarCatalogueSync)');
  expect(index.indexOf('expectWindow()')).toBeLessThan(index.indexOf('afterLaunch('));
});

describe('work that is nobody’s first screen', () => {
  beforeEach(() => _resetFirstPaintForTests());
  const settled = async (p: Promise<void>) => {
    let done = false;
    void p.then(() => {
      done = true;
    });
    for (let i = 0; i < 5; i++) await Promise.resolve();
    return done;
  };

  it('goes at once in a process with no window (a widget, a car)', async () => {
    expect(await settled(whenNotLaunching())).toBe(true);
  });

  it('waits for the first paint when a window is on its way', async () => {
    expectWindow();
    const wait = whenNotLaunching();
    expect(await settled(wait)).toBe(false);
    markFirstPaint();
    expect(await settled(wait)).toBe(true);
    expect(await settled(whenNotLaunching())).toBe(true);
  });
});

describe('a watch that starts after the first paint', () => {
  beforeEach(() => _resetFirstPaintForTests());

  it('starts then, once, and is stopped', async () => {
    const stop = jest.fn();
    const start = jest.fn(() => stop);
    const end = startAfterFirstPaint(start);
    expect(start).not.toHaveBeenCalled();
    markFirstPaint();
    await afterFirstPaint();
    expect(start).toHaveBeenCalledTimes(1);
    end();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('never starts when it is stopped before', async () => {
    const start = jest.fn(() => () => undefined);
    startAfterFirstPaint(start)();
    markFirstPaint();
    await afterFirstPaint();
    expect(start).not.toHaveBeenCalled();
  });
});
