/**
 * The letters the recitation model writes (docs/quran-recite-build.md §3.1).
 *
 * The model hears consonants and long vowels, not marks: every word of the
 * text is reduced to the 29 letters it can write, with the hamza seats, alif
 * forms, tā' marbūṭa and the Persian forms folded the way its training text
 * was. This is `eval_tiny.norm_word` exactly; __tests__/reciteLetters.test.ts
 * checks it against the Python on every āyah.
 */

/** The model's output tokens; index = token id (tokens.txt). */
export const TOKENS: readonly string[] = [
  '<blk>',
  'ء', 'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش',
  'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي',
  '▁',
];
export const BLANK = 0;
export const BREAK = 30;
export const VOCAB = TOKENS.length;

/** The letters, in token order. */
export const LETTERS = 'ءابتثجحخدذرزسشصضطظعغفقكلمنهوي';

const FOLD: Readonly<Record<string, string>> = {
  'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ٲ': 'ا', 'ٳ': 'ا',
  'ى': 'ي', 'ئ': 'ي', 'ے': 'ي', 'ی': 'ي',
  'ؤ': 'و', 'ة': 'ه', 'ک': 'ك',
};

/** A letter's token id, or -1. */
export function tokenOf(letter: string): number {
  const i = LETTERS.indexOf(letter);
  return i < 0 ? -1 : i + 1;
}

/**
 * One word of the text → the letters the model writes for it; '' when it
 * has none (a pause mark, a sign).
 */
export function modelLetters(word: string): string {
  let out = '';
  for (const c of word) {
    const f = FOLD[c] ?? c;
    if (LETTERS.includes(f)) out += f;
  }
  return out;
}

/**
 * What may be said before the first expected word, as model letters: the
 * istiʿādhah, then the basmalah. `stream_sim.OPTIONAL`.
 */
export const OPTIONAL_OPENING: readonly string[] = [
  'اعوذ', 'بالله', 'من', 'الشيطن', 'الرجيم', 'بسم', 'الله', 'الرحمن', 'الرحيم',
];
