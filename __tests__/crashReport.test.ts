/**
 * The crash report as an email (src/crash/crashReport.ts): what is in it,
 * what is never in it, and that it goes to the project's address by the
 * person's own hand.
 */
import { MIHRAB_CONTACT } from '../src/config/links';
import {
  crashHeadline,
  crashReportMailUrl,
  crashReportText,
  isLaunchCrash,
  type CrashEnv,
  type ExitRecord,
  type NativeCrash,
  type PendingCrash,
} from '../src/crash/crashReport';
import type { JsCrash } from '../src/crash/crashRecorder';
import { CRASH_SETTINGS_KEYS, crashSettingsSummary } from '../src/crash/settingsSummary';
import { DEFAULT_SETTINGS } from '../src/settings/types';

const AT = Date.UTC(2026, 10, 30, 9, 12, 3);

const env: CrashEnv = {
  version: '2.41.0 (304)',
  channel: 'play',
  os: 'android',
  osVersion: '16 (SDK 36)',
  device: 'Xiaomi 24117RN76O',
  language: 'id',
  zone: 'Asia/Jakarta',
};

const js = (over: Partial<JsCrash> = {}): JsCrash => ({
  v: 1,
  at: AT,
  uptimeMs: 42_300,
  version: '2.41.0 (304)',
  name: 'TypeError',
  message: "Cannot read property 'match' of undefined",
  stack: 'TypeError: Cannot read property…\n    at extractClock (address at index.android.bundle:1:1482910)',
  componentStack: 'at MonthTable\n    at MonthTimesScreen',
  cause: '',
  context: { screen: 'MonthTimes', appState: 'active', settings: 'language=id dataProvider=kemenag' },
  trail: ['+40.1s screen MonthTimes', '+42.2s warn: month: no rows for 12'],
  ...over,
});

const native = (over: Partial<NativeCrash> = {}): NativeCrash => ({
  at: AT + 400,
  thread: 'mqt_v_native',
  process: 'com.prayer_times',
  version: '2.41.0 (304)',
  type: 'com.facebook.react.common.JavascriptException',
  trace: 'com.facebook.react.common.JavascriptException: TypeError…\n\tat com.facebook.react.modules.core.ExceptionsManagerModule.reportException',
  ...over,
});

const exit = (over: Partial<ExitRecord> = {}): ExitRecord => ({
  at: AT + 900,
  reason: 'crash',
  description: 'crash',
  process: 'com.prayer_times',
  importance: 100,
  status: 0,
  pssKb: 0,
  rssKb: 204_800,
  ...over,
});

const pending = (over: Partial<PendingCrash> = {}): PendingCrash => ({ js: js(), native: null, exits: [], at: AT, offered: false, ...over });

const PROMPT = 'Apa yang sedang Anda lakukan saat aplikasi tertutup? (opsional)';

describe('the report', () => {
  it('opens with the person’s line, then says which build on which phone, then the error and its stack', () => {
    const { subject, body } = crashReportText(pending(), env, PROMPT);
    const lines = body.split('\n');
    expect(lines[0]).toBe(PROMPT);
    expect(body).toContain('App: 2.41.0 (304) play');
    expect(body).toContain('System: android 16 (SDK 36) · Xiaomi 24117RN76O');
    expect(body).toContain('Language: id · Zone: Asia/Jakarta');
    expect(body).toContain('When: 2026-11-30T09:12:03.000Z');
    expect(body).toContain('Run: 42.3 s after start · active');
    expect(body).toContain('Screen: MonthTimes');
    expect(body).toContain("Error: TypeError: Cannot read property 'match' of undefined");
    expect(body).toContain('index.android.bundle:1:1482910');
    expect(body).toContain('Components:\nat MonthTable');
    expect(body).toContain('Settings: language=id dataProvider=kemenag');
    expect(body).toContain('Before it:\n+40.1s screen MonthTimes');
    // What finds the line comes before what explains the day.
    expect(body.indexOf('Stack:')).toBeLessThan(body.indexOf('Settings:'));
    expect(subject).toBe("Mihrab crash 2.41.0 android: TypeError: Cannot read property 'match' of undefined");
  });

  it('names the build that crashed when the app has been updated since', () => {
    const { body, subject } = crashReportText(pending({ js: js({ version: '2.40.0 (303)' }) }), env, PROMPT);
    expect(body).toContain('App: 2.40.0 (303) play (now 2.41.0 (304))');
    expect(subject).toContain('Mihrab crash 2.40.0 ');
  });

  it('the JavaScript error as Android rethrew it is not told twice, nor is the system’s record of it', () => {
    const { body } = crashReportText(pending({ native: native(), exits: [exit()] }), env, PROMPT);
    expect(body).not.toContain('Native crash');
    expect(body).not.toContain('System record');
  });

  it('a native crash stands on its own: no JavaScript error needed', () => {
    const crash = pending({
      js: null,
      native: native({
        type: 'android.app.ForegroundServiceStartNotAllowedException',
        thread: 'main',
        trace: 'android.app.ForegroundServiceStartNotAllowedException: startForegroundService() not allowed\n\tat com.doublesymmetry.trackplayer.service.MusicService.onStartCommand',
      }),
      at: AT + 400,
    });
    const { body, subject } = crashReportText(crash, env, PROMPT);
    expect(body).toContain('Native crash at 2026-11-30T09:12:03.400Z, thread main, process com.prayer_times:');
    expect(body).toContain('MusicService.onStartCommand');
    expect(subject).toContain('ForegroundServiceStartNotAllowedException');
    expect(isLaunchCrash(crash)).toBe(false);
  });

  it('a native crash after an older JavaScript error leads, and the older one says when it was', () => {
    const later = AT + 3 * 3_600_000;
    const crash = pending({
      js: js({ uptimeMs: 900 }),
      native: native({ at: later, type: 'java.lang.IllegalStateException', thread: 'main', trace: 'java.lang.IllegalStateException: no view at 59.329323\n\tat app.notifee.core.c.a' }),
      at: later,
    });
    const { body, subject } = crashReportText(crash, env, PROMPT);
    expect(body.indexOf('Native crash at')).toBeLessThan(body.indexOf('Earlier, a JavaScript error at 2026-11-30T09:12:03.000Z:'));
    expect(subject).toContain('IllegalStateException');
    // The older error was at launch; this crash was not.
    expect(isLaunchCrash(crash)).toBe(false);
    expect(body).not.toContain('59.329323');
  });

  it('what only the system saw — a freeze, a crash in native code — is there with its trace', () => {
    const crash = pending({
      js: null,
      exits: [
        exit({ reason: 'not responding', description: 'user request after error: Input dispatching timed out', trace: '"main" prio=5 tid=1 Blocked\n  at com.prayer_times.X.y' }),
        exit({ at: AT + 5000, reason: 'native crash', description: 'crash', status: 11 }),
      ],
      at: AT + 5000,
    });
    const { body } = crashReportText(crash, env, PROMPT);
    expect(body).toContain('System record at 2026-11-30T09:12:03.900Z: not responding — user request after error: Input dispatching timed out');
    expect(body).toContain('"main" prio=5 tid=1 Blocked');
    expect(body).toContain('native crash — crash (process com.prayer_times, importance 100, status 11, rss 200 MB)');
    expect(crashHeadline(crash)).toBe('native crash — crash');
  });

  it('is cut to what a mail app will take, from the end', () => {
    const long = js({ trail: Array.from({ length: 40 }, (_, i) => `+${i}s ${'x'.repeat(230)}`), stack: 'at f (index.android.bundle:1:1)\n'.repeat(250) });
    const { body } = crashReportText(pending({ js: long, native: native({ type: 'java.lang.IllegalStateException', trace: 'y'.repeat(9000) }) }), env, PROMPT);
    expect(body.length).toBeLessThanOrEqual(14_000 + 12);
    expect(body).toContain('Error: TypeError');
    expect(body).toMatch(/… \(cut\)$/);
  });

  it('a crash moments into a run is a crash at launch', () => {
    expect(isLaunchCrash(pending({ js: js({ uptimeMs: 1800 }) }))).toBe(true);
    expect(isLaunchCrash(pending())).toBe(false);
  });
});

describe('where it goes', () => {
  it('to the project’s address, as a draft in the person’s own mail app', () => {
    const url = crashReportMailUrl({ subject: 'Mihrab crash: a & b', body: 'line one\nline two?' });
    expect(url.startsWith(`mailto:${MIHRAB_CONTACT}?subject=`)).toBe(true);
    expect(url).toContain('subject=Mihrab%20crash%3A%20a%20%26%20b');
    expect(url).toContain('body=line%20one%0Aline%20two%3F');
  });

  it('and nothing in the feature can send anything by itself', () => {
    const { readFileSync, readdirSync } = require('fs');
    const path = require('path');
    const dir = path.join(__dirname, '..', 'src', 'crash');
    for (const file of readdirSync(dir) as string[]) {
      const source = readFileSync(path.join(dir, file), 'utf8') as string;
      expect(`${file}: ${/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(source)}`).toBe(`${file}: false`);
    }
  });
});

describe('the settings a report names', () => {
  it('are a list, and nothing of a place, a label or a colour is on it', () => {
    for (const key of CRASH_SETTINGS_KEYS) {
      expect(key).not.toMatch(/Latitude$|Longitude$|label|preset|hex|color|colour|name/i);
    }
    const summary = crashSettingsSummary({
      ...DEFAULT_SETTINGS,
      manualLatitude: 59.329323,
      manualLongitude: 18.068581,
      manualLocationLabel: 'Stockholm',
      autoLocationLabel: 'Södermalm',
      lastFetchedLatitude: 59.3,
      lastFetchedLongitude: 18.07,
      locationPresets: [{ id: 'a', name: 'Hemma', latitude: 59.3, longitude: 18.07 }] as never,
    });
    expect(summary).not.toMatch(/59\.3|18\.0|Stockholm|Södermalm|Hemma/);
    expect(summary).toContain('savedPlaces=1');
    expect(summary).toMatch(/language=\w+/);
  });
});
