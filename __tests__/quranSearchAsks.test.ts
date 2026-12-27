/**
 * What a search reads (src/quran/search.ts). A word in Latin letters is
 * looked for in the translation, and the Arabic index — every surah read and
 * folded — is not built for it.
 */
const mockRead: number[] = [];
jest.mock('../src/quran/quran', () => {
  const real = jest.requireActual('../src/quran/quran');
  return {
    ...real,
    loadSurah: (n: number) => {
      mockRead.push(n);
      return real.loadSurah(n);
    },
  };
});

import { searchQuran } from '../src/quran/search';

beforeEach(() => {
  mockRead.length = 0;
});

it('a Latin word reads the Arabic of the surahs it is found in, once each', async () => {
  const hits = await searchQuran('patience', 'en.sahih' as never, 5);
  expect(hits.length).toBe(5);
  for (const h of hits) {
    expect(h.matched).toBe('translation');
    expect(h.arabic).toMatch(/[\u0600-\u06FF]/);
    expect(h.translation.toLowerCase()).toContain('patience');
  }
  expect(mockRead).toEqual([...new Set(hits.map(h => h.surah))]);
});

it('a Latin word nobody wrote reads no Arabic at all', async () => {
  expect(await searchQuran('zzqqxx', 'en.sahih' as never)).toEqual([]);
  expect(mockRead).toEqual([]);
});

it('an Arabic word is found in the Quran, in the order of the muṣḥaf', async () => {
  const hits = await searchQuran('الصابرين', 'en.sahih' as never, 3);
  expect(hits[0]).toMatchObject({ surah: 2, matched: 'arabic' });
});

it('an Urdu word that is not in the Quran’s own words is found in the translation', async () => {
  // پرہیزگاروں: "the God-fearing", with letters Arabic does not have.
  const hits = await searchQuran('پرہیزگاروں', 'ur.jalandhry' as never, 3);
  expect(hits.length).toBeGreaterThan(0);
  expect(hits[0].matched).toBe('translation');
});
