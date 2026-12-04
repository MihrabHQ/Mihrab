/**
 * The bundled text cut into the muṣḥaf's words, for word blocks without the
 * page fonts (docs/quran-word-study-plan.md §5.4): every one of the 6,236
 * āyahs comes out at the corpus's word count, with 37:130's one joined
 * word the only entry in the table.
 */
import * as fs from 'fs';
import * as path from 'path';
import { basmalahOf, textWords } from '../src/quran/wordStudy/textWords';
import { ayahWordCounts } from '../src/quran/wordStudy/wordCounts';
import { _resetLayoutCache } from '../src/quran/mushafLayout';

const surahText = (s: number): string[] =>
  JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'assets', 'quran', 'surahs', `${String(s).padStart(3, '0')}.json`), 'utf8'),
  ).arabic;

afterAll(() => _resetLayoutCache());

describe('textWords', () => {
  const counts = ayahWordCounts('v2');

  it('cuts every āyah into exactly the muṣḥaf’s words', () => {
    const wrong: string[] = [];
    let ayahs = 0;
    for (let s = 1; s <= 114; s++) {
      const text = surahText(s);
      counts[s - 1].forEach((n, i) => {
        ayahs++;
        if (!textWords(s, i + 1, text[i], n)) wrong.push(`${s}:${i + 1}`);
      });
    }
    expect(ayahs).toBe(6236);
    expect(wrong).toEqual([]);
  });

  it('keeps a pause mark with the word before it', () => {
    // 2:2 ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ — seven words.
    const w = textWords(2, 2, surahText(2)[1], 7)!;
    expect(w).toHaveLength(7);
    expect(w[3].text.endsWith('ۛ')).toBe(true);
  });

  it('joins 37:130’s one word written in two', () => {
    const w = textWords(37, 130, surahText(37)[129], 3)!;
    expect(w.map(x => x.text)[2]).toBe('إِلْ يَاسِينَ');
  });

  it('leaves the basmalah out of a first āyah, and gives it on its own', () => {
    const text = surahText(2)[0];
    expect(textWords(2, 1, text, 1)).toEqual([{ text: 'الٓمٓ' }]);
    expect(basmalahOf(2, 1, text)).toBe(text.split(' ').slice(0, 4).join(' '));
    expect(basmalahOf(2, 1, text)?.split(' ')).toHaveLength(4);
    // Al-Fātiḥah's first āyah IS the basmalah: words, not a line above.
    expect(basmalahOf(1, 1, surahText(1)[0])).toBeNull();
    expect(textWords(1, 1, surahText(1)[0], 4)).toHaveLength(4);
  });

  it('gives null rather than a guess when the count does not come out', () => {
    expect(textWords(1, 2, surahText(1)[1], 5)).toBeNull();
    expect(textWords(1, 2, '', 4)).toBeNull();
  });
});
