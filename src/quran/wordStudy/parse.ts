/**
 * Parsers for the four Quranic Arabic Corpus files
 * (docs/quran-word-study-plan.md §2.3, §2.4, §4). Pure: text in, values
 * out, no file system, so every rule is tested on fixtures.
 *
 * Strict by design. A malformed line, a tag outside `tags.ts`, or a token
 * out of order throws a `WordStudyParseError` naming what and where. The
 * index builder lets that error stop the build: nothing the corpus does
 * not say is ever shown.
 */

import { lemmaToArabic, rootToArabic, toArabic } from './buckwalter';
import {
  ASPECTS,
  ATTACHED_PRONOUNS,
  EDGE_LABELS,
  FEATURES,
  HIDDEN_KINDS,
  HIDDEN_PRONOUNS,
  MOODS,
  PHRASE_KINDS,
  POS_TAGS,
  PREFIXES,
  SPECIAL_GROUPS,
  type Mood,
} from './tags';
import { sure } from '../../utils/sure';

export class WordStudyParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WordStudyParseError';
  }
}

function fail(where: string, what: string): never {
  throw new WordStudyParseError(where ? `${where}: ${what}` : what);
}

const has = (list: readonly string[], v: string) => list.includes(v);

// ---- morphology.txt ---------------------------------------------------

export type StemSegment = {
  k: 'stem';
  pos: string;
  /** The lemma in Arabic, its disambiguating digit dropped. Absent where the corpus gives none. */
  lem?: string;
  /** The lemma as the corpus writes it, digit and all: the key of `lemmas.txt`. */
  lemKey?: string;
  /** `lemmas.txt`'s gloss of the lemma, where it has one. */
  g?: string;
  /** The root in Arabic, unspaced. Absent for particles, pronouns and most names. */
  root?: string;
  /** Bare features in the order the corpus lists them. */
  f: string[];
  mood?: Mood;
  /** إنّ / كان / كاد group, in Arabic. */
  sp?: string;
};

export type Segment =
  | { k: 'pre'; t: string }
  | StemSegment
  | { k: 'subj' } // derived (§2.4), never in the file
  | { k: 'en' } // +n:EMPH, the energetic nūn
  | { k: 'voc' } // +VOC
  | { k: 'pron'; v: string };

/**
 * One line of `morphology.txt`: prefixes, then one or more stems, then
 * `+n:EMPH`, `+VOC` and `PRON:…` (once or twice), in that order.
 *
 * `glosses` is `parseLemmas`'s result; a stem whose lemma it has gets `g`.
 */
export function parseWordLine(
  line: string,
  glosses?: ReadonlyMap<string, string>,
  where = '',
): Segment[] {
  if (line.trim() !== line || line === '') fail(where, `malformed line "${line}"`);
  const tokens = line.split(' ');
  if (tokens.some(t => t === '')) fail(where, `double space in "${line}"`);

  const segs: Segment[] = [];
  // 0 prefixes, 1 stems, 2 after +n:EMPH, 3 after +VOC, 4 after PRON:
  let phase = 0;
  let stem: StemSegment | null = null;

  tokens.forEach((tok, ti) => {
    if (tok === '+n:EMPH' || tok === '+VOC' || tok.startsWith('PRON:')) {
      const at = tok === '+n:EMPH' ? 2 : tok === '+VOC' ? 3 : 4;
      if (phase < 1) fail(where, `"${tok}" before any stem in "${line}"`);
      // Two attached pronouns are allowed (11 words: فَسَيَكْفِيكَهُمُ, 2:137);
      // every other suffix comes at most once.
      const second = at === 4 && phase === 4 && segs.filter(s => s.k === 'pron').length === 1;
      if (phase >= at && !second) fail(where, `"${tok}" out of order in "${line}"`);
      phase = at;
      stem = null;
      if (at === 2) segs.push({ k: 'en' });
      else if (at === 3) segs.push({ k: 'voc' });
      else {
        const v = tok.slice(5);
        if (!has(ATTACHED_PRONOUNS, v)) fail(where, `unknown attached pronoun "${tok}"`);
        segs.push({ k: 'pron', v });
      }
      return;
    }
    if (tok.endsWith('+')) {
      // A preposition written joined to the word before it closes that
      // word's line, in reading order: فَمَالِ is f:REM+ maA l:P+ (4:78:30,
      // 70:36:1), and the treebank gives it a node in that place.
      const trailing = phase === 1 && ti === tokens.length - 1 && tok === 'l:P+';
      if (phase !== 0 && !trailing) fail(where, `prefix "${tok}" after a stem in "${line}"`);
      const t = tok.slice(0, -1);
      if (!has(PREFIXES, t)) fail(where, `unknown prefix "${tok}"`);
      segs.push({ k: 'pre', t });
      return;
    }
    if (tok.startsWith('POS:')) {
      if (phase > 1) fail(where, `stem "${tok}" after a suffix in "${line}"`);
      const pos = tok.slice(4);
      if (!has(POS_TAGS, pos)) fail(where, `unknown part of speech "${tok}"`);
      phase = 1;
      stem = { k: 'stem', pos, f: [] };
      segs.push(stem);
      return;
    }
    if (!stem) fail(where, `"${tok}" outside a stem in "${line}"`);
    const s = stem as StemSegment;
    const colon = tok.indexOf(':');
    const key = colon > 0 ? tok.slice(0, colon) : '';
    const val = colon > 0 ? tok.slice(colon + 1) : '';
    if (key === 'LEM') {
      if (s.lemKey !== undefined) fail(where, `two lemmas in one stem in "${line}"`);
      s.lemKey = val;
      s.lem = lemmaToArabic(val);
      const g = glosses?.get(val);
      if (g !== undefined) s.g = g;
    } else if (key === 'ROOT') {
      if (s.root !== undefined) fail(where, `two roots in one stem in "${line}"`);
      if (!/^[$*A-Za-z]{2,}$/.test(val)) fail(where, `malformed root "${tok}"`);
      s.root = rootToArabic(val);
    } else if (key === 'MOOD') {
      if (s.mood !== undefined) fail(where, `two moods in one stem in "${line}"`);
      if (!has(MOODS, val)) fail(where, `unknown mood "${tok}"`);
      s.mood = val as Mood;
    } else if (key === 'SP') {
      if (s.sp !== undefined) fail(where, `two SP groups in one stem in "${line}"`);
      if (!has(SPECIAL_GROUPS, val)) fail(where, `unknown SP group "${tok}"`);
      s.sp = toArabic(val);
    } else if (has(FEATURES, tok)) {
      if (s.f.includes(tok)) fail(where, `feature "${tok}" twice in "${line}"`);
      s.f.push(tok);
    } else {
      fail(where, `unknown tag "${tok}" in "${line}"`);
    }
  });
  if (phase === 0) fail(where, `no stem in "${line}"`);
  return segs;
}

/** The stem a card leads with: the first with a root, else the first. */
export function mainStem(segs: readonly Segment[]): StemSegment {
  const stems = segs.filter((s): s is StemSegment => s.k === 'stem');
  return sure(stems.find(s => s.root !== undefined) ?? stems[0], 'the word’s stem');
}

// ---- the treebank's segments (§2.4) ------------------------------------

const PERSON_OF = (s: StemSegment) => s.f.find(x => /^[123]/.test(x));

const IMPF_SUBJ = ['2D', '2FD', '2FP', '2MD', '2MP', '3FD', '3FP', '3MD', '3MP'];
const IMPF_SUBJ_EN = ['2D', '2FD', '2FP', '2MD', '3FD', '3FP', '3MD'];
const IMPV_SUBJ = ['2D', '2FP', '2FS', '2MD', '2MP', '3FP', '3MP'];

/**
 * Whether the treebank gives this verb stem a node of its own for its
 * subject pronoun suffix. `energetic`: the word carries `+n:EMPH`, whose
 * nūn takes the plural wāw's place.
 */
export function hasSubjectSuffix(s: StemSegment, energetic: boolean): boolean {
  if (s.pos !== 'V') return false;
  const person = PERSON_OF(s);
  if (!person) return false;
  const aspect = s.f.find(x => has(ASPECTS, x));
  if (aspect === 'PERF') return person !== '3MS' && person !== '3FS';
  if (aspect === 'IMPF') return (energetic ? IMPF_SUBJ_EN : IMPF_SUBJ).includes(person);
  if (aspect === 'IMPV') return IMPV_SUBJ.includes(person);
  return false;
}

/**
 * The word's segments as the treebank numbers its nodes: no `Al+`, and a
 * `subj` after each verb stem the rule gives one. `nodeSegments(w)[i]` is
 * the segment the word's node `i` stands for — when the treebank's count
 * for the word equals this list's length. Where it does not (6:150:2), no
 * node of that word is given a segment.
 */
export function nodeSegments(segs: readonly Segment[]): Segment[] {
  const energetic = segs.some(s => s.k === 'en');
  const out: Segment[] = [];
  for (const s of segs) {
    if (s.k === 'pre' && s.t === 'Al') continue;
    out.push(s);
    if (s.k === 'stem' && hasSubjectSuffix(s, energetic)) out.push({ k: 'subj' });
  }
  return out;
}

// ---- word-by-word.txt -------------------------------------------------

/** A word's English meaning, exactly as published. */
export function parseMeaning(line: string, where = ''): string {
  if (line.trim() === '' || line.includes('\t')) fail(where, `malformed meaning "${line}"`);
  return line;
}

// ---- lemmas.txt -------------------------------------------------------

/**
 * `lemma<TAB>gloss`, sometimes with a third column (a one-word English key
 * the app does not use). A lemma listed twice (`tabay~ana`) gets both
 * glosses, joined with "; ", in the file's order.
 */
export function parseLemmas(text: string): Map<string, string> {
  const out = new Map<string, string>();
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  lines.forEach((line, i) => {
    const where = `lemmas.txt line ${i + 1}`;
    const cols = line.split('\t');
    if (cols.length < 2 || cols.length > 3 || cols.some(c => c.trim() === '' || c.trim() !== c)) {
      fail(where, `malformed line "${line}"`);
    }
    const [lemma = '', gloss = ''] = cols;
    lemmaToArabic(lemma); // every character must map
    const prev = out.get(lemma);
    out.set(lemma, prev === undefined ? gloss : `${prev}; ${gloss}`);
  });
  return out;
}

// ---- syntax.txt -------------------------------------------------------

/** A word of the Qur'an in a graph: `[surah, ayah, position, nodeIndex, isReference]`. */
export type GraphWordNode = [number, number, number, number, boolean];
/** A node the grammar implies but the text does not write. */
export type GraphHiddenNode = { hidden: string; pronoun?: string };
export type GraphNode = GraphWordNode | GraphHiddenNode;
/**
 * Nodes and phrases share one numbering: the corpus's `n1` is 0, and
 * phrases follow the nodes (`nodes.length + i`).
 */
export type GraphPhrase = { kind: string; from: number; to: number };
export type GraphEdge = { label: string; dep: number; head: number };
export type Graph = { nodes: GraphNode[]; phrases: GraphPhrase[]; edges: GraphEdge[] };

const NAME = /^n([1-9]\d*)$/;
const LOC = /^([1-9]\d*):([1-9]\d*):([1-9]\d*)$/;

function nameIndex(name: string, where: string): number {
  const m = NAME.exec(name);
  if (!m) fail(where, `malformed node name "${name}"`);
  return Number(m![1]) - 1;
}

function parseGraph(block: string, where: string): Graph {
  const lines = block.split('\n').filter(l => l !== '');
  const nodes: GraphNode[] = [];
  const phrases: GraphPhrase[] = [];
  const edges: GraphEdge[] = [];
  let section = '';
  const order = ['-- words', '-- phrases', '-- edges'];

  const expectName = (name: string, at: string) => {
    const i = nameIndex(name, at);
    const next = nodes.length + phrases.length;
    if (i !== next) fail(at, `node "${name}" out of sequence (expected n${next + 1})`);
  };
  const ref = (name: string, at: string, limit: number) => {
    const i = nameIndex(name, at);
    if (i >= limit) fail(at, `"${name}" names nothing defined`);
    return i;
  };

  for (const line of lines) {
    const at = `${where}, "${line}"`;
    if (line.startsWith('--')) {
      const si = order.indexOf(line);
      if (si < 0 || si <= order.indexOf(section)) fail(at, 'unexpected section');
      if (section === '' && si !== 0) fail(at, 'graph does not start with its words');
      section = line;
      continue;
    }
    if (section === '-- words') {
      const m = /^(n\d+(?:, n\d+)*) = (word|reference|[A-Z]+)\((.+)\)$/.exec(line);
      if (!m) return fail(at, 'malformed word line');
      const [, listed = '', kind = '', what = ''] = m;
      const names = listed.split(', ');
      if (kind === 'word' || kind === 'reference') {
        const loc = LOC.exec(what);
        if (!loc) fail(at, 'malformed location');
        names.forEach((n, nodeIndex) => {
          expectName(n, at);
          nodes.push([Number(loc![1]), Number(loc![2]), Number(loc![3]), nodeIndex, kind === 'reference']);
        });
      } else {
        if (names.length !== 1) fail(at, 'a hidden node with several names');
        expectName(names[0] ?? '', at);
        if (kind === 'PRON') {
          if (!has(HIDDEN_PRONOUNS, what)) return fail(at, 'unknown hidden pronoun');
          nodes.push({ hidden: 'PRON', pronoun: what });
        } else {
          if (!has(HIDDEN_KINDS, kind) || what !== '*') return fail(at, 'unknown hidden node');
          nodes.push({ hidden: kind });
        }
      }
    } else if (section === '-- phrases') {
      const m = /^(n\d+) = ([A-Z]+)\((n\d+) - (n\d+)\)$/.exec(line);
      if (!m) return fail(at, 'malformed phrase');
      const [, name = '', kind = '', from = '', to = ''] = m;
      if (!has(PHRASE_KINDS, kind)) return fail(at, 'unknown phrase kind');
      expectName(name, at);
      const limit = nodes.length + phrases.length;
      phrases.push({ kind, from: ref(from, at, limit), to: ref(to, at, limit) });
    } else if (section === '-- edges') {
      const m = /^([a-z]+)\((n\d+) - (n\d+)\)$/.exec(line);
      if (!m) return fail(at, 'malformed edge');
      const [, label = '', dep = '', head = ''] = m;
      if (!has(EDGE_LABELS, label)) return fail(at, 'unknown relation label');
      const limit = nodes.length + phrases.length;
      edges.push({ label, dep: ref(dep, at, limit), head: ref(head, at, limit) });
    } else {
      fail(at, 'line outside a section');
    }
  }
  if (!nodes.some(n => Array.isArray(n) && !n[4])) fail(where, 'graph has no word of its own');
  return { nodes, phrases, edges };
}

/** All of `syntax.txt`: graphs separated by a line `go`, the file ending in one. */
export function parseSyntax(text: string): Graph[] {
  const blocks = text.split(/\n?^go$\n?/m);
  const last = blocks.pop();
  if (last !== '') fail('syntax.txt', 'does not end with "go"');
  return blocks.map((b, i) => parseGraph(b, `syntax.txt graph ${i + 1}`));
}

/** The words of a graph that are its own (not `reference`), as "s:a". */
export function graphAyahs(g: Graph): string[] {
  const seen = new Set<string>();
  for (const n of g.nodes) if (Array.isArray(n) && !n[4]) seen.add(`${n[0]}:${n[1]}`);
  return [...seen];
}
