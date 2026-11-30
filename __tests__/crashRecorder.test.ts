/**
 * The app's own note of a fatal error (src/crash/crashRecorder.ts).
 *
 * Play shows a JavaScript crash without its message, so the app writes the
 * error down on the phone as it passes through React Native's exception
 * handler, and the next launch offers to email it. These hold the three
 * things that would make that silently useless: React Native moving the
 * door the recorder stands at, the note not being finished before the
 * process dies, and anything of the person's getting into it.
 */
import { readFileSync } from 'fs';
import path from 'path';

const RN = path.join(__dirname, '..', 'node_modules', 'react-native');

let mockFast: Map<string, string>;
function withMmkv(): void {
  mockFast = new Map();
  jest.doMock('react-native-mmkv', () => ({
    MMKV: class {
      getString(k: string) {
        return mockFast.get(k);
      }
      set(k: string, v: string) {
        mockFast.set(k, v);
      }
      delete(k: string) {
        mockFast.delete(k);
      }
    },
  }));
}

type Recorder = typeof import('../src/crash/crashRecorder');
type Manager = { handleException: (e: unknown, fatal: boolean) => void };

/** A fresh recorder over a fresh React Native, with the native report stubbed. */
function fresh(): { recorder: Recorder; manager: Manager; passedOn: jest.Mock } {
  const passedOn = jest.fn();
  const manager = require('react-native/Libraries/Core/ExceptionsManager').default as Manager;
  manager.handleException = passedOn;
  const recorder = require('../src/crash/crashRecorder') as Recorder;
  recorder._resetCrashRecorderForTests();
  recorder.installCrashRecorder(true);
  return { recorder, manager, passedOn };
}

beforeEach(() => {
  jest.resetModules();
  // As under Jest everywhere else: no MMKV, until a test brings one (`withMmkv`).
  jest.doMock('react-native-mmkv', () => ({
    MMKV: class {
      constructor() {
        throw new Error('react-native-mmkv is not available under Jest');
      }
    },
  }));
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('React Native still has the door where the recorder stands', () => {
  it('a render error with no boundary goes to ExceptionsManager.handleException, fatal', () => {
    const source = readFileSync(path.join(RN, 'src/private/renderer/errorhandling/ErrorHandlers.js'), 'utf8');
    expect(source).toMatch(/onUncaughtError[\s\S]*?ExceptionsManager\.handleException\(error, true\)/);
  });

  it('every other error goes there through ErrorUtils', () => {
    const source = readFileSync(path.join(RN, 'Libraries/Core/setUpErrorHandling.js'), 'utf8');
    expect(source).toMatch(/ExceptionsManager\.handleException\(e, isFatal\)/);
    expect(source).toMatch(/ErrorUtils\.setGlobalHandler\(handleError\)/);
  });

  it('and a fatal one is what Android throws as JavascriptException', () => {
    const source = readFileSync(
      path.join(RN, 'ReactAndroid/src/main/java/com/facebook/react/modules/core/ExceptionsManagerModule.kt'),
      'utf8',
    );
    expect(source).toMatch(/if \(isFatal\) \{\s*val ex = JavascriptException\(/);
  });

  it('the module hands over an object whose method can be replaced', () => {
    const manager = require('react-native/Libraries/Core/ExceptionsManager').default;
    expect(typeof manager.handleException).toBe('function');
    expect(Object.isFrozen(manager)).toBe(false);
  });
});

describe('a fatal error is written down, and the crash goes on', () => {
  it('is on the phone by the time the handler returns (MMKV), and is passed on', () => {
    withMmkv();
    const { recorder, manager, passedOn } = fresh();
    const error = new TypeError("Cannot read property 'match' of undefined");
    manager.handleException(error, true);
    // Synchronously: nothing awaited between the throw and this line.
    const kept = JSON.parse(mockFast.get(recorder.JS_CRASH_KEY) as string);
    expect(kept.name).toBe('TypeError');
    expect(kept.message).toBe("Cannot read property 'match' of undefined");
    expect(kept.stack).toContain('crashRecorder.test');
    expect(passedOn).toHaveBeenCalledWith(error, true);
  });

  it('an error that is not fatal is passed on and not kept', async () => {
    withMmkv();
    const { recorder, manager, passedOn } = fresh();
    manager.handleException(new Error('a warning'), false);
    expect(passedOn).toHaveBeenCalledTimes(1);
    expect(await recorder.readJsCrash()).toBeNull();
  });

  it('keeps the component stack React put on a render error', async () => {
    withMmkv();
    const { recorder, manager } = fresh();
    const error = Object.assign(new Error('render'), { componentStack: '\n    at MonthTable\n    at MonthTimesScreen' });
    manager.handleException(error, true);
    expect((await recorder.readJsCrash())?.componentStack).toBe('at MonthTable\n    at MonthTimesScreen');
  });

  it('the same error seen at both doors is one note', () => {
    withMmkv();
    const { recorder, manager } = fresh();
    const set = jest.spyOn(mockFast, 'set');
    const error = new Error('once');
    manager.handleException(error, true);
    manager.handleException(error, true);
    expect(set.mock.calls.filter(c => c[0] === recorder.JS_CRASH_KEY)).toHaveLength(1);
  });

  it('something thrown that is not an Error is still described', async () => {
    withMmkv();
    const { recorder, manager } = fresh();
    manager.handleException('just a string', true);
    const kept = await recorder.readJsCrash();
    expect(kept?.message).toBe('just a string');
    expect(kept?.name).toBe('string');
  });

  it('a store that throws does not stop the crash being passed on', () => {
    jest.doMock('react-native-mmkv', () => ({
      MMKV: class {
        set() {
          throw new Error('disk full');
        }
        getString() {
          return undefined;
        }
        delete() {}
      },
    }));
    const { manager, passedOn } = fresh();
    expect(() => manager.handleException(new Error('boom'), true)).not.toThrow();
    expect(passedOn).toHaveBeenCalledTimes(1);
  });

  it('with no MMKV it goes to AsyncStorage, best effort', async () => {
    const { recorder, manager } = fresh();
    manager.handleException(new Error('on the web'), true);
    await new Promise(resolve => setImmediate(resolve));
    expect((await recorder.readJsCrash())?.message).toBe('on the web');
    await recorder.clearJsCrash();
    expect(await recorder.readJsCrash()).toBeNull();
  });

  it('does nothing in a development build unless told to', () => {
    withMmkv();
    const manager = require('react-native/Libraries/Core/ExceptionsManager').default as Manager;
    const original = (manager.handleException = jest.fn());
    const recorder = require('../src/crash/crashRecorder') as Recorder;
    recorder._resetCrashRecorderForTests();
    recorder.installCrashRecorder();
    expect(manager.handleException).toBe(original);
  });
});

describe('what the note carries beside the error', () => {
  it('the screen, from the navigation state, and the way there', async () => {
    withMmkv();
    const { recorder, manager } = fresh();
    recorder.noteCrashRoute({ index: 0, routes: [{ name: 'Home', state: { index: 1, routes: [{ name: 'TodayTab' }, { name: 'QuranTab' }] } }] });
    recorder.noteCrashRoute({
      index: 1,
      routes: [{ name: 'Home' }, { name: 'QuranSurah', params: { surahNumber: 67, initialPage: 562, note: 'x'.repeat(40) } }],
    });
    console.warn('mushafFonts: page 568', new TypeError('Network request failed'));
    manager.handleException(new Error('boom'), true);
    const kept = await recorder.readJsCrash();
    expect(kept?.context.screen).toBe('QuranSurah {surahNumber: 67, initialPage: 562}');
    expect(kept?.trail.map(l => l.replace(/^\+[\d.]+s /, ''))).toEqual([
      'screen QuranTab',
      'screen QuranSurah {surahNumber: 67, initialPage: 562}',
      'warn: mushafFonts: page 568 TypeError: Network request failed',
    ]);
  });

  it('never a coordinate: numbers that look like one are taken out of every free-form line', async () => {
    withMmkv();
    const { recorder, manager } = fresh();
    console.warn('reverse geocode failed for', { lat: 59.329323, lng: 18.068581 });
    recorder.setCrashContext('note', 'at -6.2088, 106.8456');
    manager.handleException(new Error('no times for 59.3293,18.0686 on 2026-11-30 at 17:58'), true);
    const raw = mockFast.get(recorder.JS_CRASH_KEY) as string;
    expect(raw).not.toMatch(/59\.3|18\.06|6\.2088|106\.84/);
    // A date and a clock time are not coordinates.
    expect(raw).toContain('2026-11-30 at 17:58');
  });

  it('the trail is the last forty lines, each cut short', async () => {
    withMmkv();
    const { recorder, manager } = fresh();
    for (let i = 0; i < 60; i++) recorder.noteCrashTrail(`step ${i} ${'x'.repeat(400)}`);
    manager.handleException(new Error('boom'), true);
    const kept = await recorder.readJsCrash();
    expect(kept?.trail).toHaveLength(40);
    expect(kept?.trail[0]).toContain('step 20 ');
    expect(Math.max(...(kept?.trail ?? []).map(l => l.length))).toBeLessThan(260);
  });

  it('a very long stack is cut, not dropped', () => {
    const { recorder } = fresh();
    const error = new Error('deep');
    error.stack = 'at f (index.android.bundle:1:1)\n'.repeat(2000);
    const kept = recorder.crashFrom(error);
    expect(kept.stack.length).toBeLessThan(8200);
    expect(kept.stack).toMatch(/more characters\)$/);
  });
});

describe('a crash at launch is offered before the app is drawn — once', () => {
  it('only when the run was moments old, and only the first time it is asked', () => {
    withMmkv();
    const { recorder, manager } = fresh();
    manager.handleException(new Error('at launch'), true);
    expect(recorder.takeLaunchCrash()?.message).toBe('at launch');
    expect(recorder.takeLaunchCrash()).toBeNull();
  });

  it('not for a crash later in a run, which the ordinary offer handles', () => {
    withMmkv();
    const { recorder } = fresh();
    const late = { ...recorder.crashFrom(new Error('later')), uptimeMs: recorder.LAUNCH_CRASH_MS + 1 };
    mockFast.set(recorder.JS_CRASH_KEY, JSON.stringify(late));
    expect(recorder.takeLaunchCrash()).toBeNull();
  });

  it('not for a note two weeks old, nor where there is no MMKV to ask without waiting', () => {
    withMmkv();
    const { recorder } = fresh();
    const old = { ...recorder.crashFrom(new Error('old'), Date.now() - recorder.CRASH_KEEP_MS - 1), uptimeMs: 100 };
    mockFast.set(recorder.JS_CRASH_KEY, JSON.stringify(old));
    expect(recorder.takeLaunchCrash()).toBeNull();
    jest.resetModules();
    const plain = require('../src/crash/crashRecorder') as Recorder;
    expect(plain.takeLaunchCrash()).toBeNull();
  });
});

describe('where it is installed', () => {
  const root = path.join(__dirname, '..');
  it('early in index.js — after the launch clock and the UI font, before anything else that can throw while being evaluated', () => {
    const imports = readFileSync(path.join(root, 'index.js'), 'utf8').match(/^import .*$/gm) ?? [];
    expect(imports[0]).toContain('./src/boot/bootTimeline');
    expect(imports[1]).toContain('./src/theme/androidUiFont');
    expect(imports[2]).toBe("import './src/crash/install';");
  });

  it('Android: straight after the kept screen starts decoding, before anything else of ours, handing on to the handler before it', () => {
    const app = readFileSync(path.join(root, 'android/app/src/main/java/com/prayer_times/MainApplication.kt'), 'utf8');
    expect(app).toMatch(/LaunchSnapshot\.preload\(this\)\n(\s*\/\/.*\n)*\s*CrashRecorder\.install\(this\)/);
    // And never in the PDF library's isolated process, which may not read a preference.
    expect(app.indexOf('isIsolated()) return')).toBeLessThan(app.indexOf('CrashRecorder.install(this)'));
    const kt = readFileSync(path.join(root, 'android/app/src/main/java/com/prayer_times/CrashRecorder.kt'), 'utf8');
    expect(kt).toMatch(/val previous = Thread\.getDefaultUncaughtExceptionHandler\(\)/);
    expect(kt).toMatch(/previous\.uncaughtException\(thread, error\)/);
    // Nothing in it reaches the network.
    expect(kt).not.toMatch(/java\.net|okhttp|HttpURLConnection|Socket/);
  });
});
