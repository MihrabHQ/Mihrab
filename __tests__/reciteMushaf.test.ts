/**
 * The muṣḥaf, by ear (recite/mushafRecite.ts): which page a word is on,
 * from the layout the reader draws — an āyah that runs over a page turns it
 * at its word, not at its end.
 */
import { ayahsOnPage, keepOnPages, pageOfWord, wordsOnPage } from '../src/quran/recite/mushafRecite';
import type { ExpectedWord } from '../src/quran/recite/expected';

test("a page's words are its counted words, without the medallions", () => {
  const on = wordsOnPage(562);
  expect(on.has('67:1:1')).toBe(true);
  expect(on.has('67:13:1')).toBe(false);
  expect(wordsOnPage(563).has('67:13:1')).toBe(true);
});

test("a page's āyahs in order", () => {
  const a = ayahsOnPage(1);
  expect(a[0]).toEqual({ surah: 1, ayah: 1 });
  expect(a[a.length - 1]).toEqual({ surah: 1, ayah: 7 });
});

test('the page of a word, looked for near the page on screen', () => {
  expect(pageOfWord({ surah: 67, ayah: 12, position: 1 }, 562)).toBe(562);
  expect(pageOfWord({ surah: 67, ayah: 13, position: 1 }, 562)).toBe(563);
  // Far from where it was looked for: by its āyah.
  expect(pageOfWord({ surah: 2, ayah: 255, position: 1 }, 562)).toBe(42);
});

test('every page of this muṣḥaf ends at an āyah’s end, so a turn never splits one', () => {
  for (let p = 1; p < 604; p++) {
    const last = ayahsOnPage(p).slice(-1)[0];
    const next = ayahsOnPage(p + 1)[0];
    expect(`${p}: ${last.surah}:${last.ayah}`).not.toBe(`${p}: ${next.surah}:${next.ayah}`);
  }
});

test('the words kept are the words the pages show', () => {
  const words: ExpectedWord[] = [
    { surah: 67, ayah: 12, position: 1, letters: 'ان' },
    { surah: 67, ayah: 13, position: 1, letters: 'واسروا' },
  ];
  expect(keepOnPages(words, [562]).map(w => w.ayah)).toEqual([12]);
  expect(keepOnPages(words, [562, 563]).map(w => w.ayah)).toEqual([12, 13]);
});
