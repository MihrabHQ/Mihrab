/**
 * Android Auto: the one fragile joint, and the rules a car holds an app to.
 *
 * The car is handed the PLAYER's media session, which react-native-track-
 * player's audio library keeps private; the patch reaches it by name. A
 * library that renames the field leaves a phone that plays as before and a
 * car that silently does not list the app — so the names are pinned here,
 * against the patch and against each other. docs/android-auto-plan.md §4.2.
 */
import { readFileSync } from 'fs';
import path from 'path';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');
const patch = read('patches/react-native-track-player+4.1.2.patch');
const service = read('android/app/src/main/java/com/prayer_times/MihrabMediaBrowserService.kt');
const manifest = read('android/app/src/main/AndroidManifest.xml');

describe('the player is opened to the car', () => {
  it('reaches the session and its connector by the names the library has', () => {
    expect(patch).toContain('privateOf("mediaSession")');
    expect(patch).toContain('privateOf("mediaSessionConnector")');
    expect(patch).toContain('connector.setPlaybackPreparer(');
    expect(patch).toContain('carToken = session.sessionToken');
    // …and forgets the token with the player.
    expect(patch).toMatch(/seamJob\?\.cancel\(\)[\s\S]{0,300}carToken = null/);
  });

  it('keeps those names through R8, or a release build finds nothing', () => {
    // Found in the 2026-12-10 mapping: mediaSession -> h0, and `exo()`'s
    // getExoPlayer gone the same way since the day it was written.
    const rules = read('android/app/proguard-rules.pro');
    const kept = rules.slice(rules.indexOf('kotlinaudio.players.BaseAudioPlayer {'));
    for (const name of ['mediaSession;', 'mediaSessionConnector;', 'getExoPlayer();']) {
      expect(kept.slice(0, kept.indexOf('}'))).toContain(name);
    }
    expect(patch).toContain('getDeclaredMethod("getExoPlayer")');
  });

  it('offers "play this row" and "play what I said" on the session', () => {
    expect(patch).toContain('PlaybackStateCompat.ACTION_PLAY_FROM_MEDIA_ID');
    expect(patch).toContain('PlaybackStateCompat.ACTION_PLAY_FROM_SEARCH');
  });

  it('never plays for a prepare: the car does not start a recitation by itself', () => {
    expect(patch).toMatch(/onPrepareFromMediaId\([^)]*\) \{\s*\+?\s*if \(playWhenReady\) carRequests\?\.playFromMediaId/);
    expect(patch).toMatch(/onPrepareFromSearch\([^)]*\) \{\s*\+?\s*if \(playWhenReady\) carRequests\?\.playFromSearch/);
    expect(patch).toMatch(/onPrepare\(playWhenReady: Boolean\) \{\s*\+?\s*if \(playWhenReady\) carRequests\?\.play\(\)/);
  });

  it('sets the player up bound when Android will not start a service for it', () => {
    // The car connecting is not a user's action: no foreground service may
    // be started for it, and the session has to exist all the same.
    expect(patch).toMatch(/catch \(refused: IllegalStateException\)[\s\S]{0,300}context\.bindService\(intent, this, Context\.BIND_AUTO_CREATE\)/);
    // A bound service never had onStartCommand: the remote buttons' task is started for it.
    expect(patch).toMatch(/if \(!remoteEventsTaskStarted\) \{[\s\S]{0,200}startTask\(getTaskConfig\(null\)\)/);
  });
});

describe('the browser service', () => {
  it('hands the car the player’s session, and has none of its own', () => {
    expect(service).toContain('MusicService.carToken');
    expect(service).toContain('MusicService.onCarSession = { adopt(it) }');
    expect(service).not.toMatch(/MediaSessionCompat\(/);
  });

  it('only prepares on connect: nothing is played because the car arrived', () => {
    const onCreate = service.slice(service.indexOf('override fun onCreate()'), service.indexOf('private fun adopt'));
    expect(onCreate).toContain('CarPlayback.start(app, "prepare")');
    // The other three are inside callbacks the driver caused.
    expect(onCreate.match(/CarPlayback\.start\(/g)).toHaveLength(4);
    expect(onCreate.match(/override fun play\w*\(/g)).toHaveLength(3);
    expect(read('src/car/carPlaybackTask.ts')).toMatch(/case 'prepare':\s*await preparePlayer\(\);\s*break;/);
  });

  it('gives the player no deadline to be set up while a car is connected', () => {
    // Found on the Automotive emulator: a cold start outran the widget's ten
    // seconds, the setup was refused, and the car waited for a session forever.
    expect(service).toContain('MusicModule.allowBackgroundSetupUntil = Long.MAX_VALUE');
    expect(service).toContain('MusicModule.allowBackgroundSetupUntil = 0L');
    // …and a widget's tap never shortens what the car holds open.
    expect(read('android/app/src/main/java/com/prayer_times/TilawahWidgetHeadlessService.kt')).toMatch(
      /allowBackgroundSetupUntil = maxOf\(\s*com\.doublesymmetry\.trackplayer\.module\.MusicModule\.allowBackgroundSetupUntil,/,
    );
  });

  it('answers only the car with anything', () => {
    expect(service).toMatch(/if \(!allowed\(this, clientPackageName, clientUid\)\) \{[\s\S]{0,200}BrowserRoot\(CarCatalogue\.EMPTY_ROOT, null\)/);
    // The package name is checked against the uid, not taken on trust.
    expect(service).toContain('getPackagesForUid(uid)?.contains(packageName) == true');
    // The test tools are let in by debug builds alone.
    expect(service).toContain('BuildConfig.DEBUG && packageName in TOOLS');
  });

  it('is declared the way a car finds it, with no Google library behind it', () => {
    expect(manifest).toMatch(/android:name="\.MihrabMediaBrowserService"\s+android:enabled="@bool\/mihrab_library_player"\s+android:exported="true">\s*<intent-filter>\s*<action android:name="android\.media\.browse\.MediaBrowserService" \/>/);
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
    expect(patch).toContain('connector.setCustomErrorMessage(null)');
    expect(patch).toMatch(/connector\.setCustomErrorMessage\(\s*\+?\s*message,/);
    const task = read('src/car/carPlaybackTask.ts');
    expect(task).toMatch(/getPlaybackStatus\(\)\.needsDownload\s*\? String\(\s*i18n\.t\('car\.errorNeedsDownload'/);
    // …and it is taken down when something plays.
    expect(task).toMatch(/if \(errorShown && getPlaybackStatus\(\)\.playing\) void showCarError\(null\)/);
  });
});

describe('the task', () => {
  it('is registered under the name the service starts', () => {
    expect(read('index.js')).toContain("AppRegistry.registerHeadlessTask('CarPlayback', () => carPlaybackTask);");
    expect(service).toContain('const val TASK = "CarPlayback"');
  });
});
