/**
 * The recitation's own player, in the shape the app's listen logic was
 * written against (docs/media3-player-plan.md).
 *
 * The native side is ours: on Android ExoPlayer and a media session on
 * Google's Media3 (android/…/player/MihrabPlaybackService.kt); on iPhone, iPad
 * and the Mac AVQueuePlayer (ios/PrayerApp/MihrabPlayer.swift), where it is
 * switched on (`enginePlayer.ios.ts`). This file gives it
 * the calls and events of react-native-track-player, which `playback.ts`,
 * `seams.ts` and `PlaybackService.ts` speak, so none of them knows which
 * player it is talking to (`enginePlayer.android.ts`).
 *
 * Kept exactly, because the listen logic rests on them:
 *
 *  - positions are seconds from the start of the track's FILE;
 *  - a track's own fields (`trimStart`, `trimEnd`, `clipEnd`, `fileAyah`…)
 *    come back from `getTrack`, `getQueue` and the events as they went in;
 *  - the events have the library's names and payloads.
 *
 * Not kept: `updateOptions` has nothing to set — which buttons the
 * notification, the lock screen and the car show is the native side's
 * business, and they do not depend on what is asked for here.
 */
import { useEffect, useState } from 'react';
import { DeviceEventEmitter, Image, NativeEventEmitter, Platform } from 'react-native';
import NativeMihrabPlayer from '../../native/specs/NativeMihrabPlayer';
import { nativeModule } from '../../native/nativeModule';
import type { Progress } from './playerTypes';

type Track = Record<string, unknown>;

type Native = {
  setup(options: object): Promise<void>;
  add(tracks: object[], insertBeforeIndex: number): Promise<void>;
  remove(indexes: number[]): Promise<void>;
  reset(): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  seekTo(seconds: number): Promise<void>;
  skip(index: number, initialPosition: number): Promise<void>;
  skipToNext(): Promise<void>;
  setRate(rate: number): Promise<void>;
  getRate(): Promise<number>;
  setRepeatMode(mode: number): Promise<void>;
  getRepeatMode(): Promise<number>;
  getQueue(): Promise<Track[]>;
  getTrack(index: number): Promise<Track | null>;
  getActiveTrack(): Promise<Track | null>;
  getActiveTrackIndex(): Promise<number>;
  getProgress(): Promise<Progress>;
  getPlaybackState(): Promise<{ state: string }>;
};

const native = nativeModule(NativeMihrabPlayer, 'MihrabPlayer') as Native | undefined;

/** This build has a player of our own. */
export const ownPlayerAvailable = native != null;

/** iOS sends a module's events through the module, and only once it is listened to. */
type Emitter = { addListener(event: string, listener: (payload: never) => void): { remove(): void } };
const events = (Platform.OS === 'ios' && native ? new NativeEventEmitter(native as never) : DeviceEventEmitter) as unknown as Emitter;

function player(): Native {
  if (!native) throw new Error('The player is not available.');
  return native;
}

/** A bundled file as `require` gives it becomes the name or URL the native side opens. */
function resolved(value: unknown): unknown {
  if (typeof value !== 'number') return value;
  return Image.resolveAssetSource(value)?.uri;
}

function forNative(track: Track): Track {
  return { ...track, url: resolved(track.url), artwork: resolved(track.artwork) };
}

let service: (() => () => Promise<void>) | null = null;
let serviceStarted = false;

const mihrabPlayer = {
  /**
   * The remote buttons' listeners (PlaybackService.ts). Kept until the
   * player is set up and run once then: there is nothing to listen to
   * before, and JavaScript is by definition running when it is.
   */
  registerPlaybackService(factory: () => () => Promise<void>): void {
    service = factory;
  },

  async setupPlayer(options: object = {}): Promise<void> {
    await player().setup(options);
    if (!serviceStarted && service) {
      serviceStarted = true;
      await service()();
    }
  },

  async updateOptions(_options: object = {}): Promise<void> {},

  addEventListener(event: string, listener: (payload: never) => void) {
    return events.addListener(event, listener);
  },

  async add(tracks: Track | Track[], insertBeforeIndex = -1): Promise<void> {
    const list = (Array.isArray(tracks) ? tracks : [tracks]).map(forNative);
    if (list.length < 1) return;
    await player().add(list, insertBeforeIndex);
  },

  remove(indexOrIndexes: number | number[]): Promise<void> {
    return player().remove(Array.isArray(indexOrIndexes) ? indexOrIndexes : [indexOrIndexes]);
  },

  reset: (): Promise<void> => player().reset(),
  play: (): Promise<void> => player().play(),
  pause: (): Promise<void> => player().pause(),
  stop: (): Promise<void> => player().stop(),
  seekTo: (seconds: number): Promise<void> => player().seekTo(seconds),
  skip: (index: number, initialPosition = -1): Promise<void> => player().skip(index, initialPosition),
  skipToNext: (): Promise<void> => player().skipToNext(),
  setRate: (rate: number): Promise<void> => player().setRate(rate),
  getRate: (): Promise<number> => player().getRate(),
  setRepeatMode: (mode: number): Promise<void> => player().setRepeatMode(mode),
  getRepeatMode: (): Promise<number> => player().getRepeatMode(),
  getQueue: (): Promise<Track[]> => player().getQueue(),

  async getTrack(index: number): Promise<Track | undefined> {
    return (await player().getTrack(index)) ?? undefined;
  },

  async getActiveTrack(): Promise<Track | undefined> {
    return (await player().getActiveTrack()) ?? undefined;
  },

  async getActiveTrackIndex(): Promise<number | undefined> {
    const index = await player().getActiveTrackIndex();
    return index >= 0 ? index : undefined;
  },

  getProgress: (): Promise<Progress> => player().getProgress(),
  getPlaybackState: (): Promise<{ state: string }> => player().getPlaybackState(),
};

export default mihrabPlayer;

const NO_PROGRESS: Progress = { position: 0, duration: 0, buffered: 0 };

/**
 * The player's position, asked for every `updateInterval` milliseconds
 * while mounted, and back at zero the moment the track changes. The
 * library's hook, on this player.
 */
export function useOwnProgress(updateInterval = 1000): Progress {
  const [state, setState] = useState<Progress>(NO_PROGRESS);

  useEffect(() => {
    const sub = events.addListener('playback-active-track-changed', () => {
      setState(NO_PROGRESS);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      try {
        const { position, duration, buffered } = await player().getProgress();
        if (!mounted) return;
        setState(was =>
          position === was.position && duration === was.duration && buffered === was.buffered
            ? was
            : { position, duration, buffered },
        );
      } catch {
        // Not set up yet: nothing to report.
      }
      if (mounted) timer = setTimeout(() => void poll(), updateInterval);
    };
    void poll();
    return () => {
      mounted = false;
      if (timer != null) clearTimeout(timer);
    };
  }, [updateInterval]);

  return state;
}
