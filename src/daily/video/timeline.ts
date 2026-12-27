/**
 * A card video's timeline (docs/daily-cards-plan.md §8.1, §8.2, §12.10
 * step 2): when each screen shows, which recordings play when, and when
 * each word is recited. Pure: the lengths of the recordings come in from
 * the native side (`MihrabCardVideo.durations`), because JavaScript cannot
 * read an MP3's length.
 *
 * THE PACING (§8.1). An opening breath of 0.8 s (the background already
 * drifting), then the recordings back to back, then a hold of 1.2 s so the
 * last ayah lingers. Each screen after the first cross-fades in over
 * 350 ms **starting as its ayah's audio starts**, never before, and the
 * outgoing screen fades out over the same span.
 *
 * THE FIRST SCREEN IS THERE FROM THE FIRST FRAME, through the breath. It
 * used to appear with its audio, with no fade: 0.8 s of bare background
 * and then the ayah all at once, and a story's or reel's cover (its first
 * frame) was a picture with nothing on it. The recitation still starts
 * after the breath, and the words are lit from there.
 *
 * THE READER'S AYAT (§8.2). The video runs in the reader's riwāyah's ayat;
 * the files for each are `filesOf(riwayah, surah, ayah, afterPrevious)`,
 * exactly as playback queues them (#83). EveryAyah cuts its files by the
 * Ḥafṣ count, so:
 *   - an ayah that merges Ḥafṣ ayat shows for the sum of its files;
 *   - an ayah split inside one Ḥafṣ file has no time of its own: it gets
 *     no files of its own, and shares the screen of the ayah before it.
 *     No boundary is ever guessed inside a recording.
 *
 * WORDS. quran-align's timings are Ḥafṣ only (keyed "surah:ayah", each
 * segment [wordStart, wordEnd, startMs, endMs] within its file), so words
 * are timed for Ḥafṣ alone; elsewhere the screen changes at the ayah.
 *
 * THE CAP (D14): 10 ayat or 3 minutes. Over it, `over` says which, and the
 * editor does not offer the video for that range.
 */
import { filesOf } from '../../quran/riwayahAudio';
import type { RiwayahId } from '../../quran/riwayat';

export const OPENING_MS = 800;
export const HOLD_MS = 1200;
export const FADE_MS = 350;
export const MAX_AYAT = 10;
export const MAX_MS = 180_000;

export type TimelineScreen = {
  /** The reader's ayat on this screen (two where a split shares a file). */
  ayat: number[];
  /** The Ḥafṣ files it plays. */
  files: number[];
  /** 0 for the first screen; for the others, when their audio starts. */
  startMs: number;
  /** Includes the outgoing fade: the next screen's start + FADE_MS, or the end. */
  endMs: number;
  /** 0 for the first screen, which is there from the first frame; FADE_MS after. */
  fadeInMs: number;
  /** FADE_MS where another screen follows; 0 for the last. */
  fadeOutMs: number;
};

export type TimelineAudio = { hafsAyah: number; startMs: number; durationMs: number };

export type TimelineWord = {
  screen: number;
  hafsAyah: number;
  /** quran-align's word index within the Ḥafṣ ayah (from 0). */
  word: number;
  startMs: number;
  endMs: number;
};

export type Timeline = {
  surah: number;
  screens: TimelineScreen[];
  audio: TimelineAudio[];
  words: TimelineWord[];
  audioStartMs: number;
  durationMs: number;
  /** Over the cap (D14), and which way; null when the video may be made. */
  over: 'ayat' | 'length' | null;
};

type Timings = { [key: string]: number[][] } | null | undefined;

/**
 * The timeline for the reader's ayat `from`–`to` of `surah`, or null when a
 * file's length is not known (not yet downloaded).
 */
export function buildTimeline(opts: {
  riwayah: RiwayahId;
  surah: number;
  from: number;
  to: number;
  /** A Ḥafṣ ayah's recording length in ms, or undefined when not known. */
  durationOf: (hafsAyah: number) => number | undefined;
  timings?: Timings;
}): Timeline | null {
  const { riwayah, surah, from, to, durationOf, timings } = opts;
  const screens: TimelineScreen[] = [];
  const audio: TimelineAudio[] = [];
  const words: TimelineWord[] = [];
  let t = OPENING_MS;

  for (let a = from; a <= to; a++) {
    const files = filesOf(riwayah, surah, a, a > from);
    if (files.length === 0) {
      // The second half of a split: heard in the file the screen before
      // already plays, so it joins that screen.
      screens[screens.length - 1]?.ayat.push(a);
      continue;
    }
    const screen: TimelineScreen = { ayat: [a], files, startMs: screens.length ? t : 0, endMs: 0, fadeInMs: screens.length ? FADE_MS : 0, fadeOutMs: 0 };
    for (const h of files) {
      const d = durationOf(h);
      if (d == null || !(d > 0)) return null;
      audio.push({ hafsAyah: h, startMs: t, durationMs: d });
      if (riwayah === 'hafs') {
        for (const seg of timings?.[`${surah}:${h}`] ?? []) {
          const [word, , from = NaN, until = NaN] = seg;
          if (word === undefined || !(until > from)) continue;
          words.push({ screen: screens.length, hafsAyah: h, word, startMs: t + from, endMs: t + Math.min(until, d) });
        }
      }
      t += d;
    }
    screens.push(screen);
  }
  if (!screens.length) return null;

  const durationMs = t + HOLD_MS;
  for (const [i, screen] of screens.entries()) {
    const next = screens[i + 1];
    screen.endMs = next ? next.startMs + FADE_MS : durationMs;
    screen.fadeOutMs = next ? FADE_MS : 0;
  }
  const ayatCount = to - from + 1;
  const over = ayatCount > MAX_AYAT ? 'ayat' : durationMs > MAX_MS ? 'length' : null;
  return { surah, screens, audio, words, audioStartMs: OPENING_MS, durationMs, over };
}

/** The screen showing at `ms` (the incoming one during a cross-fade), or -1. */
export function screenAt(tl: Timeline, ms: number): number {
  for (let i = tl.screens.length - 1; i >= 0; i--) if (ms >= (tl.screens[i]?.startMs ?? Infinity)) return i;
  return -1;
}

/** The word being recited at `ms`, or null. */
export function wordAt(tl: Timeline, ms: number): TimelineWord | null {
  return tl.words.find(w => ms >= w.startMs && ms < w.endMs) ?? null;
}
