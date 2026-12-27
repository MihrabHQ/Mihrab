/**
 * The queue's own words: a track's id and what it says, its picture, the ayah after one.
 */
import { findSurah } from '../quran';
import { type RiwayahId } from '../riwayat';
import { queueRiwayah, ayahsIn } from './playback';

export type AyahRef = { surah: number; ayah: number };

// ── Queue building ───────────────────────────────────────────────────

/** Hard cap so repeat expansion can never build a pathological queue. */
export const MAX_QUEUE_TRACKS = 700;

export function trackId(surah: number, ayah: number, index: number): string {
  return `${surah}:${ayah}:${index}`;
}

export function parseTrackId(id: string): AyahRef | null {
  const m = /^(\d+):(\d+):\d+$/.exec(id);
  if (!m) return null;
  return { surah: Number(m[1]), ayah: Number(m[2]) };
}

/**
 * What the lock screen shows next to the transport.
 *
 * The app's own icon. A media notification with no artwork is a grey
 * rectangle and a line of text, and the phone's own player, the car and
 * the watch all reserve the space whether we fill it or not. There is
 * nothing to picture for a recitation — no cover exists — so the honest
 * thing to put there is the app it is coming from.
 *
 * The SQUARE icon, not the rounded one. Every player draws album art in
 * its own frame — the lock screen's card, the notification's thumbnail —
 * and rounds it itself. The rounded PNG had transparent corners, which
 * iOS composited onto the card's white, so the icon sat in a square with
 * four white corners on the lock screen.
 */
export const ARTWORK = require('../../../assets/app-icon-square.png');

export const LENGTH_SLACK_S = 2;

/** The ayah after this one, or null at 114:6. */
export function nextAyahRef(
  ref: AyahRef,
  riwayah: RiwayahId = queueRiwayah,
): AyahRef | null {
  if (!findSurah(ref.surah)) return null;
  if (ref.ayah < ayahsIn(ref.surah, riwayah))
    return { surah: ref.surah, ayah: ref.ayah + 1 };
  if (ref.surah >= 114) return null;
  return { surah: ref.surah + 1, ayah: 1 };
}
