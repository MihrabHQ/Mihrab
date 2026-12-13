/**
 * Which ayahs of a RECORDING recite an ayah of the READER's count.
 *
 * Both counts divide the same text: the Kufan (Ḥafṣ, Shuʿbah, IndoPak)
 * and the Madani (Warsh, Qālūn). A whole-surah recording heard by a reader
 * on the other count needs its ayahs mapped through the Ḥafṣ numbering
 * that `riwayahAudio.ts` keeps for the EveryAyah Warsh files; between two
 * readings that count alike, an ayah is itself.
 *
 * Shared by playback, which cuts the clips, and the boundary report, which
 * has to name the recording's own ayah.
 */
import { filesOf, riwayahAyahOf, sameAyahCount } from '../riwayahAudio';
import type { RiwayahId } from '../riwayat';

/** Which counts a Madani-numbered reading uses — the recording's or the reader's. */
export function countsMadani(riwayah: RiwayahId): boolean {
  return riwayah === 'warsh' || riwayah === 'qalun';
}

/**
 * The recording's own ayahs that recite this ayah of the READER'S count,
 * as [first, last] — or null when the ayah before already recited it all.
 *
 * Different counting schools (Kufan, Madani, Basri, Makki) divide the same
 * text at different boundaries. Between two readings that count alike, an
 * ayah is itself; otherwise we map through the Ḥafṣ (Kufan) numbering that
 * `riwayahAudio.ts` keeps for every non-Kufan count.
 */
export function recordedAyahs(
  reader: RiwayahId,
  recording: RiwayahId,
  surah: number,
  ayah: number,
  afterPrevious: boolean,
): [number, number] | null {
  if (sameAyahCount(reader, recording)) return [ayah, ayah];
  // First map the reader's ayah to its Ḥafṣ (Kufan) ayahs.
  const hafsFiles = filesOf(reader, surah, ayah, afterPrevious);
  if (hafsFiles.length === 0) return null;
  const hafsFirst = hafsFiles[0];
  const hafsLast = hafsFiles[hafsFiles.length - 1];
  // If the recording itself uses the Kufan (Ḥafṣ) count, we are done.
  if (sameAyahCount(recording, 'hafs')) return [hafsFirst, hafsLast];
  // Otherwise map the Ḥafṣ span into the recording's own count.
  const first = riwayahAyahOf(recording, surah, hafsFirst);
  const last = riwayahAyahOf(recording, surah, hafsLast, true);
  if (afterPrevious && ayah > 1) {
    const prevFiles = filesOf(reader, surah, ayah - 1, false);
    const prevHafsLast = prevFiles[prevFiles.length - 1];
    if (prevHafsLast !== undefined) {
      const before = riwayahAyahOf(recording, surah, prevHafsLast, true);
      // Two reader ayahs inside one recording ayah: heard with the first.
      if (before >= last) return null;
      return [Math.max(first, before + 1), last];
    }
  }
  return [first, last];
}

