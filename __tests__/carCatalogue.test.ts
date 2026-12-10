/**
 * Android Auto: the words the car's rows are drawn with, and where a juz begins.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { carCatalogue, carJuzStart, JUZ_STARTS_HAFS } from '../src/car/carCatalogue';
import { juzStarts } from '../src/quran/juzCheck';
import { findPageForAyah, pagesForRiwayah } from '../src/quran/pages';
import { SURAHS } from '../src/quran/quran';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('the catalogue', () => {
  const c = carCatalogue();

  it('names all 114 and all 30, in order', () => {
    expect(c.v).toBe(1);
    expect(c.surahs).toHaveLength(114);
    expect(c.juz).toHaveLength(30);
    expect(c.surahs[0].t).toContain('1.');
    expect(c.surahs[113].t).toContain('114.');
    for (const row of [...c.surahs, ...c.juz]) {
      expect(row.t.trim()).not.toBe('');
      expect(row.s.trim()).not.toBe('');
    }
  });

  it('has a row to press before anything was ever played', () => {
    // No listen yet: Carry on is not offered, and the row that is starts Al-Fātiḥah.
    expect(c.resume).toBeNull();
    expect(c.start.title.trim()).not.toBe('');
  });

  it('is read by the Kotlin side under the names it is written with', () => {
    const kt = read('android/app/src/main/java/com/prayer_times/CarCatalogue.kt');
    for (const key of ['"tabs"', '"listen"', '"quran"', '"folders"', '"surahs"', '"juz"', '"resume"', '"start"', '"title"', '"subtitle"', '"t"', '"s"']) {
      expect(kt).toContain(key);
    }
    expect(kt).toContain('it.optInt("v") == 1');
  });
});

describe('where a juz begins', () => {
  it('is thirty real ayahs, in order', () => {
    expect(JUZ_STARTS_HAFS).toHaveLength(30);
    let last = 0;
    for (const [surah, ayah] of JUZ_STARTS_HAFS) {
      expect(ayah).toBeGreaterThanOrEqual(1);
      expect(ayah).toBeLessThanOrEqual(SURAHS[surah - 1].ayahCount);
      const at = surah * 1000 + ayah;
      expect(at).toBeGreaterThan(last);
      last = at;
    }
  });

  it('is never later than the page rail says, and never more than a page before it', () => {
    // juzStarts answers with the first PAGE of a juz; the juz itself begins
    // on that page or part-way down the one before.
    const byPage = juzStarts(pagesForRiwayah());
    JUZ_STARTS_HAFS.forEach(([surah, ayah], i) => {
      const exact = findPageForAyah(surah, ayah);
      const rail = findPageForAyah(byPage[i].surah, byPage[i].ayah);
      expect(rail - exact).toBeGreaterThanOrEqual(0);
      expect(rail - exact).toBeLessThanOrEqual(1);
      expect(surah * 1000 + ayah).toBeLessThanOrEqual(byPage[i].surah * 1000 + byPage[i].ayah);
    });
  });

  it('is what "play juz 4" starts from', () => {
    expect(carJuzStart(4)).toEqual({ surah: 3, ayah: 93 });
    expect(carJuzStart(30)).toEqual({ surah: 78, ayah: 1 });
    expect(carJuzStart(31)).toBeNull();
  });
});
