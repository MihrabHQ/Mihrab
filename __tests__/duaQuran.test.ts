/**
 * The duas in the words of the Qur'an are the app's own muṣḥaf text, mark
 * for mark (#179): a letter or a vowel of the Qur'an is never ours to type.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { categoriesOf, DUAS, duasByCategory, findDua } from '../src/duas/duas';
import { duaSourceLink, verseOf } from '../src/duas/duaSource';
import { QURAN_DUAS } from '../src/duas/quranDuas';
import DUA_HADITH from '../src/duas/duaHadith.json';
import { findSurah } from '../src/quran/quran';

const ayahs = (surah: number): string[] =>
  JSON.parse(readFileSync(path.join(__dirname, '..', 'assets/quran/surahs', `${String(surah).padStart(3, '0')}.json`), 'utf8')).arabic;

describe('the Quranic duas', () => {
  it.each(QURAN_DUAS.map(d => [d.id, d] as const))('%s is its ayahs, mark for mark', (_id, dua) => {
    const verse = verseOf(dua.source)!;
    expect(verse).not.toBeNull();
    const parts = dua.arabic.split(/ \uFD3F[٠-٩]+\uFD3E ?/);
    expect(parts).toHaveLength(verse.to - verse.from + 1);
    parts.forEach((part, i) => {
      const words = ` ${ayahs(verse.surah)[verse.from + i - 1]} `;
      expect(words).toContain(` ${part} `);
      // Only the first may begin inside its ayah, and only the last end there.
      if (i > 0) expect(words.trim().startsWith(part)).toBe(true);
      if (i < parts.length - 1) expect(words.trim().endsWith(part)).toBe(true);
    });
    expect(dua.source).toBe(`Quran ${verse.surah}:${verse.from}${verse.to > verse.from ? `–${verse.to}` : ''}`);
  });

  it('are shown with the ones that were here before, each once', () => {
    const ids = duasByCategory('quran').map(d => d.id);
    expect(ids).toContain('guidance_rabbana_atina');
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of duasByCategory('quran')) expect(verseOf(d.source)).not.toBeNull();
  });
});

describe('where a source opens', () => {
  it('reads an ayah, a run of them, and nothing else', () => {
    expect(verseOf('Quran 3:191–194')).toEqual({ surah: 3, from: 191, to: 194 });
    expect(verseOf('Quran 2:201, Sahih al-Bukhari 6389')).toEqual({ surah: 2, from: 201, to: 201 });
    expect(verseOf('Sahih Muslim 2720')).toBeNull();
  });

  it('names ayahs that exist', () => {
    for (const d of DUAS) {
      const v = verseOf(d.source);
      if (v) expect(findSurah(v.surah)!.ayahCount).toBeGreaterThanOrEqual(v.to);
    }
  });

  it('opens a hadith by its row, never by the number on the card', () => {
    expect(duaSourceLink(findDua('prayer_open_distance')!)).toEqual({ kind: 'hadith', id: 'b:bukhari:701', cited: 'Sahih al-Bukhari 744' });
    for (const [id, link] of Object.entries(DUA_HADITH)) {
      expect(findDua(id)).toBeTruthy();
      expect(link).toMatch(/^b:(bukhari|muslim|abudawud|tirmidhi|nasai|ibnmajah|malik):\d+$/);
    }
  });

  it('says how the card cites it, for the page whose edition numbers it otherwise', () => {
    for (const d of DUAS) {
      const link = duaSourceLink(d);
      if (link?.kind === 'hadith') expect(d.source).toContain(link.cited || 'never');
    }
  });

  it('opens nothing where the library does not serve the hadith', () => {
    for (const d of DUAS) if (/weak by/.test(d.source)) expect(duaSourceLink(d)).toBeNull();
  });
});

describe('a dua in two groups', () => {
  it('is after the group’s own, and one card', () => {
    const ids = duasByCategory('fasting').map(d => d.id);
    expect(ids.slice(-2)).toEqual(['forgiveness_laylat_al_qadr', 'weather_new_moon']);
    expect(categoriesOf(findDua('weather_new_moon')!)).toEqual(['weather', 'fasting']);
  });
});
