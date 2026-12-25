/**
 * How many words each āyah has, counted the way the muṣḥaf counts them —
 * and so the way the Quranic Arabic Corpus counts them
 * (docs/quran-word-study-plan.md §2.2).
 *
 * The corpus's files carry no locations: line n is the n-th word of the
 * Qur'an. What places a line is this count, taken from the bundled page
 * layout — the same words the page draws, the word audio reads and
 * `MushafWord.position` numbers — with the end-of-āyah medallion left out.
 * The index builder walks it; the alignment test holds it to the corpus.
 *
 * Pure: it reads the layout and nothing else.
 */
import { getPageLayoutIn, type MushafGlyphSet } from '../mushafLayout';
import { MUSHAF_TOTAL_PAGES } from '../mushafImages';
import { sure } from '../../utils/sure';

/** `counts[surah - 1][ayah - 1]` — the āyah's words, its medallion not among them. */
export type AyahWordCounts = number[][];

/**
 * The count for every āyah, from the layout in `set`. Throws when a page
 * is missing or an āyah's word positions are not 1, 2, 3… without a gap:
 * a count that is wrong by one would put every later meaning under the
 * wrong word, so it is never returned.
 */
export function ayahWordCounts(set: MushafGlyphSet = 'v2'): AyahWordCounts {
  const counts: AyahWordCounts = Array.from({ length: 114 }, () => []);
  for (let page = 1; page <= MUSHAF_TOTAL_PAGES; page++) {
    const layout = getPageLayoutIn(page, set);
    if (!layout) throw new Error(`word counts: page ${page} is missing from the ${set} layout`);
    for (const line of layout.lines) {
      if (line.kind !== 'ayah') continue;
      for (const w of line.words) {
        if (w.isEnd) continue;
        const ayahs = sure(counts[w.surah - 1], `surah ${w.surah}`);
        while (ayahs.length < w.ayah) ayahs.push(0);
        if (w.position !== (ayahs[w.ayah - 1] ?? 0) + 1) {
          throw new Error(
            `word counts: ${w.surah}:${w.ayah} word ${w.position} follows word ${ayahs[w.ayah - 1]}`,
          );
        }
        ayahs[w.ayah - 1] = w.position;
      }
    }
  }
  return counts;
}

/** All the words of the Qur'an: the length the corpus's files must have. */
export function totalWords(counts: AyahWordCounts): number {
  let n = 0;
  for (const ayahs of counts) for (const c of ayahs) n += c;
  return n;
}

/**
 * The 0-based line of the corpus's files that holds this word, or -1 for
 * a word the counts do not have.
 */
export function lineOfWord(
  counts: AyahWordCounts,
  surah: number,
  ayah: number,
  position: number,
): number {
  const ayahs = counts[surah - 1];
  if (!ayahs || ayah < 1 || ayah > ayahs.length) return -1;
  if (position < 1 || position > (ayahs[ayah - 1] ?? 0)) return -1;
  let line = 0;
  for (const before of counts.slice(0, surah - 1)) for (const c of before) line += c;
  for (const c of ayahs.slice(0, ayah - 1)) line += c;
  return line + position - 1;
}
