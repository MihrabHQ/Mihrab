/**
 * Finding a dua by what a reader remembers of it: its name in their own
 * language or in English, the group it is in, words of the Arabic however
 * they are vowelled, how it sounds in Latin letters, its meaning, or the
 * hadith or ayah it is from.
 */
import { toOrdinarySpelling } from '../quran/ordinarySpelling';
import { foldForSearch } from '../utils/foldForSearch';
import { categoriesOf, DUAS, type Dua } from './duas';

/** Where a word was found, best first. */
type Field = 'title' | 'group' | 'arabic' | 'source' | 'sound' | 'meaning';
const FIELDS: readonly Field[] = ['title', 'group', 'arabic', 'source', 'sound', 'meaning'];

export type DuaIndex = ReadonlyArray<{
  dua: Dua;
  fields: Record<Field, string>;
  /** The Arabic and the sound with nothing between the words. */
  joined: string;
}>;

/** ʿAyn and hamza as the pronunciation writes them: nobody types them. */
const plain = (s: string) => foldForSearch(s.replace(/[ʿʾ’‘']/g, ''));
const unspaced = (s: string) => s.replace(/\s/g, '');

/** `t` is the screen's: a title or a group's name in the app's language. */
export function buildDuaIndex(t: (key: string, fallback: string) => string): DuaIndex {
  return DUAS.map(dua => {
    const arabic = foldForSearch(toOrdinarySpelling(dua.arabic));
    const sound = plain(dua.transliteration);
    return {
      dua,
      fields: {
        title: plain(`${t(`duas.${dua.id}.title`, dua.titleEn)} ${dua.titleEn}`),
        group: plain(categoriesOf(dua).map(c => t(`duas.cat.${c}`, c)).join(' ')),
        arabic,
        source: plain(dua.source),
        sound,
        meaning: plain(dua.translation),
      },
      joined: `${unspaced(arabic)} ${unspaced(sound)}`,
    };
  });
}

/** Is `word` in `text` at the start of a word (0), inside one (1), or not (null)? */
function place(text: string, word: string): 0 | 1 | null {
  if (` ${text}`.includes(` ${word}`)) return 0;
  return text.includes(word) ? 1 : null;
}

/**
 * The duas that hold every word asked for, best first: a match in the name
 * before one in the group, then the Arabic, the source, the sound and the
 * meaning. Letters run together ("subhanallah", "سبحان الله") are found in
 * the Arabic and the sound too. Fewer than two letters find nothing.
 */
export function searchDuas(query: string, index: DuaIndex): Dua[] {
  const folded = plain(toOrdinarySpelling(query));
  if (unspaced(folded).length < 2) return [];
  const words = folded.split(' ');
  const whole = unspaced(folded);
  const hits: { dua: Dua; score: number }[] = [];
  for (const { dua, fields, joined } of index) {
    let score = 0;
    for (const word of words) {
      let best = Infinity;
      FIELDS.forEach((field, i) => {
        const at = place(fields[field], word);
        if (at !== null) best = Math.min(best, i * 2 + at);
      });
      score += best;
    }
    // Four letters: less, run together, is in everything.
    if (score === Infinity && whole.length >= 4 && joined.includes(whole)) score = FIELDS.length * 2 * words.length;
    if (score !== Infinity) hits.push({ dua, score });
  }
  // Stable: duas that match as well as each other keep the library's order.
  return hits.sort((a, b) => a.score - b.score).map(h => h.dua);
}
