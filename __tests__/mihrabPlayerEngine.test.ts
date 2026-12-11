/**
 * The recitation's player on Android (docs/media3-player-plan.md): our own,
 * on Media3, behind the same calls and events as the library it replaces.
 *
 * What is held here is what a device does not show until it goes wrong:
 * that exactly one of the two players is switched on in a build, that the
 * new one keeps the shape the listen logic was written against, and the
 * few lines of native code the design rests on.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { DeviceEventEmitter, NativeModules } from 'react-native';
import { ayahIndexOf } from '../src/quran/ayahIndex';
import {
  _resetRecitationEdgesForTests,
  _setRecitationTableForTests,
  surahBarFor,
  trimFor,
} from '../src/quran/audio/recitationEdges';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

const manifest = read('android/app/src/main/AndroidManifest.xml');
const service = read('android/app/src/main/java/com/prayer_times/player/MihrabPlaybackService.kt');
const session = read('android/app/src/main/java/com/prayer_times/player/MihrabSession.kt');
const sessionPlayer = read('android/app/src/main/java/com/prayer_times/player/MihrabSessionPlayer.kt');

const bools = (xml: string) =>
  Object.fromEntries([...xml.matchAll(/<bool name="(\w+)">(true|false)<\/bool>/g)].map(m => [m[1], m[2] === 'true']));

describe('one player per build', () => {
  const release = bools(read('android/app/src/main/res/values/player.xml'));
  const debug = bools(read('android/app/src/debug/res/values/player.xml'));

  it('the two spellings of the switch always disagree', () => {
    for (const b of [release, debug]) {
      expect(Object.keys(b).sort()).toEqual(['mihrab_library_player', 'mihrab_own_player']);
      expect(b.mihrab_own_player).toBe(!b.mihrab_library_player);
    }
  });

  it('release builds stay on the library until the new player has been through a beta', () => {
    expect(release.mihrab_own_player).toBe(false);
    expect(debug.mihrab_own_player).toBe(true);
    // The beta build type is that beta: on, a release ahead of release.
    const beta = bools(read('android/app/src/beta/res/values/player.xml'));
    expect(beta.mihrab_own_player).toBe(true);
    expect(beta.mihrab_library_player).toBe(false);
  });

  it('each media browser is on exactly where its player is', () => {
    expect(manifest).toMatch(
      /android:name="\.MihrabMediaBrowserService"\s+android:enabled="@bool\/mihrab_library_player"/,
    );
    expect(manifest).toMatch(
      /android:name="\.player\.MihrabPlaybackService"\s+android:enabled="@bool\/mihrab_own_player"\s+android:exported="true"\s+android:foregroundServiceType="mediaPlayback">\s*<intent-filter>\s*<action android:name="androidx\.media3\.session\.MediaLibraryService" \/>\s*<action android:name="android\.media\.browse\.MediaBrowserService" \/>/,
    );
    // …and the module answers from the same switch.
    expect(service).toContain('context.resources.getBoolean(R.bool.mihrab_own_player)');
  });

  it('asks for what a playing service needs itself, not through the library it replaces', () => {
    expect(manifest).toContain('android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK');
    expect(manifest).toContain('android.permission.WAKE_LOCK');
  });

  it('is Media3 and nothing of Google Play', () => {
    const gradle = read('android/app/build.gradle');
    expect(gradle).toMatch(/implementation "androidx\.media3:media3-exoplayer:\d/);
    expect(gradle).toMatch(/implementation "androidx\.media3:media3-session:\d/);
    expect(gradle).not.toMatch(/media3-cast|play-services-cast/);
  });
});

describe('the native side keeps what the listen logic rests on', () => {
  it('positions leave and enter in seconds from the start of the file', () => {
    // Out: the item's own start is added back.
    expect(service).toContain('putDouble("position", if (has) (exo.currentPosition + start) / 1000.0 else 0.0)');
    // In: and taken off.
    expect(service).toContain('exo.seekTo(((seconds * 1000).toLong() - startMs(exo.currentMediaItemIndex)).coerceAtLeast(0L))');
    expect(service).toContain('exo.seekTo(index, ((seconds * 1000).toLong() - startMs(index)).coerceAtLeast(0L))');
  });

  it("an ayah's end is the player's own message, not a timer", () => {
    expect(service).toMatch(/exo\.createMessage \{ _, _ -> onSeam\(index, clip\) \}[\s\S]{0,160}\.setPosition\(index, aim\.second\)/);
    expect(service).not.toMatch(/postDelayed\([^)]*[sS]eam/);
    // The last clip does not run on into the rest of its surah.
    expect(service).toMatch(/!clip -> Unit[\s\S]{0,120}else -> stop\(\)/);
  });

  it('says nothing about the device it streams from', () => {
    expect(service).toContain('.setUserAgent("Mihrab/${BuildConfig.VERSION_NAME} (Android)")');
  });

  it('a refused foreground start does not stop a listen someone is bound to', () => {
    const refused = service.slice(service.indexOf('onForegroundServiceStartNotAllowedException'));
    expect(refused.slice(0, 400)).not.toContain('pause()');
  });
});

describe('the session', () => {
  it('never sets what it is asked to play: the app starts the listen', () => {
    for (const method of ['onAddMediaItems', 'onSetMediaItems', 'onPlaybackResumption']) {
      const body = session.slice(session.indexOf(`override fun ${method}(`));
      expect(body.slice(0, 600)).toContain('return nothingToSet()');
    }
    expect(session).toContain('Futures.immediateFailedFuture(');
    // A resumption that is only a question plays nothing.
    expect(session).toContain('if (isForPlayback && known(session, controller))');
  });

  it('answers only those it knows with rows or commands', () => {
    expect(session).toMatch(/if \(!known\(session, controller\)\) \{[\s\S]{0,260}SessionCommands\.EMPTY\)[\s\S]{0,80}Player\.Commands\.EMPTY\)/);
    expect(session).toContain('!known(session, browser) -> CarCatalogue.EMPTY_ROOT');
    expect(session.match(/if \(known\(session, browser\)\) CarCatalogue\./g)?.length).toBe(3);
    expect(session).toContain('BuildConfig.DEBUG && controller.packageName in TOOLS');
  });

  it("its own buttons are the Tilawah widget's controls, beside the surah arrows and never in their place", () => {
    expect(session).toContain('private val ACTIONS = listOf(PREV_AYAH, NEXT_AYAH, SHUFFLE, SPEED)');
    expect(session).toContain('CarPlayback.runTask(service.applicationContext, "TilawahWidget"');
    expect(session.match(/CommandButton\.SLOT_OVERFLOW,/g)?.length).toBe(4);
    expect(session).not.toMatch(/SLOT_BACK,|SLOT_FORWARD,/);
    const task = read('src/widget/tilawahWidgetTask.ts');
    for (const action of ['prevAyah', 'nextAyah', 'shuffle', 'speed']) expect(task).toContain(`case '${action}':`);
  });

  it('shows surahs, moves by surah through the app, and plays and pauses by itself', () => {
    expect(sessionPlayer).toContain('if (!service.emit("remote-next")) exo.seekToNextMediaItem()');
    expect(sessionPlayer).toContain('if (!service.emit("remote-previous")) exo.seekToPrevious()');
    expect(sessionPlayer).toContain('if (playWhenReady) service.play() else exo.pause()');
    // A queue mid-change is shown as the player has it, not from a stale list.
    expect(sessionPlayer).toContain('exo.mediaItemCount != service.tracks.size) return base');
  });
});

describe('the surah bar', () => {
  const FOLDER = 'Test_Bar';
  afterEach(() => _resetRecitationEdgesForTests());

  function table(surah: number, files: Array<{ lead: number; tail: number; tenths: number }>) {
    const e = Buffer.alloc(6236 * 2, 0);
    const d = Buffer.alloc(6236 * 2, 0);
    files.forEach((x, i) => {
      const n = ayahIndexOf(surah, i + 1) - 1;
      e[n * 2] = x.lead;
      e[n * 2 + 1] = x.tail;
      d.writeUInt16BE(x.tenths, n * 2);
    });
    return { v: 3, e: e.toString('base64'), d: d.toString('base64') };
  }

  it('lays a surah\'s files end to end as they are played', () => {
    // Al-Kawthar, three files of 5.0 s, each with 0.5 s of silence before and 1.0 s after.
    const files = [1, 2, 3].map(() => ({ lead: 25, tail: 50, tenths: 50 }));
    _setRecitationTableForTests(FOLDER, table(108, files) as never);
    const trim = trimFor(FOLDER, 108, 1);
    const heard = 5 - (trim.trimStart ?? 0) - (trim.trimEnd ?? 0);
    const first = surahBarFor(FOLDER, 108, 1)!;
    const second = surahBarFor(FOLDER, 108, 2)!;
    expect(first.surahSeconds).toBeCloseTo(heard * 3, 2);
    // The place in the file where the ayah starts is the place in the surah where it does.
    expect(first.surahOffset + (trim.trimStart ?? 0)).toBeCloseTo(0, 2);
    expect(second.surahOffset + (trim.trimStart ?? 0)).toBeCloseTo(heard, 2);
    // A rest after the first ayah holds where the second begins.
    expect(first.surahAfter).toBeCloseTo(heard, 2);
    expect(surahBarFor(FOLDER, 108, 4)).toBeNull();
  });

  it('is not offered when one file of the surah has no measured length', () => {
    const files = [50, 0, 50].map(tenths => ({ lead: 25, tail: 50, tenths }));
    _setRecitationTableForTests(FOLDER, table(108, files) as never);
    expect(surahBarFor(FOLDER, 108, 1)).toBeNull();
  });

  it('is not offered for a recitation measured without lengths', () => {
    const old = table(108, [1, 2, 3].map(() => ({ lead: 25, tail: 50, tenths: 50 })));
    _setRecitationTableForTests(FOLDER, { v: 2, e: old.e } as never);
    expect(surahBarFor(FOLDER, 108, 1)).toBeNull();
    expect(trimFor(FOLDER, 108, 1).trimStart).toBeGreaterThan(0);
  });
});

describe('the player as JavaScript holds it', () => {
  const native = {
    enabled: jest.fn(() => true),
    setup: jest.fn(async () => {}),
    add: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    skip: jest.fn(async () => {}),
    getTrack: jest.fn(async () => null),
    getActiveTrack: jest.fn(async () => null),
    getActiveTrackIndex: jest.fn(async () => -1),
  };

  function load(): {
    player: typeof import('../src/quran/audio/mihrabPlayer').default;
    enabled: () => boolean;
  } {
    let out: ReturnType<typeof load> | undefined;
    jest.isolateModules(() => {
      const m = require('../src/quran/audio/mihrabPlayer');
      out = { player: m.default, enabled: m.ownPlayerEnabled };
    });
    return out!;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    (NativeModules as Record<string, unknown>).MihrabPlayer = native;
  });
  afterEach(() => {
    delete (NativeModules as Record<string, unknown>).MihrabPlayer;
  });

  it('is on where the native side says so, and off where there is none', () => {
    expect(load().enabled()).toBe(true);
    delete (NativeModules as Record<string, unknown>).MihrabPlayer;
    expect(load().enabled()).toBe(false);
  });

  it("hands a track over with its own fields, one or many, at the index asked for", async () => {
    const { player } = load();
    const track = { id: '18:5:0', url: 'file:///a.mp3', trimStart: 0.4, clipEnd: 9, surahOffset: 0, title: 't' };
    await player.add(track);
    expect(native.add).toHaveBeenLastCalledWith([expect.objectContaining(track)], -1);
    await player.add([track, track], 3);
    expect(native.add).toHaveBeenLastCalledWith([expect.any(Object), expect.any(Object)], 3);
    await player.add([]);
    expect(native.add).toHaveBeenCalledTimes(2);
  });

  it('an empty queue has no active track, as the library said it', async () => {
    const { player } = load();
    expect(await player.getActiveTrackIndex()).toBeUndefined();
    expect(await player.getActiveTrack()).toBeUndefined();
    expect(await player.getTrack(4)).toBeUndefined();
    native.getActiveTrackIndex.mockResolvedValueOnce(0);
    expect(await player.getActiveTrackIndex()).toBe(0);
  });

  it('a skip with no place given starts the track at its own start', async () => {
    const { player } = load();
    await player.skip(7);
    expect(native.skip).toHaveBeenLastCalledWith(7, -1);
    await player.skip(7, 12.5);
    expect(native.skip).toHaveBeenLastCalledWith(7, 12.5);
    await player.remove(2);
    expect(native.remove).toHaveBeenLastCalledWith([2]);
  });

  it("starts the remote buttons' listeners once, when the player is first set up", async () => {
    const { player } = load();
    const listeners = jest.fn(async () => {});
    player.registerPlaybackService(() => listeners);
    expect(listeners).not.toHaveBeenCalled();
    await player.setupPlayer({ maxCacheSize: 1 });
    await player.setupPlayer();
    expect(native.setup).toHaveBeenCalledTimes(2);
    expect(listeners).toHaveBeenCalledTimes(1);
  });

  it("hears the native side's events under the library's names", () => {
    const { player } = load();
    const heard = jest.fn();
    const sub = player.addEventListener('playback-state', heard);
    DeviceEventEmitter.emit('playback-state', { state: 'playing' });
    expect(heard).toHaveBeenCalledWith({ state: 'playing' });
    sub.remove();
  });
});

describe('the engine', () => {
  it('is the library where there is no player of ours (iOS, the Mac, and here)', () => {
    const engine = require('../src/quran/audio/engine');
    const library = require('react-native-track-player');
    expect(engine.default).toBe(library.default);
    expect(engine.useProgress).toBe(library.useProgress);
  });

  it('is the only file that imports the library', () => {
    for (const f of ['playback.ts', 'seams.ts', 'PlaybackService.ts', 'useProgressWhileActive.ts', 'mihrabPlayer.ts']) {
      expect(read(`src/quran/audio/${f}`)).not.toMatch(/from 'react-native-track-player'/);
    }
    expect(read('index.js')).not.toContain("require('react-native-track-player')");
  });
});
