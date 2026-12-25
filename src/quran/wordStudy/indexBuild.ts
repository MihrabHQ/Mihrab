/**
 * The on-device index, built from the four corpus files
 * (docs/quran-word-study-plan.md §4). Pure: text in, records out — the
 * store (`wordStudyStore.ts`) reads the files and writes what this hands
 * it, one surah at a time.
 *
 * ── LINES TO WORDS ────────────────────────────────────────────────────
 *
 * The files carry no locations: line N of `morphology.txt` and of
 * `word-by-word.txt` is the muṣḥaf's Nth word. The builder walks the
 * surahs with the per-āyah word counts of the bundled layout
 * (`wordCounts.ts`), and stops — writing nothing — if the line counts or
 * the total disagree. A meaning shown under the wrong word is the one
 * failure this feature must never have (§7).
 */
import {
  graphAyahs,
  nodeSegments,
  parseLemmas,
  parseMeaning,
  parseSyntax,
  parseWordLine,
  WordStudyParseError,
  type Graph,
  type Segment,
} from './parse';
import { totalWords, type AyahWordCounts } from './wordCounts';
import { sure } from '../../utils/sure';

/** The Ḥafṣ muṣḥaf's words, and the corpus's lines. */
export const WORD_STUDY_WORDS = 77429;

export type WordRecord = {
  /** The corpus's English meaning, exactly as published. */
  m: string;
  /** The word's segments in order (§2.3). */
  s: Segment[];
  /**
   * How many nodes the treebank gives the word, for words it covers. A node
   * is named by its segment only when this equals `nodeSegments(s).length`.
   */
  n?: number;
};

export type AyahIndex = {
  w: WordRecord[];
  /** Indices into the surah's `graphs` of the graphs this āyah owns words in. */
  g: number[];
};

export type SurahIndex = {
  v: 1;
  surah: number;
  /** `ayahs[a - 1]`. */
  ayahs: AyahIndex[];
  graphs: Graph[];
};

/** One root's places, in muṣḥaf order: `[surah, ayah, position, lemmaIndex]`. */
export type RootEntry = {
  n: number;
  surahs: number;
  /** The root's lemmas as shown; `at`'s last number indexes this (−1: none). */
  lemmas: string[];
  at: Array<[number, number, number, number]>;
};

export type RootsIndex = Record<string, RootEntry>;

export type WordStudyTexts = {
  morphology: string;
  meanings: string;
  lemmas: string;
  syntax: string;
};

export type IndexTotals = {
  words: number;
  roots: number;
  twoStemWords: number;
  graphs: number;
  graphAyahs: number;
  /** Treebank word lines (one per `word`/`reference` line). */
  nodeLines: number;
  /** Locations of words whose treebank count the segment rule does not give. */
  unexplained: string[];
};

function lines(text: string): string[] {
  const all = text.split('\n');
  if (all[all.length - 1] === '') all.pop();
  return all;
}

/**
 * Build the index. `onSurah` receives each surah's record in order and may
 * be async (the store writes it and yields to the UI there); `shouldStop`
 * is asked between surahs. Throws `WordStudyParseError` on anything that
 * does not agree, before the first surah is handed out where it can.
 */
export async function buildWordStudyIndex(
  texts: WordStudyTexts,
  counts: AyahWordCounts,
  onSurah: (index: SurahIndex) => Promise<void> | void,
  opts: { expectWords?: number; shouldStop?: () => boolean } = {},
): Promise<{ roots: RootsIndex; totals: IndexTotals } | null> {
  const expect = opts.expectWords ?? WORD_STUDY_WORDS;
  const morph = lines(texts.morphology);
  const meanings = lines(texts.meanings);
  const total = totalWords(counts);
  if (total !== expect) throw new WordStudyParseError(`the muṣḥaf has ${total} words, expected ${expect}`);
  if (morph.length !== expect) {
    throw new WordStudyParseError(`morphology.txt has ${morph.length} lines, expected ${expect}`);
  }
  if (meanings.length !== expect) {
    throw new WordStudyParseError(`word-by-word.txt has ${meanings.length} lines, expected ${expect}`);
  }
  const glosses = parseLemmas(texts.lemmas);
  const graphs = parseSyntax(texts.syntax);

  // Where each graph belongs, and each word's treebank node count.
  const wordsIn = (s: number, a: number) => counts[s - 1]?.[a - 1] ?? 0;
  const graphsOf = new Map<string, number[]>();
  const nodesOf = new Map<string, number>();
  let nodeLines = 0;
  graphs.forEach((g, gi) => {
    for (const node of g.nodes) {
      if (!Array.isArray(node)) continue;
      const [s, a, p, i, ref] = node;
      if (p > wordsIn(s, a)) {
        throw new WordStudyParseError(`syntax.txt graph ${gi + 1}: ${s}:${a}:${p} is not a word of the muṣḥaf`);
      }
      if (i === 0) nodeLines++;
      if (ref) continue;
      const loc = `${s}:${a}:${p}`;
      nodesOf.set(loc, Math.max(nodesOf.get(loc) ?? 0, i + 1));
    }
    for (const key of graphAyahs(g)) {
      const list = graphsOf.get(key) ?? [];
      list.push(gi);
      graphsOf.set(key, list);
    }
  });

  type RootAcc = { keys: Map<string, number>; lemmas: string[]; at: RootEntry['at']; surahs: Set<number> };
  const rootAcc = new Map<string, RootAcc>();
  let line = 0;
  let twoStemWords = 0;
  const unexplained: string[] = [];

  for (let s = 1; s <= counts.length; s++) {
    if (opts.shouldStop?.()) return null;
    const ayahs: AyahIndex[] = [];
    const surahGraphs: Graph[] = [];
    const localGraph = new Map<number, number>();
    (counts[s - 1] ?? []).forEach((n, ai) => {
      const a = ai + 1;
      const w: WordRecord[] = [];
      for (let p = 1; p <= n; p++, line++) {
        const where = `${s}:${a}:${p} (line ${line + 1})`;
        const segs = parseWordLine(morph[line] ?? '', glosses, `morphology.txt ${where}`);
        const rec: WordRecord = { m: parseMeaning(meanings[line] ?? '', `word-by-word.txt ${where}`), s: segs };
        const loc = `${s}:${a}:${p}`;
        const tree = nodesOf.get(loc);
        if (tree !== undefined) {
          rec.n = tree;
          if (nodeSegments(segs).length !== tree) unexplained.push(loc);
        }
        let stems = 0;
        for (const seg of segs) {
          if (seg.k !== 'stem') continue;
          stems++;
          if (!seg.root) continue;
          let acc = rootAcc.get(seg.root);
          if (!acc) {
            acc = { keys: new Map(), lemmas: [], at: [], surahs: new Set() };
            rootAcc.set(seg.root, acc);
          }
          let li = -1;
          if (seg.lemKey !== undefined) {
            li = acc.keys.get(seg.lemKey) ?? -1;
            if (li < 0) {
              li = acc.lemmas.length;
              acc.keys.set(seg.lemKey, li);
              acc.lemmas.push(seg.lem ?? '');
            }
          }
          acc.at.push([s, a, p, li]);
          acc.surahs.add(s);
        }
        if (stems === 2) twoStemWords++;
        w.push(rec);
      }
      const g: number[] = [];
      for (const gi of graphsOf.get(`${s}:${a}`) ?? []) {
        let local = localGraph.get(gi);
        if (local === undefined) {
          local = surahGraphs.length;
          localGraph.set(gi, local);
          surahGraphs.push(sure(graphs[gi], `sentence ${gi}`));
        }
        g.push(local);
      }
      ayahs.push({ w, g });
    });
    await onSurah({ v: 1, surah: s, ayahs, graphs: surahGraphs });
  }

  const roots: RootsIndex = {};
  for (const [root, acc] of rootAcc) {
    roots[root] = { n: acc.at.length, surahs: acc.surahs.size, lemmas: acc.lemmas, at: acc.at };
  }
  return {
    roots,
    totals: {
      words: line,
      roots: rootAcc.size,
      twoStemWords,
      graphs: graphs.length,
      graphAyahs: graphsOf.size,
      nodeLines,
      unexplained,
    },
  };
}
