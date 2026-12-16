import { Platform } from 'react-native';
import NativeAdhanPlayer from './specs/NativeAdhanPlayer';
import { nativeModule } from './nativeModule';

/**
 * Foreground player for the FULL adhan recording (iOS only).
 *
 * iOS caps notification sounds at 30s, so the prayer notification can only play
 * a 29s clip. This native module plays the complete adhan (bundled `<id>.mp3`)
 * while the app is active — when the user taps an adhan notification (which
 * foregrounds the app) or when a prayer notification arrives while the app is
 * open. It uses no background audio mode, so playback only happens in the
 * foreground. On Android the notification channel already plays the full adhan,
 * so every method is a no-op there.
 */
type AdhanPlayerNative = {
  play(name: string): Promise<boolean>;
  playPath(path: string): Promise<boolean>;
  stop(): Promise<boolean>;
  isPlaying(): Promise<boolean>;
};

// iOS plays the full adhan in the foreground; the Windows/Linux build plays
// every adhan in the page, so it answers the same calls (stop above all).
const native: AdhanPlayerNative | undefined =
  Platform.OS === 'ios' || Platform.OS === 'web'
    ? (nativeModule(NativeAdhanPlayer, 'AdhanPlayer') as AdhanPlayerNative | undefined)
    : undefined;

type BeforePlay = () => Promise<void> | void;
const beforePlay = new Set<BeforePlay>();

/**
 * Run `fn` before the full adhan starts, and wait for it.
 *
 * The adhan and the Quran recitation share the app's one AVAudioSession,
 * so without this the two would play over each other. The recitation
 * player registers here (rather than this module importing it) so that
 * the notification code, which runs in the headless background task too,
 * does not pull the whole player in. Returns the unsubscribe.
 */
export function onBeforeAdhanPlays(fn: BeforePlay): () => void {
  beforePlay.add(fn);
  return () => beforePlay.delete(fn);
}

async function runBeforePlay(): Promise<void> {
  for (const fn of beforePlay) {
    try {
      await fn();
    } catch {
      // A listener that fails must not keep the adhan from playing.
    }
  }
}

export const AdhanPlayer = {
  /** Play the full adhan bundled as `<name>.mp3` (e.g. 'adhan_makkah'). */
  async play(name: string): Promise<boolean> {
    if (!native) return false;
    await runBeforePlay();
    return native.play(name).catch(() => false);
  },
  /**
   * Play a full adhan from an absolute path.
   *
   * The user's imported recording is not a bundle resource, and the clip the
   * notification plays is capped at 30s, so the foreground playback goes
   * through the original file instead.
   */
  async playPath(path: string): Promise<boolean> {
    if (!native) return false;
    await runBeforePlay();
    return native.playPath(path).catch(() => false);
  },
  /** Stop the currently-playing full adhan. */
  stop(): Promise<boolean> {
    if (!native) return Promise.resolve(false);
    return native.stop().catch(() => false);
  },
  isPlaying(): Promise<boolean> {
    if (!native) return Promise.resolve(false);
    return native.isPlaying().catch(() => false);
  },
};

/**
 * Android: the picker's ▶, played in the app (`AdhanPlayerModule.kt`).
 *
 * Separate from `AdhanPlayer` above on purpose. That one is the adhan AT
 * ITS TIME, which on Android the notification channel already plays whole,
 * so every call to it there must stay a no-op or the adhan would be heard
 * twice. This is the preview alone: it was a notification on the adhan's
 * channel, and a phone on vibrate plays no notification sound, so the card
 * came down and nothing was heard (reported Dec 2026). Absent on a build
 * without the native side, every call answers false and the caller falls
 * back to the notification.
 */
const previewNative: AdhanPlayerNative | undefined =
  Platform.OS === 'android'
    ? (nativeModule(NativeAdhanPlayer, 'AdhanPlayer') as AdhanPlayerNative | undefined)
    : undefined;

export const AdhanPreview = {
  /** A bundled adhan by its `res/raw` name. True once it has started. */
  play(name: string): Promise<boolean> {
    if (!previewNative) return Promise.resolve(false);
    return previewNative.play(name).catch(() => false);
  },
  /** The imported recording, by its path. True once it has started. */
  playPath(path: string): Promise<boolean> {
    if (!previewNative) return Promise.resolve(false);
    return previewNative.playPath(path).catch(() => false);
  },
  stop(): Promise<boolean> {
    if (!previewNative) return Promise.resolve(false);
    return previewNative.stop().then(() => true, () => false);
  },
};
