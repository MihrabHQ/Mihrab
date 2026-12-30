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

const LETTERS: Readonly<Record<string, string>> = { ı: 'i', ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', đ: 'd', ł: 'l', ک: 'ك', ی: 'ي', ے: 'ي', ہ: 'ه', ھ: 'ه', ۃ: 'ه', ؤ: 'و', ئ: 'ي', ء: '' };

/** `foldForSearch`, and the letters one keyboard has for another's. */
export function foldForFind(s: string): string {
  return foldForSearch(s.replace(/[’'ʿʾ‘`]/g, ''))
    .replace(/[ıøæœßđłکیےہھۃؤئء]/g, c => LETTERS[c] ?? c)
    .replace(/[٠-٩۰-۹०-९০-৯]/g, d => {
      const c = d.charCodeAt(0);
      return String(c - (c >= 0x9e6 ? 0x9e6 : c >= 0x966 ? 0x966 : c >= 0x6f0 ? 0x6f0 : 0x660));
    });
}
