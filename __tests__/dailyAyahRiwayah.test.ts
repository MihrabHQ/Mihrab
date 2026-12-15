/**
 * A unit in the reader's own riwāyah (src/daily/riwayahUnit.ts,
 * docs/daily-cards-plan.md §1.7).
 *
 * The expected numbers were read off the app's own ayah maps on 2026-12-15,
 * not written from memory. Every pick in the list is also mapped into every
 * riwāyah, so a pick that would land on the wrong ayah anywhere fails here.
 */
import LIST from '../src/quran/daily-list.json';
import type { DailyAyahPick } from '../src/quran/dailyAyah';
import { filesOf } from '../src/quran/riwayahAudio';
import { SURAHS } from '../src/quran/quran';
import type { RiwayahId } from '../src/quran/riwayat';
import { unitInRiwayah } from '../src/daily/riwayahUnit';

const OTHERS: RiwayahId[] = ['warsh', 'qalun', 'duri', 'susi', 'bazzi', 'qunbul', 'shubah'];
/** The four that do not number al-Fātiḥah's basmalah. */
const NO_BASMALAH: RiwayahId[] = ['warsh', 'qalun', 'duri', 'susi'];
/** The six whose count is not the Kufan one. */
const NON_KUFAN: RiwayahId[] = ['warsh', 'qalun', 'duri', 'susi', 'bazzi', 'qunbul'];

describe('a unit in another count', () => {
  it('is itself in Ḥafṣ, and in Shuʿbah, which counts as Ḥafṣ does', () => {
    for (const r of ['hafs', 'shubah'] as RiwayahId[]) {
      expect(unitInRiwayah(r, 2, 285, 286)).toEqual({ from: 285, to: 286, meaning: [285, 286], widened: false });
    }
  });

  it('moves the numbers: Ḥafṣ 2:285–286 is 2:284–285 in the six non-Kufan counts, with the same meaning', () => {
    for (const r of NON_KUFAN) {
      expect(unitInRiwayah(r, 2, 285, 286)).toEqual({ from: 284, to: 285, meaning: [285, 286], widened: false });
    }
  });

  it('widens to the whole ayah where one riwāyah ayah holds two Ḥafṣ ones (an-Nāziʿāt 37–38)', () => {
    for (const r of NON_KUFAN) {
      // Either half alone is the one riwāyah ayah 79:37, and its whole meaning.
      expect(unitInRiwayah(r, 79, 37, 37)).toEqual({ from: 37, to: 37, meaning: [37, 38], widened: true });
      expect(unitInRiwayah(r, 79, 38, 38)).toEqual({ from: 37, to: 37, meaning: [37, 38], widened: true });
      expect(unitInRiwayah(r, 79, 37, 38).widened).toBe(false);
    }
  });

  it('keeps both halves where one Ḥafṣ ayah is two riwāyah ayat (al-Fātiḥah 7)', () => {
    for (const r of NO_BASMALAH) {
      expect(unitInRiwayah(r, 1, 7, 7)).toEqual({ from: 6, to: 7, meaning: [7, 7], widened: false });
    }
  });

  it('gives al-Fātiḥah 2–4 its own meaning where the basmalah is not numbered', () => {
    for (const r of NO_BASMALAH) {
      expect(unitInRiwayah(r, 1, 2, 4)).toEqual({ from: 1, to: 3, meaning: [2, 4], widened: false });
    }
  });

  it('maps every ayah of the Quran, in every riwāyah, onto at least one ayah, whose meaning holds it', () => {
    for (const r of OTHERS) {
      for (const s of SURAHS) {
        for (let a = 1; a <= s.ayahCount; a++) {
          // Al-Fātiḥah's basmalah has no ayah of its own where it is not
          // numbered; the list refuses a unit that starts there.
          if (s.number === 1 && a === 1 && NO_BASMALAH.includes(r)) continue;
          const u = unitInRiwayah(r, s.number, a, a);
          expect(u.from).toBeGreaterThanOrEqual(1);
          expect(u.to).toBeGreaterThanOrEqual(u.from);
          expect(u.meaning[0]).toBeLessThanOrEqual(a);
          expect(u.meaning[1]).toBeGreaterThanOrEqual(a);
        }
      }
    }
  });

  it('agrees with playback: the files a riwāyah unit is recited in hold the unit\'s meaning', () => {
    for (const r of NON_KUFAN) {
      for (const [s, from, to] of [[2, 285, 286], [79, 37, 38], [1, 2, 4], [2, 1, 5]] as const) {
        const u = unitInRiwayah(r, s, from, to);
        const files = new Set<number>();
        for (let a = u.from; a <= u.to; a++) for (const f of filesOf(r, s, a, a > u.from)) files.add(f);
        for (let h = u.meaning[0]; h <= u.meaning[1]; h++) expect(files.has(h)).toBe(true);
      }
    }
  });
});

describe('every pick in the list', () => {
  const picks = LIST.picks as unknown as DailyAyahPick[];

  it('maps into every riwāyah with its whole meaning beside it, within the cap or marked', () => {
    for (const p of picks) {
      const [from, to] = p.unit ?? [p.a, p.a];
      for (const r of OTHERS) {
        const u = unitInRiwayah(r, p.s, from, to);
        expect(u.meaning[0]).toBeLessThanOrEqual(from);
        expect(u.meaning[1]).toBeGreaterThanOrEqual(to);
        // A widening of more than one Ḥafṣ ayah on either side would mean the
        // mapping found the wrong ayah, not a merge at the edge.
        expect(from - u.meaning[0]).toBeLessThanOrEqual(1);
        expect(u.meaning[1] - to).toBeLessThanOrEqual(1);
      }
    }
  });
});
