/**
 * The muṣḥaf, by ear (docs/quran-recite-build.md §3.8, §4.4).
 *
 * The session listens over the page on screen and the next one, so a page
 * can turn without a gap. Which page a word is on comes from the page layout
 * the muṣḥaf itself draws (`mushafLayout.ts`), not from the āyah's first
 * page: an āyah that runs over a page turns the page at its word, not at its
 * end.
 *
 * The turn itself is the reader's own follow (mushafReaderCore): the word
 * the reciter is to say next stands where the playing āyah stands during a
 * recitation played aloud, so the same code turns the page, steps aside for
 * a hand that swipes, and washes the āyah.
 */
import { findPageForAyah } from '../pages';
import { getPageLayout } from '../mushafLayout';
import { MEDALLION, type WordInk } from '../ayahMarks';
import type { ExpectedWord } from './expected';
import type { WordState } from './marks';

export type WordKey = { surah: number; ayah: number; position: number };
const keyOf = (w: WordKey) => `${w.surah}:${w.ayah}:${w.position}`;

/** Every counted word on a page (the āyah-end medallions left out), as keys. */
export function wordsOnPage(page: number): Set<string> {
  const out = new Set<string>();
  const layout = getPageLayout(page);
  for (const line of layout?.lines ?? []) {
    if (line.kind !== 'ayah') continue;
    for (const w of line.words) if (!w.isEnd) out.add(keyOf(w));
  }
  return out;
}

/** The āyahs a page holds any word of, in order. */
export function ayahsOnPage(page: number): { surah: number; ayah: number }[] {
  const out: { surah: number; ayah: number }[] = [];
  const layout = getPageLayout(page);
  for (const line of layout?.lines ?? []) {
    if (line.kind !== 'ayah') continue;
    for (const w of line.words) {
      const last = out[out.length - 1];
      if (!last || last.surah !== w.surah || last.ayah !== w.ayah) out.push({ surah: w.surah, ayah: w.ayah });
    }
  }
  return out;
}

/** The words of these pages, from the expected words of the āyahs on them. */
export function keepOnPages(words: readonly ExpectedWord[], pages: readonly number[]): ExpectedWord[] {
  const on = new Set<string>();
  for (const p of pages) for (const k of wordsOnPage(p)) on.add(k);
  return words.filter(w => on.has(keyOf(w)) || (w.also ?? []).some(p => on.has(keyOf({ ...w, position: p }))));
}

/**
 * The page a word is on: looked for from `near` (the page on screen) a page
 * either way first, then by its āyah.
 */
export function pageOfWord(w: WordKey, near: number): number {
  const k = keyOf(w);
  for (const p of [near, near + 1, near - 1, near + 2]) {
    if (p >= 1 && wordsOnPage(p).has(k)) return p;
  }
  return findPageForAyah(w.surah, w.ayah);
}

/**
 * The muṣḥaf from memory (§4.5.4): each word's ink. Heard words keep the
 * page's ink, words passed unheard are faint, and from the word to be said
 * next on they are blank in their places; with no place yet (`cursor`
 * null), the whole page is blank.
 */
export function makeWordInk(
  words: readonly (ExpectedWord & { state: WordState })[],
  cursor: WordKey | null,
  mutedInk: string,
  /**
   * A Hifz review on the page (D10): only the portion is recited, so a word
   * of the page outside it is not blanked but shown faint.
   */
  outside?: 'faint',
): WordInk {
  const states = new Map<string, WordState>();
  for (const w of words) {
    states.set(keyOf(w), w.state);
    for (const p of w.also ?? []) states.set(keyOf({ ...w, position: p }), w.state);
  }
  const ahead = (s: number, a: number, p: number) =>
    cursor == null || s > cursor.surah || (s === cursor.surah && (a > cursor.ayah || (a === cursor.ayah && p >= cursor.position)));
  // The āyahs recited here: a medallion outside them (a review's page
  // around its portion) is left as it is.
  const mine = new Set(words.map(w => `${w.surah}:${w.ayah}`));
  return (s, a, p) => {
    if (p === MEDALLION) {
      // An āyah's number shows from the āyah being recited back; the ones
      // not reached are blank with their words. Before the place is found
      // there is no such āyah, and none shows.
      if (!mine.has(`${s}:${a}`)) return null;
      const reached = cursor != null && (s < cursor.surah || (s === cursor.surah && a <= cursor.ayah));
      return reached ? null : 'transparent';
    }
    const st = states.get(`${s}:${a}:${p}`);
    if (st === undefined && outside === 'faint') return mutedInk;
    if (st === 'heard' || st === 'taken' || st === 'peeked') return null;
    if (st === 'muted') return mutedInk;
    return ahead(s, a, p) ? 'transparent' : null;
  };
}

/** The pages a portion's words lie on, first to last. */
export function pagesOfWords(words: readonly WordKey[]): number[] {
  if (words.length === 0) return [];
  const first = words[0];
  const last = words[words.length - 1];
  if (!first || !last) return [];
  const a = findPageForAyah(first.surah, first.ayah);
  const b = Math.max(a, pageOfWord(last, findPageForAyah(last.surah, last.ayah)));
  const out: number[] = [];
  for (let p = a; p <= b; p++) out.push(p);
  return out;
}
