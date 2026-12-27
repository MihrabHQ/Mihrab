/**
 * What a reciter's files weigh.
 */
import { findReciter, type Reciter } from './reciters';
import { surahRecitationBytes } from './surahRecitation';

// ── Whole-surah recitations ──────────────────────────────────────────
//
// One file per surah (SURAH_FILE_RECITERS), played from the device only:
// the download is the whole recitation, 114 files and one to three and a
// half gigabytes, and it goes through the same manager, notification and
// space check as any reciter. What differs is the size of a file — up to
// two hundred megabytes for al-Baqarah — which changes three things:
//
//   • progress is counted in MEGABYTES, not files: a bar that sits at 0%
//     for the minute al-Baqarah takes reads as a stall;
//   • the deadline is on SILENCE, not on the whole file: no fixed time is
//     right for both an-Nās and al-Baqarah, and a file still arriving is
//     not a file to give up on;
//   • the fallback transport takes the file in PIECES: a file of two
//     hundred megabytes cannot be held as a base64 string on a phone, so
//     on a network where the streaming transport never works (the
//     emulator's NAT, some proxies) RN's own fetch asks for eight
//     megabytes at a time with a Range header and appends each to the file
//     on disk — any surah, at the cost of a little speed.

/** One megabyte, as the download counts it — the same MB every size label prints. */
export const AUDIO_MB = 1024 * 1024;

export const MB = AUDIO_MB;

/**
 * The bitrate the reciter's files were encoded at, from the folder name.
 *
 * Every EveryAyah folder ends in it — `Husary_128kbps`, `Ghamadi_40kbps` —
 * and the spread is wide enough to matter: the same book is 1.4 GB in one
 * voice and 350 MB in another. Someone deciding whether to put this on
 * their phone is really asking about that number, so it is worth reading
 * rather than assuming.
 */
export function reciterBitrateKbps(reciter: Reciter): number {
  const match = /_(\d+)kbps$/.exec(reciter.folder);
  const kbps = match ? Number(match[1]) : NaN;
  // 64 is the middle of the catalog and the safe thing to say when a
  // folder ever stops following the convention.
  return Number.isFinite(kbps) && kbps > 0 ? kbps : 64;
}

/**
 * Roughly how long a whole recitation runs, in hours.
 *
 * Murattal readings of the whole book sit between about twenty and thirty
 * hours depending on the reciter's pace, and nothing in the catalog
 * carries its own duration. Twenty-four is the middle of that, and every
 * number derived from it is presented as "about" for exactly this reason —
 * it is the right order of magnitude for deciding whether a download fits
 * on a phone, and it is not a promise.
 */
const RECITATION_HOURS = 24;

/** About how many bytes a reciter's whole Quran will take. */
export function estimatedReciterBytes(reciterId: string): number {
  // A whole-surah recitation's size is known to the byte: it was measured
  // when its boundaries were (tools/surah-audio/align.py).
  const exact = surahRecitationBytes(reciterId);
  if (exact != null) return exact;
  const kbps = reciterBitrateKbps(findReciter(reciterId));
  return Math.round((RECITATION_HOURS * 3600 * kbps * 1000) / 8);
}
