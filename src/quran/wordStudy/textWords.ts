/**
 * The bundled text (Tanzil Uthmani) cut into the muṣḥaf's words, for word
 * blocks drawn without the page fonts (docs/quran-word-study-plan.md §5.4).
 *
 * The text splits on spaces into tokens that are not quite the words the
 * layout and the corpus count: a pause mark stands as a token of its own,
 * a surah's first āyah opens with the basmalah, and one word is written
 * with a space in it. `countedWordIndices` (the recited word's map) handles
 * the first two; the third is the table below. The result is checked
 * against the corpus's count for the āyah, and an āyah that does not come
 * out right gives null — no blocks, never a meaning under the wrong word.
 */
import { countedWordIndices } from '../audio/countedWords';

/**
 * Words the text writes as two tokens and the muṣḥaf counts as one, by
 * āyah: the counted index (0-based, before joining) of the first token.
 * 37:130:3 إِلْ يَاسِينَ is one word in the corpus (§2.3).
 */
export const TEXT_WORD_JOINS: Readonly<Record<string, readonly number[]>> = {
  '37:130': [2],
};

export type TextWord = {
  /** The word as written, any pause mark after it included. */
  text: string;
};

/**
 * The āyah's words from its text, in order, or null when they do not come
 * out as `count` words. The basmalah's tokens, on a first āyah, are not
 * among them (`basmalahOf` gives them).
 */
export function textWords(surah: number, ayah: number, text: string, count: number): TextWord[] | null {
  const tokens = text.split(' ').filter(t => t !== '');
  const counted = countedWordIndices(surah, ayah, tokens);
  if (counted.length === 0) return null;
  const words: TextWord[] = [];
  counted.forEach((ti, ci) => {
    // Everything from this counted token to the next is this word: the
    // pause marks that follow it ride along.
    const end = ci + 1 < counted.length ? counted[ci + 1] : tokens.length;
    words.push({ text: tokens.slice(ti, end).join(' ') });
  });
  const joins = TEXT_WORD_JOINS[`${surah}:${ayah}`] ?? [];
  // Right to left through the table, so an earlier join's index still holds.
  for (const at of [...joins].sort((a, b) => b - a)) {
    const one = words[at], two = words[at + 1];
    if (!one || !two) return null;
    words.splice(at, 2, { text: `${one.text} ${two.text}` });
  }
  return words.length === count ? words : null;
}

/** The basmalah that opens a surah's first āyah in the text, or null. */
export function basmalahOf(surah: number, ayah: number, text: string): string | null {
  const tokens = text.split(' ').filter(t => t !== '');
  const counted = countedWordIndices(surah, ayah, tokens);
  const [first = 0] = counted;
  return first > 0 ? tokens.slice(0, first).join(' ') : null;
}
