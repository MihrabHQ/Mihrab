/**
 * Android Auto: the rules a car holds an app to (docs/android-auto-plan.md).
 * The session it is handed is our own player's (mihrabPlayerEngine.test.ts).
 */
import { readFileSync } from 'fs';
import path from 'path';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');
const carPlayback = read('android/app/src/main/java/com/prayer_times/CarPlayback.kt');
const manifest = read('android/app/src/main/AndroidManifest.xml');

describe('the browser service', () => {
  it('only prepares when the car asks for more than that: nothing is played because it arrived', () => {
    expect(read('src/car/carPlaybackTask.ts')).toMatch(/case 'prepare':\s*await preparePlayer\(\);\s*break;/);
  });

  it('is declared the way a car finds it, with no Google library behind it', () => {
    expect(manifest).toMatch(/android:name="\.player\.MihrabPlaybackService"\s+android:exported="true"/);
    expect(manifest).toMatch(/android:name="com\.google\.android\.gms\.car\.application"\s+android:resource="@xml\/automotive_app_desc"/);
    expect(read('android/app/src/main/res/xml/automotive_app_desc.xml')).toContain('<uses name="media" />');
    const gradle = read('android/app/build.gradle');
    expect(gradle).toContain('implementation "androidx.media:media:');
    expect(gradle).not.toMatch(/play-services-(car|auto)|androidx\.car\.app/);
  });

  it('keeps the probe out of release builds', () => {
    expect(manifest).not.toContain('CarProbeReceiver');
    expect(read('android/app/src/debug/AndroidManifest.xml')).toContain('CarProbeReceiver');
  });
});

describe('when a listen cannot start', () => {
  it('the car is told through the session, in the app\u2019s words', () => {
    expect(read('android/app/src/main/java/com/prayer_times/PrayerWidgetModule.kt')).toContain('SessionCallback.error(message)');
    const task = read('src/car/carPlaybackTask.ts');
    expect(task).toMatch(/getPlaybackStatus\(\)\.needsDownload\s*\? String\(\s*i18n\.t\('car\.errorNeedsDownload'/);
    // …and it is taken down when something plays.
    expect(task).toMatch(/if \(errorShown && getPlaybackStatus\(\)\.playing\) void showCarError\(null\)/);
  });
});

describe('the task', () => {
  it('is registered under the name the service starts', () => {
    expect(read('index.js')).toContain("AppRegistry.registerHeadlessTask('CarPlayback', () => carPlaybackTask);");
    expect(carPlayback).toContain('const val TASK = "CarPlayback"');
  });
});
