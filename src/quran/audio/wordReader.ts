/**
 * THE WORD READER — hold a word, hear it.
 *
 * A finger held on the Ḥafṣ page picks the word under it; sliding picks
 * another; lifting reads the one it is on, alone, and stops. That is the
 * whole feature. This module is its state, and the reader surfaces call
 * three things into it: `hold` when the finger lands (and again for every
 * word it slides onto), `release` when it lifts, `cancel` when the
 * gesture is taken away by something else.
 *
 * WHAT A HOLD DOES, besides lighting the word:
 *
 *   • Pauses the recitation, if one is playing, and remembers that it did.
 *     Two voices at once is not a feature. The recitation resumes when the
 *     word has been heard — or when the hold ends without one, or when the
 *     word cannot be had within `WORD_WAIT_MS`. On a Mac the pause waits
 *     for the word itself (`HoldOptions.pauseOnRead`): a pointer that
 *     holds and then drags is turning a page, and must not stop the
 *     recitation on the way.
 *   • Fetches the ayah's audio for the word reader's reciter, so the word
 *     can be played the moment the finger lifts rather than after a round
 *     trip. Sliding onto a new ayah fetches that one; the fetch already in
 *     flight is left to finish, since it fills a file that stays useful.
 *   • Loads the reciter's timings, once.
 *
 * WHAT A RELEASE DOES: waits for the audio and the timings (usually both
 * are already here), finds the segment that carries this word, plays it
 * with the `WordPlayer`, keeps the word lit until it is heard. A word with
 * no segment — a pause mark, an ayah the alignment skipped — plays
 * nothing. Offline with nothing on disk: nothing plays, and `onSilent`
 * says why, once per hold.
 *
 * The lit word rides the same store the recitation's word highlight uses
 * (`activeWordStore`), so the page lights it exactly as it lights a
 * recited word — and there is no second highlight to keep in step with the
 * first. The two never collide: the recitation is paused for as long as
 * the hold lasts.
 */
import type { MushafWord } from '../mushafLayout';
import { publishActiveWord } from './activeWordStore';
import { localAudioPathIfAny, prefetchAyahAudio } from './audioStore';
import { getPlaybackStatus, pausePlayback, resumePlayback } from './playback';
import { DEFAULT_RECITER_ID, findReciter, RECITERS, type Reciter } from './reciters';
import { getTimings } from './useWordTiming';
import { WordPlayer } from '../../native/WordPlayer';
import { getQuranState, subscribeQuranState } from '../quranState';
import { useSyncExternalStore } from 'react';

/**
 * Is the word reader on? A boolean out of the store, so a page surface
 * that asks re-renders when the switch moves and not on every page turn.
 */
export function useWordReaderEnabled(): boolean {
  return useSyncExternalStore(
    subscribeQuranState,
    () => getQuranState().prefs.wordReader,
    () => false,
  );
}

/** A quran-align segment: [firstWordIndex, lastWordIndex, startMs, endMs]. */
type Segment = number[];

/** Why a release played nothing. */
export type WordReaderSilence = 'offline' | 'no-timing';

/** The reciters who can read one word: those with word timings. */
export function timedReciters(): Reciter[] {
  return RECITERS.filter(r => r.hasTimings);
}

/**
 * Who reads the word. The chosen one when it is chosen and timed; else
 * the recitation's reciter when timed; else the default. Never untimed.
 */
export function wordReaderReciterId(
  prefs: { wordReaderReciterId: string; reciterId: string } = getQuranState().prefs,
): string {
  for (const id of [prefs.wordReaderReciterId, prefs.reciterId, DEFAULT_RECITER_ID]) {
    if (id && findReciter(id).id === id && findReciter(id).hasTimings) return id;
  }
  return timedReciters()[0]?.id ?? DEFAULT_RECITER_ID;
}

/** The segment carrying `position` (1-based, as the layout counts). */
export function segmentForWord(
  segments: readonly Segment[] | undefined,
  position: number,
): { startMs: number; endMs: number } | null {
  if (!segments) return null;
  const index = position - 1;
  for (const seg of segments) {
    if (seg.length < 4) continue;
    // quran-align's word range is [start, end): `[0, 1, …]` is word 0
    // alone, and `[3, 5, …]` two words the aligner could not tell apart.
    // A degenerate `[n, n, …]` is read as word n, so a range written the
    // other way round by hand still lands.
    const [first = NaN, after = NaN, from = NaN, until = NaN] = seg;
    const end = after > first ? after : first + 1;
    if (index >= first && index < end && until > from) {
      return { startMs: from, endMs: until };
    }
  }
  return null;
}

type Held = {
  word: MushafWord;
  reciterId: string;
  /** A hold on the page, or a word the āyah sheet reads (`speakWord`). */
  source: WordReaderSource;
  /** Resolves to the ayah file on disk, or null when it cannot be had. */
  audio: Promise<string | null>;
};

/**
 * How long a release waits for the ayah's audio and the timings before it
 * gives the word up. Usually both are on hand; when the word is in an
 * ayah not downloaded, the audio is a download, and a download is allowed
 * three tries of a minute each. The recitation was paused for the word,
 * and minutes of a paused player with nothing said is what was reported
 * from a Mac: past this, nothing is read, the notice says "offline", and
 * the recitation goes on. The download carries on too, so the next hold
 * on that ayah has it.
 */
export const WORD_WAIT_MS = 5000;
/**
 * Beyond the word's own length, how long `WordPlayer.play` is given to
 * answer. It answers when the slice has been heard; this is the net under
 * a native player that does not answer at all (iOS did not, for a file it
 * could not open), so the recitation it paused is never left behind it.
 */
export const WORD_PLAY_SLACK_MS = 3000;

let held: Held | null = null;
/** A released word still being fetched or read: it stays lit meanwhile. */
let reading = false;
/** The recitation was playing when the hold began, and was paused by us. */
let pausedRecitation = false;
/**
 * This hold leaves the recitation playing until a word is actually read
 * (`HoldOptions.pauseOnRead`). Cleared with the hold.
 */
let pauseOnRead = false;
/** Distinguishes the release in flight from one that was superseded. */
let generation = 0;
let onSilentListener: ((why: WordReaderSilence) => void) | null = null;
const silentListeners = new Set<(why: WordReaderSilence) => void>();
const readListeners = new Set<(word: MushafWord) => void>();

export type WordReaderSource = 'page' | 'sheet';

/** The reader surface's chance to say why nothing played. */
export function onWordReaderSilent(fn: ((why: WordReaderSilence) => void) | null): void {
  onSilentListener = fn;
}

/**
 * Told too when a release plays nothing, beside the notice: the word-study
 * chip stands aside while the notice says why (`WordReaderChip`).
 */
export function subscribeWordReaderSilent(fn: (why: WordReaderSilence) => void): () => void {
  silentListeners.add(fn);
  return () => {
    silentListeners.delete(fn);
  };
}

/**
 * Told once per hold on the page, when the finger lifts, with the word it
 * was on — whether or not anything will play. Not for a word the āyah
 * sheet reads. The listener looks the word up; this module stays free of
 * UI and of the word-study store.
 */
export function onWordReaderRead(fn: (word: MushafWord) => void): () => void {
  readListeners.add(fn);
  return () => {
    readListeners.delete(fn);
  };
}

function silent(why: WordReaderSilence): void {
  onSilentListener?.(why);
  for (const l of [...silentListeners]) l(why);
}

function fetchAyah(reciterId: string, word: MushafWord): Promise<string | null> {
  return localAudioPathIfAny(reciterId, word.surah, word.ayah)
    .then(local => local ?? prefetchAyahAudio(reciterId, word.surah, word.ayah))
    .catch(() => null);
}

/** Is the reader mid-hold or mid-word? */
export function isWordReaderBusy(): boolean {
  return held != null || reading;
}

export type HoldOptions = {
  /**
   * Leave the recitation playing while the word is held, and pause it only
   * if a word is then read. A Mac's pointer holds and then drags to turn
   * a page; a hold that turns out to be that (`WordReaderSurface`) must
   * not have stopped the recitation on its way.
   */
  pauseOnRead?: boolean;
};

/**
 * The finger is on `word` — landed there, or slid there. Idempotent for
 * the same word; a different word relights and, on a new ayah, refetches.
 */
export function hold(
  word: MushafWord,
  source: WordReaderSource = 'page',
  options: HoldOptions = {},
): void {
  if (word.isEnd) return;
  const reciterId = held?.reciterId ?? wordReaderReciterId();
  if (!held) {
    generation += 1;
    void WordPlayer.stop();
    pauseOnRead = options.pauseOnRead === true;
    const status = getPlaybackStatus();
    if (status.playing && !pauseOnRead) {
      pausedRecitation = true;
      void pausePlayback();
    }
    void getTimings(reciterId);
    held = { word, reciterId, source, audio: fetchAyah(reciterId, word) };
  } else {
    const same = held.word.surah === word.surah && held.word.ayah === word.ayah;
    if (same && held.word.position === word.position) return;
    held = {
      word,
      reciterId,
      source: held.source,
      audio: same ? held.audio : fetchAyah(reciterId, word),
    };
  }
  publishActiveWord({ surah: word.surah, ayah: word.ayah, wordIndex: word.position - 1 });
}

/**
 * `p`'s answer, or null once `ms` have passed without one. A rejection is
 * null too. Never rejects, and never waits longer than `ms`: what holds
 * the recitation paused has to end.
 */
function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), ms);
    p.then(
      v => {
        clearTimeout(timer);
        resolve(v);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

function settle(): void {
  publishActiveWord(null);
  pauseOnRead = false;
  if (pausedRecitation) {
    pausedRecitation = false;
    void resumePlayback();
  }
}

/** The finger lifted: read the word it was on. */
export async function release(): Promise<void> {
  const current = held;
  held = null;
  if (!current) return;
  const mine = ++generation;
  const { word, reciterId } = current;
  if (current.source === 'page') for (const l of [...readListeners]) l(word);
  reading = true;
  try {
    const ready = await within(
      Promise.all([current.audio, getTimings(reciterId)]),
      WORD_WAIT_MS,
    );
    if (mine !== generation) return; // a new hold took over meanwhile
    const [path, timings] = ready ?? [null, null];
    const segment = segmentForWord(timings?.[`${word.surah}:${word.ayah}`], word.position);
    if (!path) {
      silent('offline');
      return;
    }
    if (!segment) {
      silent('no-timing');
      return;
    }
    // A hold that left the recitation playing pauses it now, for the word
    // that is about to be heard — and only then.
    if (pauseOnRead && !pausedRecitation && getPlaybackStatus().playing) {
      pausedRecitation = true;
      await pausePlayback().catch(() => undefined);
      if (mine !== generation) return;
    }
    await within(
      WordPlayer.play(path, segment.startMs, segment.endMs),
      segment.endMs - segment.startMs + WORD_PLAY_SLACK_MS,
    );
  } finally {
    if (mine === generation) {
      reading = false;
      settle();
    }
  }
}

/** The gesture was taken away (a scroll won, the page unmounted): nothing plays. */
export function cancel(): void {
  if (!held && !reading) return;
  held = null;
  reading = false;
  generation += 1;
  void WordPlayer.stop();
  settle();
}

export function _resetWordReaderForTests(): void {
  held = null;
  reading = false;
  pausedRecitation = false;
  pauseOnRead = false;
  generation += 1;
  onSilentListener = null;
  silentListeners.clear();
  readListeners.clear();
}
