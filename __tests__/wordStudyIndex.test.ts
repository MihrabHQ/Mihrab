/**
 * The index builder (docs/quran-word-study-plan.md §4) on the corpus's
 * first 65 words — Al-Fātiḥah and 2:1–5 — and their treebank graphs.
 * wordStudyIndexFull.test.ts builds the whole thing from the real files.
 */
import {
  buildWordStudyIndex,
  type SurahIndex,
} from '../src/quran/wordStudy/indexBuild';
import { WordStudyParseError } from '../src/quran/wordStudy/parse';
import { toArabic } from '../src/quran/wordStudy/buckwalter';
import { EXCERPT_COUNTS, EXCERPT_WORDS, wordStudyExcerpt } from './fixtures/wordStudyExcerpt';

const files = wordStudyExcerpt();
const texts = {
  morphology: files['morphology.txt'],
  meanings: files['word-by-word.txt'],
  lemmas: files['lemmas.txt'],
  syntax: files['syntax.txt'],
};

async function build(over: Partial<typeof texts> = {}, counts = EXCERPT_COUNTS, expectWords = EXCERPT_WORDS) {
  const surahs: SurahIndex[] = [];
  const out = await buildWordStudyIndex({ ...texts, ...over }, counts, s => void surahs.push(s), { expectWords });
  return { surahs, out };
}

describe('buildWordStudyIndex', () => {
  it('hands out each surah in order, an entry per āyah and a record per word', async () => {
    const { surahs, out } = await build();
    expect(surahs.map(s => s.surah)).toEqual([1, 2]);
    expect(surahs.map(s => s.ayahs.map(a => a.w.length))).toEqual(EXCERPT_COUNTS);
    expect(out?.totals).toMatchObject({ words: 65, twoStemWords: 1, unexplained: [] });
  });

  it('puts each meaning with its own word', async () => {
    const { surahs } = await build();
    const fatihah7 = surahs[0].ayahs[6].w;
    expect(fatihah7.map(w => w.m)).toEqual([
      '(The) path',
      '(of) those',
      'You have bestowed (Your) Favors',
      'on them,',
      'not (of)',
      'those who earned (Your) wrath',
      'on themselves',
      'and not',
      '(of) those who go astray.',
    ]);
    expect(surahs[1].ayahs[0].w).toEqual([{ m: 'alif lām mīm.', s: [{ k: 'stem', pos: 'INL', f: [] }], n: 1 }]);
  });

  it('records the treebank’s node count only for words it covers', async () => {
    const { surahs } = await build();
    expect(surahs[0].ayahs[0].w.map(w => w.n)).toEqual([2, 1, 1, 1]); // bi+ism, Allāh, al-Raḥmān, al-Raḥīm
    expect(surahs[1].ayahs[2].w[5].n).toBe(3); // wa-mimmā: w, min, mā
  });

  it('gives each āyah the graphs it owns words in, a graph kept once per surah', async () => {
    const { surahs } = await build();
    const f = surahs[0];
    for (const a of f.ayahs) expect(a.g.length).toBeGreaterThan(0);
    for (const a of f.ayahs) for (const gi of a.g) expect(f.graphs[gi]).toBeDefined();
    expect(new Set(f.graphs).size).toBe(f.graphs.length);
    // 1:3 is shown with its own graph, whose first node is a reference back to 1:2.
    const g13 = f.graphs[f.ayahs[2].g[0]];
    expect(g13.nodes[0]).toEqual([1, 2, 2, 0, true]);
  });

  it('lists each root’s places in muṣḥaf order, with its lemmas', async () => {
    const { out } = await build();
    expect(out?.roots['رحم']).toEqual({
      n: 4,
      surahs: 1,
      lemmas: [toArabic('r~aHoma`n'), toArabic('r~aHiym')],
      at: [[1, 1, 3, 0], [1, 1, 4, 1], [1, 3, 1, 0], [1, 3, 2, 1]],
    });
    expect(out?.roots['أمن']?.at).toEqual([[2, 3, 2, 0], [2, 4, 2, 0]]);
    // ihdinā (1:6:1), hudan (2:2:6, 2:5:3): one root, two lemmas, two surahs.
    expect(out?.roots['هدي']).toMatchObject({ n: 3, surahs: 2, lemmas: [toArabic('hadaY'), toArabic('hudFY')] });
    expect(out?.totals.roots).toBe(Object.keys(out?.roots ?? {}).length);
  });

  it('stops between surahs when asked, and hands out nothing more', async () => {
    const seen: number[] = [];
    const out = await buildWordStudyIndex(texts, EXCERPT_COUNTS, s => void seen.push(s.surah), {
      expectWords: EXCERPT_WORDS,
      shouldStop: () => seen.length === 1,
    });
    expect(out).toBeNull();
    expect(seen).toEqual([1]);
  });

  describe('refuses, before writing anything', () => {
    const drop = (text: string) => text.split('\n').slice(1).join('\n');

    it.each([
      ['a morphology file a line short', { morphology: drop(texts.morphology) }, /morphology.txt has 64 lines, expected 65/],
      ['a meanings file a line short', { meanings: drop(texts.meanings) }, /word-by-word.txt has 64 lines, expected 65/],
      ['an empty meaning', { meanings: texts.meanings.replace('(of) Allah,', ' ') }, /word-by-word.txt 1:1:2/],
      ['a tag it does not know', { morphology: texts.morphology.replace('POS:PN', 'POS:XX') }, /unknown part of speech/],
      ['a graph naming a word the muṣḥaf does not have', { syntax: texts.syntax.replace('word(1:1:4)', 'word(1:1:5)') }, /1:1:5 is not a word/],
    ])('%s', async (_name, over, message) => {
      const seen: number[] = [];
      await expect(
        buildWordStudyIndex({ ...texts, ...over }, EXCERPT_COUNTS, s => void seen.push(s.surah), {
          expectWords: EXCERPT_WORDS,
        }),
      ).rejects.toThrow(message as RegExp);
      if (!/empty meaning|tag it does not know/.test(_name)) expect(seen).toEqual([]);
    });

    it('a muṣḥaf whose count is not the expected one', async () => {
      await expect(build({}, EXCERPT_COUNTS, 77429)).rejects.toThrow(WordStudyParseError);
      await expect(build({}, EXCERPT_COUNTS, 77429)).rejects.toThrow(/the muṣḥaf has 65 words, expected 77429/);
    });
  });
});
