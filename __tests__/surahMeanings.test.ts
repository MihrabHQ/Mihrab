/** What each surah's name means, in the reader's language and not in English. */
import meanings from '../src/quran/data/surahMeanings.json';
import { surahMeaning } from '../src/quran/surahName';
import { findSurah } from '../src/quran/quran';

const all = meanings as Record<string, string[]>;

it('has all 114 in every language that shows them', () => {
  expect(Object.keys(all).sort()).toEqual(['bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'sv', 'tr', 'ur', 'zh']);
  for (const [lang, list] of Object.entries(all)) {
    expect([lang, list.length]).toEqual([lang, 114]);
    expect(list.filter(m => !m.trim())).toEqual([]);
  }
});

it('answers in the language asked for, and in English where there is none', () => {
  const fatihah = findSurah(1)!;
  expect(surahMeaning(fatihah, 'de')).toBe(all.de![0]);
  expect(surahMeaning(fatihah, 'sv-SE')).toBe(all.sv![0]);
  expect(surahMeaning(fatihah, 'en')).toBe(fatihah.english);
  expect(surahMeaning(fatihah, 'nl')).toBe(fatihah.english);
});
