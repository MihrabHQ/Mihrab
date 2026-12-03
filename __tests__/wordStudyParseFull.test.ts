/**
 * The parsers over the whole of the four pinned corpus files, checked
 * against the totals measured in phase 0 (docs/quran-word-study-plan.md
 * §2). The files are not in the repository, so this runs only with
 * WORD_STUDY_DIR set to a directory holding them — the one
 * `node scripts/word-study/make-fixtures.js` downloads and verifies:
 *
 *   WORD_STUDY_DIR=/tmp/mihrab-word-study npx jest wordStudyParseFull
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  graphAyahs,
  nodeSegments,
  parseLemmas,
  parseMeaning,
  parseSyntax,
  parseWordLine,
  type Segment,
  type StemSegment,
} from '../src/quran/wordStudy/parse';
import { toArabic } from '../src/quran/wordStudy/buckwalter';
import { ayahWordCounts } from '../src/quran/wordStudy/wordCounts';

const dir = process.env.WORD_STUDY_DIR;
const maybe = dir ? describe : describe.skip;

const read = (f: string) => fs.readFileSync(path.join(dir as string, f), 'utf8');
const lines = (f: string) => {
  const l = read(f).split('\n');
  if (l[l.length - 1] === '') l.pop();
  return l;
};

maybe('word study: the whole corpus parses (WORD_STUDY_DIR)', () => {
  if (!dir) {
    it('needs WORD_STUDY_DIR', () => undefined);
    return;
  }
  const glosses = parseLemmas(read('lemmas.txt'));
  const morph = lines('morphology.txt');
  const words: Segment[][] = morph.map((l, i) => parseWordLine(l, glosses, `morphology.txt line ${i + 1}`));
  const meanings = lines('word-by-word.txt').map((l, i) => parseMeaning(l, `word-by-word.txt line ${i + 1}`));
  const graphs = parseSyntax(read('syntax.txt'));

  // Locations, from the muṣḥaf's own counts (wordStudyAlignment.test.ts).
  const locIndex = new Map<string, number>();
  let i = 0;
  ayahWordCounts('v2').forEach((ayahs, s) =>
    ayahs.forEach((n, a) => {
      for (let w = 1; w <= n; w++) locIndex.set(`${s + 1}:${a + 1}:${w}`, i++);
    }),
  );

  const stems = words.flatMap(w => w.filter((s): s is StemSegment => s.k === 'stem'));

  it('every line of every file parses, and the files agree in length', () => {
    expect(words).toHaveLength(77429);
    expect(meanings).toHaveLength(77429);
    expect(locIndex.size).toBe(77429);
    expect(glosses.size).toBe(1595);
    expect(glosses.get('tabay~ana')).toBe('to investigate; to become clear');
    expect(graphs).toHaveLength(7373);
  });

  it('matches the phase-0 counts of morphology.txt', () => {
    expect(words.filter(w => w.filter(s => s.k === 'stem').length === 2)).toHaveLength(488);
    expect(words.filter(w => w.filter(s => s.k === 'stem').length > 2)).toHaveLength(0);
    expect(new Set(stems.map(s => s.lemKey).filter(Boolean)).size).toBe(4835);
    expect(new Set(stems.map(s => s.root).filter(Boolean)).size).toBe(1642);
    expect(words.filter(w => !w.some(s => s.k === 'stem' && s.root))).toHaveLength(27462);
    expect(stems.filter(s => s.mood === 'JUS')).toHaveLength(1422);
    expect(stems.filter(s => s.mood === 'SUBJ')).toHaveLength(1324);
    expect(words.filter(w => w.some(s => s.k === 'en'))).toHaveLength(243);
    expect(stems.filter(s => s.f.includes('P'))).toHaveLength(386);
    expect(stems.filter(s => s.sp === toArabic('<in~'))).toHaveLength(2342);
    expect(stems.filter(s => s.sp === toArabic('kaAn'))).toHaveLength(1498);
    expect(stems.filter(s => s.sp === toArabic('kaAd'))).toHaveLength(32);
    const prons = new Set(words.flatMap(w => w.flatMap(s => (s.k === 'pron' ? [s.v] : []))));
    expect(prons.size).toBe(14);
    expect(words.filter(w => w.filter(s => s.k === 'pron').length === 2)).toHaveLength(11);
  });

  it('every lemma with a gloss is a lemma of the text', () => {
    const used = new Set(stems.map(s => s.lemKey));
    expect([...glosses.keys()].filter(k => !used.has(k))).toEqual([]);
    expect(stems.filter(s => s.g !== undefined).length).toBeGreaterThan(0);
  });

  it('matches the phase-0 counts of syntax.txt', () => {
    const ayahs = new Set(graphs.flatMap(graphAyahs));
    expect(ayahs.size).toBe(2436);
    expect(graphs.filter(g => graphAyahs(g).length > 1)).toHaveLength(67);
    for (const g of graphs) {
      for (const n of g.nodes) if (Array.isArray(n)) expect(locIndex.has(`${n[0]}:${n[1]}:${n[2]}`)).toBe(true);
    }
    const hidden = new Set(graphs.flatMap(g => g.nodes.flatMap(n => (Array.isArray(n) ? [] : [n.hidden]))));
    expect([...hidden].sort()).toEqual(['ACC', 'ADJ', 'N', 'P', 'PRON', 'SUB', 'T', 'V', 'VOC']);
    expect(new Set(graphs.flatMap(g => g.phrases.map(p => p.kind))).size).toBe(6);
    expect(new Set(graphs.flatMap(g => g.edges.map(e => e.label))).size).toBe(45);
  });

  it('the segment rule gives the node count of all but one word line (6:150:2)', () => {
    const missed: string[] = [];
    let lines_ = 0;
    for (const g of graphs) {
      const perLine = new Map<string, number>();
      // A word line's nodes are consecutive and share one location and kind.
      for (const n of g.nodes) {
        if (!Array.isArray(n)) continue;
        const key = `${n[0]}:${n[1]}:${n[2]}${n[4] ? 'r' : ''}`;
        if (n[3] === 0) lines_++;
        perLine.set(key, Math.max(perLine.get(key) ?? 0, n[3] + 1));
      }
      for (const [key, count] of perLine) {
        const loc = key.replace(/r$/, '');
        const w = words[locIndex.get(loc) as number];
        if (nodeSegments(w).length !== count) missed.push(loc);
      }
    }
    expect(lines_).toBe(34880);
    expect(missed).toEqual(['6:150:2']);
  });
});
