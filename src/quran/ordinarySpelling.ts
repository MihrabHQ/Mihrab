/**
 * Mushaf (Uthmani) spelling → ordinary spelling, for search.
 *
 * The corpus is the Tanzil Uthmani text, and the rasm spells many words
 * differently from how anyone types them: ٱلْعَـٰلَمِينَ for العالمين,
 * ٱلصَّلَوٰةَ for الصلاة, إِبْرَٰهِـۧمَ for إبراهيم, ءَامَنُوا۟ for آمنوا,
 * يَسْـَٔلُونَكَ for يسألونك, فِى for في, يَـٰٓأَيُّهَا for يا أيها. Stripping
 * the marks is not enough: the letters underneath still differ. This maps
 * the spelling itself to the ordinary (imla'i) one, harakat kept, so the
 * folded corpus and a typed query meet.
 *
 * Text with none of the mushaf's own marks and no lone hamza is returned
 * unchanged.
 */

/** Harakat and Quranic marks that can sit between two letters. */
const M = '[\\u064B-\\u0652\\u06D6-\\u06ED]*';
const LETTER = '[\\u0621-\\u064A]';

/** Marks only the mushaf uses: alef wasla, small high and low letters and
 * signs, the dagger alef, the rub el hizb. A stretch copied from an ayah can
 * have none of them and still spell a hamza on the line (ءَامَنَّا, ءَالِ
 * فِرْعَوْنَ), so text with a lone hamza is mapped as well. */
const MUSHAF = /[\u0670\u0671\u06D6-\u06ED]|\u0640[\u064B-\u0652]*\u0654/;

/** Ordinary spelling writes a full alef for the dagger alef except in a
 * closed set of words, matched on the word's letters. */
const DAGGER_KEPT = /ذٰلك|هٰذ|هٰكذ|هٰؤلا|أولٰئك|^[وف]?لٰكن|رحمٰن|إلٰه/g;

/** A hamza the rasm writes on a tatweel: يسـٔلون, شيـٔا, بـٔايٰت. */
const TATWEEL_HAMZA = new RegExp(`(${LETTER})(${M})\\u0640(${M})\\u0654(${M})(\\u0627?)`, 'g');

const RULES: Array<[RegExp, string]> = [
  // يٰٓأيها, يٰقوم, هٰٓأنتم: the call joined to its word is written apart.
  [/(^|\s)([وف]\u064E?)?ي(\u064E?)\u0640?\u0670\u0653?/g, '$1$2ي$3ا '],
  [/(^|\s)ه(\u064E?)\u0640?\u0670\u0653?(?=أ)/g, '$1ه$2ا '],
  // One lam written for the two of الليل and اللاتي.
  [new RegExp(`(\\u0671\\u0644)(?=${M}ي${M}ل|${M}\\u0640?\\u0670)`, 'g'), '$1ل'],
  // A tatweel only carries a small letter.
  [new RegExp(`\\u0640(?=${M}[\\u0670\\u06E6\\u06E7])`, 'g'), ''],
  // The madd sign on an alef before a hamza, a doubled or silent letter or
  // the end of the word is a recitation mark (جَآءَ, إِلَّآ, ٱلضَّآلِّينَ).
  [/(?<=\S)\u0622(?=\s|$|[ءأؤإئ]|[\u0621-\u064A][\u064B-\u0650]?[\u0651\u0652\u06E1])/g, 'ا'],
  [/\u0653/g, ''],
  // Hamza with a long a: ءامنوا, القرءان, الءاخرة → آمنوا, القرآن, الآخرة.
  // After a yeh it keeps its seat (ٱلسَّيِّـَٔاتِ), and رءا is left alone.
  [/(?<![يى][\u064B-\u0652]{0,3})ء\u064E?ا(?=\S)/g, 'آ'],
  // A hamza on the line inside a word takes a seat: إسراءيل, يستهزءون, أرءيتم.
  [new RegExp(`(?<=\\S)ء(?=\\u0650${M}${LETTER})|(?<=\\u0650)ء(?=\\u064F${M}${LETTER})`, 'g'), 'ئ'],
  [/(?<=[\u0621-\u0626\u0628-\u064A]\u064E)ء(?=\u064E[\u0621-\u0626\u0628-\u064A])/g, 'أ'],
  // A hamza on the line at the start of a word sits on an alef: ءأنتم.
  [/(?<!\S)ء(?=[\u064E\u064F])/g, 'أ'],
  [/(?<!\S)ء(?=\u0650)/g, 'إ'],
  // A long a written with a waw (الصلوٰة, الزكوٰة, الربوٰا) or a yeh inside
  // the word (التورىٰة).
  [/و\u0670(?:ا\u06DF)?/g, 'ا'],
  [new RegExp(`ى\\u0670(?=${M}${LETTER})`, 'g'), 'ا'],
  [/ى\u0670/g, 'ى'],
  // A small yeh inside a word, or after a yeh, is written: إبرٰهۦم, يحىۦ.
  [new RegExp(`[\\u06E6\\u06E7](?=${M}${LETTER})|(?<=[يى]\\u0650)\\u06E6`, 'g'), 'ي'],
  // A final dotless yeh read as i (فى, الذى, إنّى, شىء) is a yeh.
  [/(?<=\u0650\u0651?)ى|(?<=\u0651\u0650)ى|ى(?=[\u064B-\u0652])/g, 'ي'],
];

/** A hamza on a tatweel takes the seat ordinary spelling gives it: the
 * stronger vowel of the hamza and the letter before it (kasra or a yeh → ئ,
 * damma → ؤ, fatha → أ); آ before a long a. */
function hamzaSeat(_: string, prev: string, prevMarks: string, own1: string, own2: string, alef: string): string {
  const own = own1 + own2;
  if (alef && prev !== 'ي' && prev !== 'ى') return prev + prevMarks + 'آ' + own.replace(/\u064E/g, '');
  let seat = 'أ';
  if (prev === 'ي' || prev === 'ى' || /[\u0650\u064D]/.test(prevMarks + own)) seat = 'ئ';
  else if (/[\u064F\u064C]/.test(own)) seat = 'ؤ';
  return prev + prevMarks + seat + own + alef;
}

function daggerAlef(word: string): string {
  if (!word.includes('\u0670')) return word;
  const letters: number[] = [];
  let skeleton = '';
  for (let i = 0; i < word.length; i++) {
    if (/[\u0621-\u064A\u0670\u0671]/.test(word.charAt(i))) {
      letters.push(i);
      skeleton += word[i] === '\u0671' ? 'ا' : word[i];
    }
  }
  const kept = new Set<number>();
  for (const m of skeleton.matchAll(DAGGER_KEPT)) kept.add(m.index + m[0].indexOf('\u0670'));
  const out = word.split('');
  letters.forEach((i, k) => {
    if (word[i] === '\u0670' && !kept.has(k)) out[i] = 'ا';
  });
  return out.join('');
}

export function toOrdinarySpelling(text: string): string {
  if (!MUSHAF.test(text) && !text.includes('\u0621')) return text;
  let t = text.normalize('NFC').replace(TATWEEL_HAMZA, hamzaSeat);
  for (const [re, to] of RULES) t = t.replace(re, to);
  t = t.replace(/\S+/g, daggerAlef);
  return t
    .replace(/\u0671/g, 'ا')
    .replace(/\u06E1/g, '\u0652')
    .replace(/[\u06D6-\u06DD\u06DF-\u06ED]/g, '');
}
