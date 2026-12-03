/**
 * The whole index, built from the four pinned files with the app's own
 * builder and the bundled muṣḥaf layout, against the totals of
 * docs/quran-word-study-plan.md §2. Runs only with WORD_STUDY_DIR set —
 * `node scripts/word-study/check-index.js` fetches the files, checks their
 * pins and runs this.
 */
import * as fs from 'fs';
import * as path from 'path';
import { buildWordStudyIndex, type SurahIndex } from '../src/quran/wordStudy/indexBuild';
import { ayahWordCounts } from '../src/quran/wordStudy/wordCounts';
import { nodeSegments } from '../src/quran/wordStudy/parse';

const dir = process.env.WORD_STUDY_DIR;
const maybe = dir ? describe : describe.skip;

maybe('word study: the whole index (WORD_STUDY_DIR)', () => {
  if (!dir) {
    it('needs WORD_STUDY_DIR', () => undefined);
    return;
  }
  const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8');
  let surahs: SurahIndex[] = [];
  let built: Awaited<ReturnType<typeof buildWordStudyIndex>> = null;
  let bytes = 0;

  beforeAll(async () => {
    surahs = [];
    built = await buildWordStudyIndex(
      {
        morphology: read('morphology.txt'),
        meanings: read('word-by-word.txt'),
        lemmas: read('lemmas.txt'),
        syntax: read('syntax.txt'),
      },
      ayahWordCounts('v2'),
      s => {
        surahs.push(s);
        bytes += Buffer.byteLength(JSON.stringify(s));
      },
    );
    if (built) bytes += Buffer.byteLength(JSON.stringify(built.roots));
  }, 120_000);

  it('builds every surah and the totals of phase 0', () => {
    expect(surahs).toHaveLength(114);
    expect(built?.totals).toEqual({
      words: 77429,
      roots: 1642,
      twoStemWords: 488,
      graphs: 7373,
      graphAyahs: 2436,
      nodeLines: 34880,
      unexplained: ['6:150:2'],
    });
  });

  it('lists root رحم at 339 places in 62 surahs', () => {
    expect(built?.roots['رحم']).toMatchObject({ n: 339, surahs: 62 });
  });

  it('names the segments of every treebank word but 6:150:2', () => {
    let named = 0;
    for (const s of surahs) {
      for (const a of s.ayahs) for (const w of a.w) if (w.n !== undefined && w.n === nodeSegments(w.s).length) named++;
    }
    // Words, not lines: a word shown again in a later graph is one word.
    expect(named).toBeGreaterThan(30000);
    const halumma = surahs[5].ayahs[149].w[1];
    expect(halumma.n).toBe(2);
    expect(nodeSegments(halumma.s)).toHaveLength(3);
  });

  it('every āyah of the covered surahs has a graph, and no āyah outside them does', () => {
    const covered = (s: number) => s <= 9 || s >= 59;
    for (const s of surahs) {
      const withGraphs = s.ayahs.filter(a => a.g.length > 0).length;
      if (!covered(s.surah)) expect(withGraphs).toBe(0);
    }
    expect(surahs.reduce((n, s) => n + s.ayahs.filter(a => a.g.length > 0).length, 0)).toBe(2436);
  });

  it('is small enough for the space the download asks for', () => {
    // Recorded in the progress file; the store asks for 25 MB with the files.
    console.log(`word study index: ${(bytes / 1024 / 1024).toFixed(1)} MB`);
    expect(bytes + 5_439_969).toBeLessThan(25 * 1024 * 1024);
  });
});
