/**
 * The Quranic Arabic Corpus writes Arabic in its extended Buckwalter
 * transliteration: one ASCII character per Arabic code point. This is that
 * table (docs/quran-word-study-plan.md §2.3), checked against the Tanzil
 * Uthmani text for all 6,236 āyahs.
 *
 * A character the table does not have is an error, never passed through:
 * a stray Latin letter in an Arabic word would be shown to a reader.
 */

const TABLE: Readonly<Record<string, string>> = {
  "'": 'ء', '>': 'أ', '&': 'ؤ', '<': 'إ', '}': 'ئ', A: 'ا',
  b: 'ب', p: 'ة', t: 'ت', v: 'ث', j: 'ج', H: 'ح',
  x: 'خ', d: 'د', '*': 'ذ', r: 'ر', z: 'ز', s: 'س',
  $: 'ش', S: 'ص', D: 'ض', T: 'ط', Z: 'ظ', E: 'ع',
  g: 'غ', _: 'ـ', f: 'ف', q: 'ق', k: 'ك', l: 'ل',
  m: 'م', n: 'ن', h: 'ه', w: 'و', Y: 'ى', y: 'ي',
  F: 'ً', N: 'ٌ', K: 'ٍ', a: 'َ', u: 'ُ', i: 'ِ',
  '~': 'ّ', o: 'ْ', '^': 'ٓ', '#': 'ٔ', '`': 'ٰ', '{': 'ٱ',
  ':': 'ۜ', '@': '۟', '"': '۠', '[': 'ۢ', ';': 'ۣ', ',': 'ۥ',
  '.': 'ۦ', '!': 'ۨ', '-': '۪', '+': '۫', '%': '۬', ']': 'ۭ',
  ' ': ' ',
};

/** The ASCII characters the table maps, the space included. */
export const BUCKWALTER_CHARS: readonly string[] = Object.keys(TABLE);

export class BuckwalterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BuckwalterError';
  }
}

/** Arabic for a transliterated string. Throws on any unmapped character. */
export function toArabic(bw: string): string {
  let out = '';
  for (const ch of bw) {
    const ar = TABLE[ch];
    if (ar === undefined) {
      throw new BuckwalterError(`Buckwalter: no Arabic for "${ch}" in "${bw}"`);
    }
    out += ar;
  }
  return out;
}

/**
 * A lemma as shown. The corpus ends some lemmas in a digit to tell two
 * lemmas spelt alike apart; that digit is part of the key, not of the word.
 */
export function lemmaToArabic(lemKey: string): string {
  return toArabic(lemKey.replace(/\d+$/, ''));
}

/**
 * A root as shown, its letters unspaced (`smw` → سمو). In a root the
 * corpus's `A` is the hamza radical, so it is written أ (`Amn` → أمن),
 * as the corpus itself shows it, not the bare alif the table gives.
 */
export function rootToArabic(root: string): string {
  let out = '';
  for (const ch of root) out += ch === 'A' ? 'أ' : toArabic(ch);
  return out;
}
