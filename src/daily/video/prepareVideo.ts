/**
 * Getting a card video ready (docs/daily-cards-plan.md §8.2): which
 * reciters can be offered, the unit's recordings fetched and measured, and
 * the timeline built from them.
 *
 * WHO RECITES. Per-ayah recordings only in the first version (D35): a
 * whole-surah file would mean downloading a surah to make a 20-second
 * video and cutting inside it. And only reciters of the riwāyah the card's
 * Arabic is in: a Warsh page is recited in Warsh, never a Ḥafṣ voice under
 * Warsh text.
 *
 * THE AUDIO comes through the reader's own store (`prefetchAyahAudio`, the
 * same three attempts and fall-back transport as playback): only the
 * unit's files, after the tap that asks for them, and from the cache when
 * already there. JavaScript cannot read an MP3's length, so the native
 * module measures them.
 */
import NativeMihrabCardVideo from '../../native/specs/NativeMihrabCardVideo';
import { prefetchAyahAudio } from '../../quran/audio/audioStore';
import { RECITERS, findReciter, type Reciter } from '../../quran/audio/reciters';
import { getTimings } from '../../quran/audio/useWordTiming';
import { filesOf } from '../../quran/riwayahAudio';
import type { RiwayahId } from '../../quran/riwayat';
import { buildTimeline, type Timeline } from './timeline';
import { sure } from '../../utils/sure';

/** The reciters a card in `riwayah` can be recited by in a video. */
export function videoReciters(riwayah: RiwayahId): Reciter[] {
  return RECITERS.filter(r => (r.riwayah ?? 'hafs') === riwayah && !r.surahFiles);
}

/** The reader's reciter where they recite this riwāyah per ayah; else the first that does; else null (no video). */
export function defaultVideoReciter(riwayah: RiwayahId, readerReciterId: string): Reciter | null {
  const offered = videoReciters(riwayah);
  return offered.find(r => r.id === readerReciterId) ?? offered[0] ?? null;
}

/** The Ḥafṣ files the reader's ayat `from`–`to` play, in order, as playback queues them. */
export function unitFiles(riwayah: RiwayahId, surah: number, from: number, to: number): number[] {
  const out: number[] = [];
  for (let a = from; a <= to; a++) out.push(...filesOf(riwayah, surah, a, a > from));
  return out;
}

export type PreparedVideo = { timeline: Timeline; audio: string[]; reciter: Reciter; wordTimings: boolean };

export class VideoPrepareError extends Error {
  constructor(
    readonly reason: 'noModule' | 'audio' | 'durations',
    message: string,
  ) {
    super(message);
  }
}

export async function prepareVideo(opts: {
  riwayah: RiwayahId;
  surah: number;
  from: number;
  to: number;
  reciterId: string;
  /** Asked after each file, for a progress line. */
  onFile?: (done: number, of: number) => void;
}): Promise<PreparedVideo> {
  const video = NativeMihrabCardVideo;
  if (!video) throw new VideoPrepareError('noModule', 'no MihrabCardVideo module');
  const reciter = findReciter(opts.reciterId);
  const files = unitFiles(opts.riwayah, opts.surah, opts.from, opts.to);
  const paths: string[] = [];
  for (const h of files) {
    const p = await prefetchAyahAudio(reciter.id, opts.surah, h);
    if (!p) throw new VideoPrepareError('audio', `${opts.surah}:${h} could not be fetched`);
    paths.push(p);
    opts.onFile?.(paths.length, files.length);
  }
  const lengths = (await video.durations(JSON.stringify(paths))) as number[];
  const byFile = new Map<number, number>();
  files.forEach((h, i) => {
    const ms = lengths[i] ?? 0;
    if (ms > 0) byFile.set(h, ms);
  });
  // Word timings: quran-align, Ḥafṣ only, for reciters that have them.
  const timed = opts.riwayah === 'hafs' && reciter.hasTimings;
  const timings = timed ? await getTimings(reciter.id).catch(() => null) : null;
  const timeline = buildTimeline({ riwayah: opts.riwayah, surah: opts.surah, from: opts.from, to: opts.to, durationOf: h => byFile.get(h), timings });
  if (!timeline) throw new VideoPrepareError('durations', 'a recording could not be measured');
  // The timeline's audio is the files in the order played, which is `files`.
  return { timeline, audio: timeline.audio.map(a => sure(paths[files.indexOf(a.hafsAyah)], `the recording of ayah ${a.hafsAyah}`)), reciter, wordTimings: timeline.words.length > 0 };
}
