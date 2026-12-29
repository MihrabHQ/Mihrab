/** An āyah that was searched for is shown on the page it opens on (#181). */
import fs from 'fs';
import path from 'path';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

it('is asked for by the search and the stars, and reaches both readers', () => {
  const tab = read('screens/QuranScreen.tsx');
  expect(tab).toContain("navigation.navigate('QuranSurah', { surahNumber, scrollToAyah: ayah, pointOut: true })");
  expect(tab.match(/onPress=\{\(\) => openAyah\(r\.surah, r\.ayah\)\}/g)).toHaveLength(2);
  expect(read('screens/QuranSurahScreen.tsx').match(/pointedAyah=\{pointedAyah\}/g)).toHaveLength(2);
  expect(read('screens/quran/MushafSurahScreen.tsx')).toContain('pointedAyah={pointedAyah}');
  expect(read('screens/quran/TranslationSurahScreen.tsx')).toContain('ayah === pointedAyah');
  // The wash of a tapped āyah, which wins while its sheet is open.
  expect(read('quran/mushafReaderCore.tsx')).toContain('const washed = sheetVisible && selected ? selected : pointed;');
  for (const f of ['quran/MushafPhoneReader.tsx', 'quran/MushafSpreadReader.tsx']) expect(read(f)).toContain('washed: selected');
});

it('is forgotten after a few seconds, and never asked for again by a change of reader', () => {
  const screen = read('screens/QuranSurahScreen.tsx');
  expect(screen).toContain('setTimeout(() => navigation.setParams({ pointOut: undefined }), POINTED_OUT_MS)');
  expect(screen.match(/pointOut: undefined/g)!.length).toBe(4);
  // Nor by opening the app where it was left.
  expect(read('navigation/resumeWhereLeft.ts')).not.toContain('pointOut');
});
