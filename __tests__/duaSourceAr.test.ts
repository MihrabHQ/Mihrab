/** A dua's source on a page in Arabic (`src/duas/duaSourceAr.ts`). */
import { DUAS } from '../src/duas/duas';
import { sourceInArabic } from '../src/duas/duaSourceAr';
import { sourceParts } from '../src/duas/duaSourceParts';

describe('the source of a dua in Arabic', () => {
  it('leaves no Latin letter in any source', () => {
    // Whole, as it is shared, and in the parts a card shows.
    const said = DUAS.flatMap(d => {
      const { from, note, grades } = sourceParts(d.source);
      return [d.source, from, note ?? '', grades ?? ''].map(s => [d.id, sourceInArabic(s)] as const);
    });
    const left = said.filter(([, s]) => /[A-Za-z]/.test(s));
    expect(left).toEqual([]);
  });

  it('keeps every number of the source, in its order', () => {
    const numbers = (s: string) => s.match(/\d+/g) ?? [];
    for (const d of DUAS) expect(numbers(sourceInArabic(d.source))).toEqual(numbers(d.source));
  });

  it('says the book, the note and the grades', () => {
    expect(sourceInArabic('Quran 7:47')).toBe('القرآن \u20667:47\u2069');
    expect(sourceInArabic('Quran 3:191–194')).toBe('القرآن \u20663:191–194\u2069');
    expect(sourceInArabic('Jami at-Tirmidhi 55 — Graded ṣaḥīḥ by al-Albani and Ahmad Shakir, weak by Zubair Ali Zai.')).toBe(
      'جامع الترمذي 55 — صححه الألباني وأحمد شاكر، وضعّفه زبير علي زئي.',
    );
    expect(sourceInArabic('Narrated by Ibn Ḥibbān')).toBe('رواه ابن حبان');
  });
});
