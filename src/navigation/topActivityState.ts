/**
 * Whether the card over the top of the page (TopActivity) is open or is the
 * small pill it folds into.
 *
 * One answer for the whole app, not one per screen: every screen mounts its
 * own copy of the card, and a reader who folded it away on Today does not
 * want it open again on the Log.
 *
 * It opens by itself for news and for nothing else — a recitation that has
 * just begun, a download that has just started — and once for each. A queue
 * of downloads is one piece of news: between two of them nothing runs for a
 * moment, and a card that sprang open for every hadith pack would be the bar
 * nobody could get rid of.
 */
import { useSyncExternalStore } from 'react';

/** How long the open card stays when nobody touches it. */
export const FOLD_AFTER_MS = 5000;
/** A download that starts this soon after another is the same run of them. */
const SAME_RUN_MS = 10_000;

let open = false;
let playingTold = false;
let downloadTold = false;
let downloadEndedAt = Number.NEGATIVE_INFINITY;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (open === next) return;
  open = next;
  listeners.forEach(f => f());
}

export const openTopActivity = (): void => set(true);
export const foldTopActivity = (): void => set(false);
export const topActivityOpen = (): boolean => open;

function subscribe(f: () => void): () => void {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

export function useTopActivityOpen(): boolean {
  return useSyncExternalStore(subscribe, topActivityOpen, topActivityOpen);
}

/**
 * Said by the screen on show whenever something changes. `playing` and
 * `downloading` are what is going on; `shows…` whether this screen has a row
 * for it. The player's own page has none for the recitation, so the news
 * keeps until the reader is somewhere it can be told.
 */
export function noteTopActivity(
  now: { playing: boolean; showsPlaying: boolean; downloading: boolean; showsDownload: boolean },
  at: number = Date.now(),
): void {
  if (!now.playing) playingTold = false;
  if (!now.downloading) {
    if (downloadTold && downloadEndedAt === Number.NEGATIVE_INFINITY) downloadEndedAt = at;
  } else {
    if (at - downloadEndedAt > SAME_RUN_MS && downloadEndedAt !== Number.NEGATIVE_INFINITY) downloadTold = false;
    downloadEndedAt = Number.NEGATIVE_INFINITY;
  }
  let news = false;
  if (now.showsPlaying && !playingTold) {
    playingTold = true;
    news = true;
  }
  if (now.showsDownload && !downloadTold) {
    downloadTold = true;
    news = true;
  }
  if (news) set(true);
}

export function _resetTopActivityForTests(): void {
  open = false;
  playingTold = false;
  downloadTold = false;
  downloadEndedAt = Number.NEGATIVE_INFINITY;
}
