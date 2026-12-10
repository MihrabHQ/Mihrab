/**
 * The ayah of the day opens with its tafsir (#154).
 *
 * Tapping the notification opened the surah at the ayah — or, in the
 * muṣḥaf, the page it is on — and the tafsir was three taps further. The
 * link now asks for the ayah's sheet on the Tafsir tab, and both readers
 * open it, once. Pinned here because each half is silent when the other
 * moves: a link the readers ignore still opens the surah, and nothing fails.
 */
import { readFileSync } from 'fs';
import path from 'path';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('both readers open the tafsir the link asks for', () => {
  const screen = read('src/screens/QuranSurahScreen.tsx');

  it('hands it to the muṣḥaf and to the translation reader', () => {
    expect(screen.match(/tafsirAyah=\{tafsirToOpen\}/g)).toHaveLength(2);
    expect(read('src/screens/quran/MushafSurahScreen.tsx')).toMatch(/tafsirAyah=\{tafsirAyah\}/);
  });

  it('not during a hifz review, whose ayahs are hidden until checked', () => {
    expect(screen).toMatch(/const tafsirToOpen = inReview \? undefined : tafsirAyah;/);
  });

  it('opens it once: the route forgets it as soon as it is shown', () => {
    expect(screen).toMatch(/navigation\.setParams\(\{ tafsirAyah: undefined \}\)/);
    for (const f of ['src/quran/mushafReaderCore.tsx', 'src/screens/quran/TranslationSurahScreen.tsx']) {
      const src = read(f);
      const at = src.indexOf("setQuranPrefs({ ayahSheetPanel: 'tafsir' })");
      expect(at).toBeGreaterThan(0);
      // The sheet is opened on that ayah, and the screen is told.
      const around = src.slice(at, at + 600);
      expect(around).toMatch(/setSheetVisible\(true\)/);
      expect(src.slice(at - 600, at + 700)).toMatch(/onTafsirShown\?\.\(\)/);
    }
  });
});
