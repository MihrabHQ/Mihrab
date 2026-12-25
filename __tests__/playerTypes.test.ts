/**
 * Our own names for what a player says (src/quran/audio/playerTypes.ts), held
 * to react-native-track-player's while iPhone and the Mac still play through
 * it, and to our Android player's Kotlin.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { Capability, Event, RepeatMode, State } from '../src/quran/audio/playerTypes';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');
const LIB = 'node_modules/react-native-track-player';
const enumOf = (file: string) =>
  Object.fromEntries([...read(`${LIB}/src/constants/${file}.ts`).matchAll(/^\s+(\w+) = '([^']+)'/gm)].map(m => [m[1], m[2]]));

it('the states and the events are the library’s', () => {
  expect(enumOf('State')).toMatchObject(State);
  expect(enumOf('Event')).toMatchObject(Event);
});

it('the buttons are what its Swift takes them by', () => {
  const module = read(`${LIB}/ios/RNTrackPlayer/RNTrackPlayer.swift`);
  const words = read(`${LIB}/ios/RNTrackPlayer/Models/Capabilities.swift`);
  const names = { Play: 'PLAY', Pause: 'PAUSE', Stop: 'STOP', SeekTo: 'SEEK_TO', SkipToNext: 'SKIP_TO_NEXT', SkipToPrevious: 'SKIP_TO_PREVIOUS' };
  // A Swift enum of String: a case's value is its name.
  expect(words).toMatch(/enum Capability: String \{\s*case play, pause, togglePlayPause, stop, next, previous,[^\n]*\bseek\b/);
  for (const [ours, native] of Object.entries(names)) {
    expect(module).toContain(`"CAPABILITY_${native}": Capability.${Capability[ours as keyof typeof Capability]}.rawValue`);
  }
});

it('the repeat modes are numbers from nought in both', () => {
  expect(RepeatMode).toEqual({ Off: 0, Track: 1, Queue: 2 });
  expect(read(`${LIB}/ios/RNTrackPlayer/RNTrackPlayer.swift`)).toContain('"REPEAT_OFF": RepeatMode.off.rawValue');
});

it('our players say the same states and events', () => {
  const kotlin = read('android/app/src/main/java/com/prayer_times/player/MihrabPlaybackService.kt') + read('android/app/src/main/java/com/prayer_times/player/MihrabSessionPlayer.kt') + read('android/app/src/main/java/com/prayer_times/player/MihrabSession.kt');
  const swift = read('ios/PrayerApp/MihrabPlayer.swift') + read('ios/PrayerApp/MihrabPlayer.mm');
  for (const e of ['playback-state', 'playback-error', 'playback-queue-ended', 'playback-active-track-changed', 'remote-next', 'remote-previous']) {
    expect(Object.values(Event)).toContain(e);
    expect(kotlin).toContain(`"${e}"`);
    expect(swift).toContain(`"${e}"`);
  }
});

it('the library is in no Android build: neither its Java nor its JavaScript', () => {
  expect(require('../react-native.config.js').dependencies['react-native-track-player'].platforms.android).toBeNull();
  expect(read('src/quran/audio/enginePlayer.android.ts')).not.toMatch(/from 'react-native-track-player'/);
  const { execFileSync } = require('child_process');
  const users = execFileSync('git', ['grep', '-l', "from 'react-native-track-player'", '--', 'src', 'index.js', 'App.tsx'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }).trim();
  // The iPhone's file holds the library and our own player side by side, with a switch.
  expect(users.split('\n').sort()).toEqual(['src/quran/audio/enginePlayer.ios.ts', 'src/quran/audio/enginePlayer.ts']);
  // Its patch is for the iPhone alone.
  expect(read('patches/react-native-track-player+4.1.2.patch')).not.toContain('/android/');
  expect(read('android/app/proguard-rules.pro')).not.toContain('doublesymmetry');
});
