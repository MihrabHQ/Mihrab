/**
 * A unit in the reader's own riwāyah (docs/daily-cards-plan.md §1.7).
 *
 * Every pick, unit and tafsir group is stored in the Ḥafṣ (Kufan) count,
 * and so is every translation and tafsir the app reads. The card shows the
 * reader's muṣḥaf, and Warsh and Qālūn (Madani count), al-Dūrī and al-Sūsī
 * (the Dūrī print's count) and al-Bazzī and Qunbul (Makki count) divide the
 * same text into different ayat. This is the one place between the two,
 * and it adds no table: it is the playback's own mapping (#83,
 * `src/quran/riwayahAudio.ts`).
 *
 *   • The reader's ayat are the riwāyah ayat holding the unit's first and
 *     last Ḥafṣ ayah; the last takes the LATER half of a split, so the
 *     unit keeps its last words.
 *   • What is shown beside them (translation, tafsir) is the union of
 *     `meaningSpan` over those ayat. Where a riwāyah ayah merges two Ḥafṣ
 *     ayat and only one was in the unit, that is wider than the unit: the
 *     whole riwāyah ayah is shown, and its whole meaning beside it, never
 *     half an ayah and never text without its meaning. `widened` says so,
 *     and the card checks the wider span still fits.
 *   • Al-Fātiḥah's first ayah in a count that does not number the basmalah
 *     follows `meaningSpan`'s own rule: its meaning is Ḥafṣ 1:2.
 */
import { meaningSpan, riwayahAyahOf } from '../quran/riwayahAudio';
import type { RiwayahId } from '../quran/riwayat';

export type RiwayahUnit = {
  /** The reader's own ayah numbers: what the card shows and its header says. */
  from: number;
  to: number;
  /** The Ḥafṣ ayat whose translation and tafsir go beside them. */
  meaning: readonly [number, number];
  /** True where the meaning reaches past the Ḥafṣ unit (a merge at its edge). */
  widened: boolean;
};

export function unitInRiwayah(riwayah: RiwayahId, surah: number, hafsFrom: number, hafsTo: number): RiwayahUnit {
  const from = riwayahAyahOf(riwayah, surah, hafsFrom);
  const to = riwayahAyahOf(riwayah, surah, hafsTo, true);
  let mFrom = Infinity;
  let mTo = -Infinity;
  for (let a = from; a <= to; a++) {
    const [f, t] = meaningSpan(riwayah, surah, a);
    mFrom = Math.min(mFrom, f);
    mTo = Math.max(mTo, t);
  }
  return { from, to, meaning: [mFrom, mTo], widened: mFrom < hafsFrom || mTo > hafsTo };
}
