/**
 * A span of the Qur'an as the words the follower expects
 * (docs/quran-recite-build.md §3.1).
 *
 * Each expected word carries the counted word it belongs to — the position
 * the word audio, the word wash and the muṣḥaf's word boxes use — so a word
 * the follower hears lights the right word on every surface.
 *
 * The cut is `eval_tiny.expected_words` exactly: the text split on spaces,
 * each token reduced to model letters, a token with none dropped (a pause
 * mark), a token that reduces to a lone ا or ي joined to the word before (the
 * model writes "يا" and "إذا"'s particles with their neighbour), and a first
 * āyah's basmalah left out — before al-Fātiḥah's 1 and at-Tawbah, which have
 * none to leave out, it is the optional opening (letters.ts).
 */
import { countedWordIndices } from '../audio/countedWords';
import { TEXT_WORD_JOINS } from '../wordStudy/textWords';
import { modelLetters } from './letters';

export type ExpectedWord = {
  surah: number;
  ayah: number;
  /** 1-based counted word of the āyah. */
  position: number;
  /** Further counted words joined into this one (a lone ا or ي), lit with it. */
  also?: number[];
  /** Model letters. */
  letters: string;
};

export type AyahText = { surah: number; ayah: number; text: string };

/** The counted word (1-based) a token belongs to, after the text's joins. */
function positionsOfTokens(surah: number, ayah: number, tokens: readonly string[]): (number | null)[] {
  const counted = countedWordIndices(surah, ayah, tokens);
  const joins = TEXT_WORD_JOINS[`${surah}:${ayah}`] ?? [];
  const out: (number | null)[] = tokens.map(() => null);
  let ci = -1;
  for (let i = 0; i < tokens.length; i++) {
    while (ci + 1 < counted.length && counted[ci + 1] <= i) ci++;
    if (ci < 0) continue; // the basmalah of a first āyah
    // A join folds counted word at+1 into at: every word after it moves back one.
    const shift = joins.filter(at => ci > at).length;
    out[i] = ci + 1 - shift;
  }
  return out;
}

/** One āyah's expected words. */
export function expectedWordsOfAyah(surah: number, ayah: number, text: string): ExpectedWord[] {
  const tokens = text.split(/\s+/).filter(t => t !== '');
  const pos = positionsOfTokens(surah, ayah, tokens);
  const words: ExpectedWord[] = [];
  tokens.forEach((tok, i) => {
    const letters = modelLetters(tok);
    if (letters === '') return;
    const position = pos[i] ?? 0;
    const prev = words[words.length - 1];
    if ((letters === 'ا' || letters === 'ي') && prev) {
      prev.letters += letters;
      if (position !== prev.position && !(prev.also ?? []).includes(position)) {
        prev.also = [...(prev.also ?? []), position];
      }
      return;
    }
    words.push({ surah, ayah, position, letters });
  });
  if (
    ayah === 1 &&
    surah !== 1 &&
    surah !== 9 &&
    words.length >= 4 &&
    words[0].letters === 'بسم' &&
    words[1].letters === 'الله' &&
    words[2].letters === 'الرحمن' &&
    words[3].letters === 'الرحيم'
  ) {
    return words.slice(4);
  }
  return words;
}

/** The expected words of āyahs in order (a page, a portion, a surah). */
export function expectedWords(ayahs: readonly AyahText[]): ExpectedWord[] {
  const out: ExpectedWord[] = [];
  for (const a of ayahs) out.push(...expectedWordsOfAyah(a.surah, a.ayah, a.text));
  return out;
}
