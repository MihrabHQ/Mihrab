/**
 * The fact word study rests on (docs/quran-word-study-plan.md §2.2): the
 * Quranic Arabic Corpus and the muṣḥaf count the same words.
 *
 * The corpus's four files carry no locations — line n is the n-th word —
 * so a meaning lands under the right word only if the page layout counts
 * every āyah exactly as the corpus does. One āyah off by one would shift
 * every later meaning onto its neighbour. So this holds both bundled
 * layouts to the corpus's own per-āyah counts, āyah by āyah, and places
 * the sample lines by the layout's counts alone.
 *
 * Fixtures: __tests__/fixtures/wordStudy, made by
 * scripts/word-study/make-fixtures.js from the pinned files; verbatim
 * excerpts, with the corpus's notice beside them.
 */
import fs from 'fs';
import path from 'path';
import { _resetLayoutCache } from '../src/quran/mushafLayout';
import { ayahWordCounts, lineOfWord, totalWords } from '../src/quran/wordStudy/wordCounts';

const FIXTURES = path.join(__dirname, 'fixtures', 'wordStudy');
const read = <T,>(name: string): T => JSON.parse(fs.readFileSync(path.join(FIXTURES, name), 'utf8')) as T;

const corpus = read<{ counts: number[][] }>('ayahWordCounts.json').counts;
const totals = read<{ words: number; ayahs: number; lines: Record<string, number>; graphs: number }>(
  'totals.json',
);
const samples = read<Array<{ loc: string; line: number; morphology: string; meaning: string }>>(
  'samples.json',
);

describe('the corpus counts the words of the muṣḥaf', () => {
  afterEach(() => _resetLayoutCache());

  it('has 6,236 āyahs and 77,429 words, one line each in both line files', () => {
    expect(corpus).toHaveLength(114);
    expect(corpus.reduce((n, a) => n + a.length, 0)).toBe(6236);
    expect(totalWords(corpus)).toBe(77429);
    expect(totals.words).toBe(77429);
    expect(totals.ayahs).toBe(6236);
    expect(totals.lines['morphology.txt']).toBe(77429);
    expect(totals.lines['word-by-word.txt']).toBe(77429);
  });

  it.each(['v2', 'tajweed'] as const)('the %s layout counts every āyah as the corpus does', set => {
    const layout = ayahWordCounts(set);
    expect(totalWords(layout)).toBe(77429);
    const differ: string[] = [];
    for (let s = 0; s < 114; s++) {
      expect(layout[s]).toHaveLength(corpus[s].length);
      for (let a = 0; a < corpus[s].length; a++) {
        if (layout[s][a] !== corpus[s][a]) differ.push(`${s + 1}:${a + 1} ${layout[s][a]}≠${corpus[s][a]}`);
      }
    }
    expect(differ).toEqual([]);
  });

  it('the two layouts agree with each other', () => {
    expect(ayahWordCounts('tajweed')).toEqual(ayahWordCounts('v2'));
  });

  it('places every sample line by the layout’s counts alone', () => {
    const counts = ayahWordCounts('v2');
    for (const { loc, line } of samples) {
      const [s, a, w] = loc.split(':').map(Number);
      expect([loc, lineOfWord(counts, s, a, w) + 1]).toEqual([loc, line]);
    }
  });

  it('knows the āyahs the plan names', () => {
    const counts = ayahWordCounts('v2');
    expect(counts[0]).toEqual([4, 4, 2, 3, 4, 3, 9]);
    // إِلْ يَاسِينَ is ONE word, written with a space (§2.3).
    expect(counts[36][129]).toBe(3);
    expect(counts[1][281]).toBe(128); // 2:282, the longest āyah
    expect(lineOfWord(counts, 1, 1, 1)).toBe(0);
    expect(lineOfWord(counts, 114, 6, 3)).toBe(77428);
    expect(lineOfWord(counts, 1, 8, 1)).toBe(-1);
    expect(lineOfWord(counts, 1, 1, 5)).toBe(-1);
  });

  it('keeps the corpus’s notice beside its excerpts', () => {
    const notice = fs.readFileSync(path.join(FIXTURES, 'NOTICE.txt'), 'utf8');
    expect(notice).toContain('Quranic Arabic Corpus');
    expect(notice).toContain('Kais Dukes');
    expect(notice).toContain('http://corpus.quran.com');
    expect(notice).toBe(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'word-study', 'NOTICE.txt'), 'utf8'));
  });
});
