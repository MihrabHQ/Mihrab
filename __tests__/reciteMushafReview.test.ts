/**
 * A Hifz review on the muṣḥaf page (D10, recite/mushafReview.tsx): the
 * portion is blank from the word to be said next, the rest of the page is
 * shown faint, and the review reaches the page only for a reader whose
 * habit is the muṣḥaf and who can recite there.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { makeWordInk, pagesOfWords } from '../src/quran/recite/mushafRecite';
import type { ExpectedWord } from '../src/quran/recite/expected';
import type { WordState } from '../src/quran/recite/marks';

const w = (ayah: number, position: number, state: WordState): ExpectedWord & { state: WordState } => ({
  surah: 67,
  ayah,
  position,
  letters: 'x',
  state,
});

test('the portion blank from the next word, the page around it faint', () => {
  const words = [w(2, 1, 'heard'), w(2, 2, 'muted'), w(2, 3, 'hidden'), w(3, 1, 'hidden')];
  const ink = makeWordInk(words, { surah: 67, ayah: 2, position: 3 }, 'MUTED', 'faint');
  expect(ink(67, 2, 1)).toBeNull();
  expect(ink(67, 2, 2)).toBe('MUTED');
  expect(ink(67, 2, 3)).toBe('transparent');
  expect(ink(67, 3, 1)).toBe('transparent');
  // Outside the portion — before it and after it — shown, faint.
  expect(ink(67, 1, 1)).toBe('MUTED');
  expect(ink(67, 4, 1)).toBe('MUTED');
  // Without 'faint' (the muṣḥaf from memory) a word ahead is blank.
  expect(makeWordInk(words, { surah: 67, ayah: 2, position: 3 }, 'MUTED')(67, 4, 1)).toBe('transparent');
});

test('the pages a portion lies on', () => {
  expect(pagesOfWords([])).toEqual([]);
  expect(pagesOfWords([{ surah: 67, ayah: 1, position: 1 }, { surah: 67, ayah: 12, position: 1 }])).toEqual([562]);
  expect(pagesOfWords([{ surah: 67, ayah: 1, position: 1 }, { surah: 67, ayah: 20, position: 1 }])).toEqual([562, 563]);
});

test('the review goes to the page only for the muṣḥaf habit, in Ḥafṣ, where listening is', () => {
  const src = readFileSync(path.join(__dirname, '../src/screens/QuranSurahScreen.tsx'), 'utf8');
  expect(src).toMatch(/activeReaderMode\(settings\) === 'mushaf' &&\s*reciteHere &&\s*resolveRiwayah\(quranPrefs\.riwayah\) === 'hafs'/);
  expect(src).toContain('hifzReview={pageReview ? review : undefined}');
  const page = readFileSync(path.join(__dirname, '../src/screens/quran/MushafSurahScreen.tsx'), 'utf8');
  // No header microphone beside the review's own.
  expect(page).toContain("riwayah === 'hafs' && hifzReview == null");
});
