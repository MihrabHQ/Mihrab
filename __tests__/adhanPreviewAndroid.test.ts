/**
 * The sound picker's ▶ on Android (reported from a Pixel 7 Pro, Dec 2026).
 *
 * The preview was a notification posted to the adhan's own channel. A
 * channel's sound is a notification sound, and a phone on vibrate plays
 * none: the "Adhan preview" card came down and nothing was heard. Held
 * here: the preview is played in the app, the notification is only what
 * is left when it cannot be, and the adhan at its time is untouched —
 * `AdhanPlayer` stays a no-op on Android, or it would be heard twice.
 */
import fs from 'fs';
import path from 'path';
import { NativeModules, Platform } from 'react-native';

jest.mock('../src/native/AdhanPlayer', () => ({
  ...jest.requireActual('../src/native/AdhanPlayer'),
  AdhanPreview: {
    play: jest.fn(async (_n: string) => true),
    playPath: jest.fn(async (_p: string) => true),
    stop: jest.fn(async () => true),
  },
}));

import notifee from '../src/native/Alerts';
import { previewAdhanSound, stopAdhanPreview } from '../src/notifications/prayerNotifications';

const mockPreview = (jest.requireMock('../src/native/AdhanPlayer') as { AdhanPreview: { play: jest.Mock; playPath: jest.Mock; stop: jest.Mock } }).AdhanPreview;
const ORIGINAL_OS = Platform.OS;
const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockPreview.play.mockResolvedValue(true);
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
});
afterEach(async () => {
  await stopAdhanPreview();
  jest.useRealTimers();
});
afterAll(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => ORIGINAL_OS });
});

describe('the adhan preview on Android', () => {
  it('is played in the app by its resource name, and posts no notification', async () => {
    await previewAdhanSound('adhan_makkah');
    expect(mockPreview.play).toHaveBeenCalledWith('adhan_makkah');
    expect(notifee.displayNotification).not.toHaveBeenCalled();
    // …and makes or deletes no channel on the way: the selected adhan's is left alone.
    expect(notifee.createChannel).not.toHaveBeenCalled();
    expect(notifee.deleteChannel).not.toHaveBeenCalled();
  });

  it('falls back to the notification where the player is not there or cannot open the sound', async () => {
    mockPreview.play.mockResolvedValue(false);
    await previewAdhanSound('adhan_makkah');
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
  });

  it('is stopped with the picker', async () => {
    await previewAdhanSound('adhan_makkah');
    await stopAdhanPreview();
    expect(mockPreview.stop).toHaveBeenCalled();
  });
});

describe('the native side', () => {
  const kotlin = read('android/app/src/main/java/com/prayer_times/AdhanPlayerModule.kt');
  const pkg = read('android/app/src/main/java/com/prayer_times/MihrabPackage.kt');

  it('plays as media, not as a notification, and is registered', () => {
    expect(kotlin).toContain('AudioAttributes.USAGE_MEDIA');
    expect(kotlin).not.toMatch(/setUsage\(AudioAttributes\.USAGE_NOTIFICATION/);
    expect(pkg).toContain('"AdhanPlayer" -> AdhanPlayerModule(reactContext)');
    expect(pkg).toContain('"AdhanPlayer" to AdhanPlayerModule::class.java');
  });

  it('opens a resource by name only, and a file only from the app\'s own files', () => {
    expect(kotlin).toMatch(/RESOURCE_NAME = Regex\("\^\[a-z0-9_\]\+\$"\)/);
    expect(kotlin).toContain('reactContext.filesDir.canonicalFile');
  });

  it('gives the imported recording\'s path, which the preview plays', () => {
    expect(read('android/app/src/main/java/com/prayer_times/CustomAdhanModule.kt')).toContain('putString("path", file.absolutePath)');
  });
});

describe('the adhan at its time', () => {
  it('is still the channel\'s alone on Android: AdhanPlayer answers false and reaches no native module', async () => {
    const { AdhanPlayer } = jest.requireActual('../src/native/AdhanPlayer') as typeof import('../src/native/AdhanPlayer');
    await expect(AdhanPlayer.play('adhan_makkah')).resolves.toBe(false);
    const native = (NativeModules as unknown as { AdhanPlayer?: { play?: jest.Mock } }).AdhanPlayer;
    if (native?.play?.mock) expect(native.play).not.toHaveBeenCalled();
    expect(read('src/native/AdhanPlayer.ts')).toMatch(/Platform\.OS === 'ios' \|\| Platform\.OS === 'web'/);
  });
});
