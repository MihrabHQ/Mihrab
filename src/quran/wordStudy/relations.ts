/**
 * An āyah's grammar relations as lines (docs/quran-word-study-plan.md §5.6),
 * apart from the sheet so they are tested without one.
 *
 *   One line per edge of every graph the āyah owns words in, dependent
 *   first: the dependent, the relation, the head. A word node is its word,
 *   and — when the word has several nodes and the treebank's count agrees
 *   with the segment rule (§2.4) — the segment in brackets; where it does
 *   not agree (6:150:2), the word alone. A hidden node is its kind in
 *   brackets; a phrase node is the words of its span; a word shown again
 *   from an earlier graph (`reference`) carries its āyah.
 *
 * What a word is written as comes from the caller (`wordText`); where the
 * caller has no text for it, its place stands in, never another word.
 */
import { labelKeys, type Translate } from './labels';
import { nodeSegments, type Graph, type GraphHiddenNode, type GraphWordNode, type Segment } from './parse';
import type { WordRecord } from './indexBuild';
import { sure } from '../../utils/sure';

/** A word of the Qur'an by its place. */
export type WordPlace = { surah: number; ayah: number; position: number };

export type NodeView =
  | { kind: 'word'; at: WordPlace; segment: Segment | null; reference: boolean }
  | { kind: 'hidden'; hidden: string; pronoun?: string }
  | { kind: 'phrase'; phrase: string; words: WordPlace[] };

export type RelationLine = {
  label: string;
  dep: NodeView;
  head: NodeView;
  /** The word of this āyah a tap on the line selects: the dependent's first; none for a hidden one. */
  select: number | null;
};

const isWord = (n: Graph['nodes'][number]): n is GraphWordNode => Array.isArray(n);

/** The node indices a node or phrase covers, first and last. */
function span(g: Graph, i: number, depth = 0): [number, number] {
  if (i < g.nodes.length || depth > 64) return [i, i];
  const p = g.phrases[i - g.nodes.length];
  if (!p) return [i, i];
  return [span(g, p.from, depth + 1)[0], span(g, p.to, depth + 1)[1]];
}

/** The distinct words a node or phrase covers, in order; hidden nodes have none. */
function wordsOf(g: Graph, i: number): WordPlace[] {
  const [lo, hi] = span(g, i);
  const out: WordPlace[] = [];
  for (let k = lo; k <= hi && k < g.nodes.length; k++) {
    const n = g.nodes[k];
    if (n === undefined) continue;
    if (!isWord(n)) continue;
    const last = out[out.length - 1];
    if (last && last.surah === n[0] && last.ayah === n[1] && last.position === n[2]) continue;
    out.push({ surah: n[0], ayah: n[1], position: n[2] });
  }
  return out;
}

function viewOf(
  g: Graph,
  i: number,
  record: (at: WordPlace) => WordRecord | undefined,
): NodeView {
  if (i >= g.nodes.length) {
    const p = g.phrases[i - g.nodes.length];
    return { kind: 'phrase', phrase: p?.kind ?? 'S', words: wordsOf(g, i) };
  }
  const n = sure(g.nodes[i], 'a node of the sentence');
  if (!isWord(n)) {
    const h = n as GraphHiddenNode;
    return h.pronoun ? { kind: 'hidden', hidden: h.hidden, pronoun: h.pronoun } : { kind: 'hidden', hidden: h.hidden };
  }
  const at = { surah: n[0], ayah: n[1], position: n[2] };
  const rec = record(at);
  let segment: Segment | null = null;
  if (rec && rec.n != null && rec.n > 1) {
    const segs = nodeSegments(rec.s);
    if (segs.length === rec.n) segment = segs[n[3]] ?? null;
  }
  return { kind: 'word', at, segment, reference: n[4] };
}

/** Every relation of the āyah's graphs, graph by graph, edge by edge as the corpus lists them. */
export function relationLines(
  graphs: readonly Graph[],
  here: { surah: number; ayah: number },
  record: (at: WordPlace) => WordRecord | undefined,
): RelationLine[] {
  const out: RelationLine[] = [];
  for (const g of graphs) {
    for (const e of g.edges) {
      const dep = viewOf(g, e.dep, record);
      const head = viewOf(g, e.head, record);
      const first =
        dep.kind === 'word' ? (dep.reference ? null : dep.at) : dep.kind === 'phrase' ? dep.words[0] ?? null : null;
      const select = first && first.surah === here.surah && first.ayah === here.ayah ? first.position : null;
      out.push({ label: e.label, dep, head, select });
    }
  }
  return out;
}

/** A segment's name, for the brackets after its word. */
export function segmentLabel(t: Translate, s: Segment): string {
  switch (s.k) {
    case 'pre':
      return t(labelKeys.prefix(s.t));
    case 'stem':
      return t(labelKeys.pos(s.pos));
    case 'subj':
      return t(labelKeys.part('subj'));
    case 'en':
      return t(labelKeys.part('en'));
    case 'voc':
      return t(labelKeys.part('voc'));
    case 'pron':
      return t(labelKeys.pos('PRON'));
  }
}

/** A node as it is read in a line; `wordText` gives a word as written, or null. */
export function nodeText(
  t: Translate,
  v: NodeView,
  wordText: (at: WordPlace) => string | null,
): string {
  const word = (at: WordPlace) => wordText(at) ?? `${at.surah}:${at.ayah}:${at.position}`;
  if (v.kind === 'hidden') return `(${t(labelKeys.hidden(v.hidden), { pronoun: v.pronoun ?? '' })})`;
  if (v.kind === 'phrase') return `${v.words.map(word).join(' ')} (${t(labelKeys.phrase(v.phrase))})`;
  let s = word(v.at);
  if (v.segment) s += ` (${segmentLabel(t, v.segment)})`;
  if (v.reference) s += ` (${v.at.surah}:${v.at.ayah})`;
  return s;
}
