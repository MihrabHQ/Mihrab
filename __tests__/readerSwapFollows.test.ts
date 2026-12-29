/**
 * The control that swaps the muṣḥaf and the verse list takes the visit to
 * where the reader is. From al-Baqarah, the rail to another surah and then
 * the list: the list opened on al-Baqarah.
 */
import * as fs from 'fs';
import * as path from 'path';
import { findPageForAyah, listPlaceOfPage, pageMetaIn } from '../src/quran/pages';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('where the list opens for a muṣḥaf page', () => {
  test('a page of another surah: that surah, at the page’s first āyah', () => {
    const page = findPageForAyah(18, 50);
    const start = pageMetaIn(page)!.start;
    expect(listPlaceOfPage('hafs', page, 2)).toEqual({ surah: 18, ayah: start.ayah });
  });

  test('a later page of the same surah: the same surah, at that page', () => {
    const page = findPageForAyah(2, 200);
    const place = listPlaceOfPage('hafs', page, 2);
    expect(place.surah).toBe(2);
    expect(place.ayah).toBe(pageMetaIn(page)!.start.ayah);
    expect(place.ayah).toBeGreaterThan(1);
  });

  test('a surah that begins mid-page is not handed to the one above it', () => {
    // Al-Infiṭār (82) and al-Muṭaffifīn (83) share page 587.
    const page = findPageForAyah(83, 1);
    expect(pageMetaIn(page)!.start.surah).toBe(82);
    expect(listPlaceOfPage('hafs', page, 83)).toEqual({ surah: 83, ayah: 1 });
    expect(listPlaceOfPage('hafs', page, 82).surah).toBe(82);
  });
});

describe('the swap moves the route first', () => {
  const screen = read('src/screens/QuranSurahScreen.tsx');

  test('from the muṣḥaf: the surah and āyah of the page on screen', () => {
    expect(screen).toContain('onPage={onMushafPage}');
    expect(screen).toMatch(/const place = listPlaceOfPage\(.*, page, surahNumber\);\s*navigation\.setParams\(\{\s*surahNumber: place\.surah,\s*scrollToAyah: place\.ayah,\s*initialPage: page,/);
    expect(screen).toContain('verseByVerse || review ? toggleFromMushaf : undefined}');
  });

  test('from the list: the āyah at its top', () => {
    expect(screen).toContain('navigation.setParams({ scrollToAyah: topAyah, initialPage: undefined, pointOut: undefined });');
    expect(sourceOf('src/screens/quran/TranslationSurahScreen.tsx')).toContain('onToggleMode(topAyahRef.current);');
  });

  test('the muṣḥaf says which page it is on', () => {
    expect(read('src/screens/quran/MushafSurahScreen.tsx')).toMatch(/useEffect\(\(\) => \{\s*onPage\?\.\(markPage\);\s*\}, \[markPage, onPage\]\);/);
  });
});
