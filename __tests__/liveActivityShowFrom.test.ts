/**
 * "Show from": the Android Live Activity out of sight until shortly before
 * the next prayer.
 *
 * A setting is only real if it survives the whole chain — the stored value,
 * the row that changes it, the payload that carries it, and the Kotlin that
 * acts on it — so each link is held here, as liveActivityCardOptions.test.ts
 * does for the card's other settings.
 */
import { readFileSync } from 'fs';
import path from 'path';
import {
  LIVE_ACTIVITY_SHOW_BEFORE_OPTIONS,
  coerceLiveActivityShowBeforeMinutes,
} from '../src/settings/prePrayerReminder';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import { readWidgetContractLiveActivityAndroid } from '../src/widget/contract.generated';
import { sourceOf } from '../jest/sourceOf';

const ROOT = path.join(__dirname, '..');
const read = (...p: string[]) => readFileSync(path.join(ROOT, ...p), 'utf8');
const KT = ['android', 'app', 'src', 'main', 'java', 'com', 'prayer_times'];

describe('the stored setting', () => {
  it('is off by default: the card all day, as it has always been', () => {
    expect(DEFAULT_SETTINGS.liveActivityShowBeforeMinutes).toBe(0);
  });

  it('keeps only the offered values; anything else is all day', () => {
    for (const v of LIVE_ACTIVITY_SHOW_BEFORE_OPTIONS) {
      expect(coerceLiveActivityShowBeforeMinutes(v)).toBe(v);
    }
    for (const v of [7, -15, NaN, '30', null, undefined, 10_000]) {
      expect(coerceLiveActivityShowBeforeMinutes(v)).toBe(0);
    }
    expect(read('src', 'settings', 'storage.ts')).toMatch(
      /merged\.liveActivityShowBeforeMinutes = coerceLiveActivityShowBeforeMinutes\(/,
    );
  });
});

describe('the row in Settings', () => {
  const card = read('src', 'screens', 'settings', 'LiveActivityCard.tsx');
  const page = read('src', 'screens', 'settings', 'pages', 'WidgetsSettingsScreen.tsx');

  it('is on Android, and where Apple’s system can bring the card up by itself, with its picker on the page', () => {
    expect(card).toMatch(/laShowFromLabel/);
    expect(card).toMatch(/\(Platform\.OS === 'android' \|\| liveActivityCanWait\) && settings\.liveActivityEnabled \?[\s\S]*laShowFromLabel/);
    expect(page).toMatch(/<LiveActivityCard onOpenShowFromPicker=\{openShowFrom\} \/>/);
    expect(page).toMatch(/options=\{LIVE_ACTIVITY_SHOW_BEFORE_OPTIONS\}/);
    expect(page).toMatch(/updateSettings\(\{ liveActivityShowBeforeMinutes: minutes \}\)/);
  });

  it('re-pushes the card the moment it changes', () => {
    expect(sourceOf('src/screens/HomeScreen.tsx')).toMatch(/settings\.liveActivityShowBeforeMinutes,/);
  });
});

describe('the payload carries it', () => {
  it('from settings into the shared payload', () => {
    expect(read('src', 'notifications', 'liveActivity.ts')).toMatch(
      /showBeforeMinutes: Math\.max\(0, Math\.round\(s\.liveActivityShowBeforeMinutes \?\? 0\)\),/,
    );
    expect(read('src', 'liveActivity', 'liveActivityV2.ts')).toMatch(
      /showBeforeMinutes: android\?\.showBeforeMinutes \?\? 0,/,
    );
  });

  it('and a payload from before it reads as all day', () => {
    expect(readWidgetContractLiveActivityAndroid({})?.showBeforeMinutes).toBe(0);
    expect(readWidgetContractLiveActivityAndroid({ showBeforeMinutes: 45 })?.showBeforeMinutes).toBe(45);
  });

  it('into what the Android notification is built from', () => {
    expect(read(...KT, 'contract', 'LiveActivityV1.kt')).toMatch(
      /out\.put\("showBeforeMinutes", android\.showBeforeMinutes\)/,
    );
  });
});

describe('the Android service acts on it', () => {
  const module = read(...KT, 'MihrabLiveActivityModule.kt');
  const service = read(...KT, 'MihrabLiveActivityService.kt');

  it('works out when the window opens, and keeps the "Now" moment after a prayer', () => {
    expect(module).toMatch(/fun windowOpensAt\(p: JSONObject\): Long/);
    expect(module).toMatch(/return next - before \* 60_000L/);
    expect(module).toMatch(/now - prev in 0 until MihrabLiveActivityService\.ARRIVED_MS\) return false/);
  });

  it('does not come up before it — on start, on each tick, nor by the direct posts', () => {
    expect(service).toMatch(/if \(MihrabLiveActivityModule\.windowHides\(JSONObject\(payload\), System\.currentTimeMillis\(\)\)\) \{\s*sleepUntilWindow\(payload, startId\)/);
    expect(service).toMatch(/windowHides\(JSONObject\(currentPayload\), System\.currentTimeMillis\(\)\)\) \{\s*sleepUntilWindow\(currentPayload, null\)/);
    expect(module.match(/!windowHides\(/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('is not started out of the window, so nothing flashes up and down (13 Nov 2026)', () => {
    // A foreground service must post a notification, and Android raises its
    // channel to at least LOW: the placeholder was seen each time the app
    // sent a payload out of the window. The app and the restart receiver
    // now arm the window alarm without a start.
    const receiver = read(...KT, 'MihrabRestartReceiver.kt');
    expect(module).toMatch(/if \(windowHides\(p, System\.currentTimeMillis\(\)\)\) \{\s*MihrabLiveActivityService\.hideUntilWindow\(reactContext, payloadJson\)/);
    expect(receiver).toMatch(/if \(hides\) \{\s*MihrabLiveActivityService\.hideUntilWindow\(context, payload\)/);
    expect(service).toMatch(/fun hideUntilWindow\(context: Context, payload: String\)/);
    // A running card goes down with stopForeground, not by swapping in the placeholder.
    expect(service).toMatch(/if \(inForeground\) \{\s*runCatching \{ stopForeground\(Service\.STOP_FOREGROUND_REMOVE\) \}/);
    // A re-post after the clock moves checks the window too.
    expect(service).toMatch(/private fun repostNow\(\) \{[\s\S]*?windowHides[\s\S]*?sleepUntilWindow\(payload, null\)/);
  });

  it('sleeps on an exact alarm for the window, which onDestroy leaves armed', () => {
    expect(service).toMatch(/am\.setExactAndAllowWhileIdle\(AlarmManager\.RTC_WAKEUP, at, pi\)/);
    expect(service.match(/armAt\(am, opens, wakeAlarmPendingIntent\(/g)).toHaveLength(2);
    expect(service).toMatch(/if \(!sleepingUntilWindow\) cancelWakeAlarm\(this\)/);
  });

  it('is woken by a broadcast, never by the system starting the service (30 Dec 2026)', () => {
    // The system's own start gives the app 30 seconds to show a notification,
    // and an app the phone keeps frozen is killed for it before it has run.
    expect(service).not.toMatch(/PendingIntent\.get(Foreground)?Service/);
    expect(service).toMatch(/PendingIntent\.getBroadcast\(\s*context, code,\s*Intent\(context, LiveActivityAlarmReceiver::class\.java\)/);
    expect(read('android/app/src/main/AndroidManifest.xml')).toMatch(/android:name="\.LiveActivityAlarmReceiver"\s+android:exported="false"/);
    // One that is up is redrawn, not started again; one that is to stay away is not started.
    const alarm = service.slice(service.indexOf('fun alarm('), service.indexOf('private fun armAt('));
    expect(alarm.indexOf('instance.onAlarm(payload)')).toBeLessThan(alarm.indexOf('startForegroundService('));
    expect(alarm.indexOf('hideUntilWindow(context, payload)')).toBeLessThan(alarm.indexOf('startForegroundService('));
    // And a card that cannot be built still answers the start.
    expect(service).toMatch(/if \(!inForeground\) startOnPlaceholder\(\)/);
  });
});

describe('on Apple’s devices', () => {
  const swift = read('ios', 'PrayerApp', 'PrayerLiveActivity.swift');

  it('makes the cards ahead only with the app in front, and never where the system has no such thing', () => {
    const windows = swift.slice(swift.indexOf('enum LiveActivityWindows'), swift.indexOf('enum LiveActivityRefresher'));
    expect(windows.indexOf('guard front else { return }')).toBeLessThan(windows.indexOf('start: one.start'));
    expect(swift.slice(0, swift.indexOf('enum LiveActivityWindows'))).toMatch(/@available\(iOS 26\.0, macCatalyst 27\.3, \*\)\n@MainActor\n$/);
  });

  it('leaves the card for now its place among the five an app may have', () => {
    expect(swift).toContain('private static let most = 5');
    expect(swift).toContain('plan.starts.prefix(plan.open ? most - 1 : most)');
    expect(swift).toMatch(/if waiting\.count >= most \{\s+await waiting\.max/);
  });

  it('comes up without a sound: the alert the system asks for has a silent one, which is in the app', () => {
    expect(swift).toContain('sound: .named("silence.caf")');
    expect(read('ios', 'PrayerApp.xcodeproj', 'project.pbxproj')).toMatch(/silence\.caf in Resources \*\/,/);
  });
});

describe('the night times in it', () => {
  it('are there unless switched off, on Apple’s devices alone', () => {
    expect(DEFAULT_SETTINGS.liveActivityShowNightTimes).toBe(true);
    const card = read('src', 'screens', 'settings', 'LiveActivityCard.tsx');
    expect(card).toMatch(/Platform\.OS === 'ios' && settings\.liveActivityEnabled && nightTimes \?/);
    expect(sourceOf('src/screens/HomeScreen.tsx')).toMatch(/settings\.liveActivityShowNightTimes,/);
    expect(read('src', 'liveActivity', 'syncLiveActivity.ts')).toMatch(
      /Platform\.OS === 'ios' && !options\.nightTimes\) \{\s*la\.days = la\.days\.map\(d => \(\{ \.\.\.d, extras: \[\] \}\)\)/,
    );
  });
});
