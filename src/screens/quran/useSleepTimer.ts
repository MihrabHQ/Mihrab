/**
 * The sleep timer: after so many minutes, or at the end of the surah.
 *
 * It is the app's and not a page's. It was the Tilawah page's own state and
 * went with the page: a timer set there and a step back to the Quran tab was
 * no timer at all. There are two places to set it now, that page and Today,
 * and they show the same one.
 */
import { useSyncExternalStore } from 'react';
import { getPlaybackStatus, pausePlayback, subscribePlayback, type PlaybackStatus } from '../../quran/audio/playback';

export const SLEEP_END_OF_SURAH = -1;

type Sleep = { minutes: number; endsAt: number | null };
const OFF: Sleep = { minutes: 0, endsAt: null };

let sleep: Sleep = OFF;
let timer: ReturnType<typeof setTimeout> | null = null;
let stopWatching: (() => void) | null = null;
const listeners = new Set<() => void>();

function set(next: Sleep): void {
  sleep = next;
  for (const l of [...listeners]) l();
}

function clear(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  stopWatching?.();
  stopWatching = null;
}

function fall(): void {
  clear();
  set(OFF);
  void pausePlayback();
}

export function chooseSleep(choice: number): void {
  clear();
  if (choice === 0) return set(OFF);
  if (choice === SLEEP_END_OF_SURAH) {
    let armedAt = getPlaybackStatus().active?.surah ?? null;
    stopWatching = subscribePlayback(() => {
      const now = getPlaybackStatus().active?.surah ?? null;
      if (armedAt == null) armedAt = now;
      else if (now != null && now !== armedAt) fall();
    });
    return set({ minutes: choice, endsAt: null });
  }
  // A deadline and not a count: the page that set it may be gone. The
  // timeout lives as long as the JS context, which the playback keeps up.
  timer = setTimeout(fall, choice * 60_000);
  set({ minutes: choice, endsAt: Date.now() + choice * 60_000 });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const read = () => sleep;

export function useSleepTimer({ status }: { status: PlaybackStatus }) {
  const { minutes: sleepMinutes, endsAt: sleepEndsAt } = useSyncExternalStore(subscribe, read, read);
  /**
   * What the card is ABOUT, which is not the same as what is playing.
   *
   * Idle, it is about what pressing play would start, and it says so: where
   * they left off LISTENING, not reading. The two places are kept apart (see
   * `listenProgress`).
   */
  const idle = status.active == null;
  return { sleepMinutes, sleepEndsAt, chooseSleep, idle };
}
