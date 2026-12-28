/**
 * For matching, not for showing: Arabic without its diacritics and with
 * its letter variants made one (أ إ آ → ا, ى → ي, ة → ه), and Latin
 * without accents, in lower case. A reader types "salah" for "ṣalāh" and
 * "انما" for "إِنَّمَا". The vowel signs of the Indic scripts are letters'
 * own and stay.
 */
export function foldForSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u200E\u200F]/g, '')
    .toLowerCase()
    // Marks are kept: a Bengali or Hindi word is written with them, and
    // putting a space where each vowel sign was left "নামাজ" as three
    // single letters — which a search then threw away, finding nothing.
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
