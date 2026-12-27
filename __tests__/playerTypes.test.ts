/** Our own names for what a player says (src/quran/audio/playerTypes.ts), held to the two native players. */
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import path from 'path';
import { Event, RepeatMode } from '../src/quran/audio/playerTypes';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

it('the repeat modes are numbers from nought', () => {
  expect(RepeatMode).toEqual({ Off: 0, Track: 1, Queue: 2 });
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

it('the library they were taken from is nowhere in the app', () => {
  const git = (...args: string[]) => {
    try {
      return execFileSync('git', args, { cwd: path.join(__dirname, '..'), encoding: 'utf8' }).trim();
    } catch {
      return '';
    }
  };
  expect(git('grep', '-lE', "(from |require\\(|import\\()'react-native-track-player", '--', 'src', 'index.js', 'App.tsx', 'desktop', 'jest.setup.js', '__tests__')).toBe('');
  expect(read('package.json')).not.toContain('track-player');
  expect(read('ios/Podfile.lock')).not.toContain('SwiftAudioEx');
});
