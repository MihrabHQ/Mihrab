/**
 * The root page's arithmetic (docs/quran-word-study-plan.md §5.5), apart
 * from the screen so it is tested without one: which root a search names,
 * the root's forms, its places grouped by surah, and the stretch of an
 * āyah shown around one of its words.
 */
import { normalizeArabic } from '../search';
import type { RootEntry, RootsIndex } from './indexBuild';

/** Three or four Arabic letters, after folding and with spaces gone. */
const ROOT_QUERY = /^[ء-ي]{3,4}$/;

let folded: { index: RootsIndex; keys: Map<string, string> } | null = null;

/** The index's keys by their folded spelling; two that fold together keep the one with more places. */
function foldedKeys(index: RootsIndex): Map<string, string> {
  if (folded?.index === index) return folded.keys;
  const keys = new Map<string, string>();
  for (const key of Object.keys(index)) {
    const f = normalizeArabic(key);
    const held = keys.get(f);
    if (held === undefined || (index[key]?.n ?? 0) > (index[held]?.n ?? 0)) keys.set(f, key);
  }
  folded = { index, keys };
  return keys;
}

/**
 * The root a search query names, as the index spells it, or null: three
 * or four Arabic letters (spaces allowed, so "ر ح م" finds رحم), compared
 * with أ إ آ ٱ as ا and the marks dropped on both sides. Latin finds nothing.
 */
export function rootForQuery(query: string, index: RootsIndex): string | null {
  const q = normalizeArabic(query).replace(/\s+/g, '');
  if (!ROOT_QUERY.test(q)) return null;
  return foldedKeys(index).get(q) ?? null;
}

export type RootForm = {
  /** Index into the entry's `lemmas`. */
  index: number;
  lemma: string;
  n: number;
};

/** The root's forms, most places first; a place with no lemma is in none of them. */
export function rootForms(entry: RootEntry): RootForm[] {
  const counts = new Map<number, number>();
  for (const [, , , lemma] of entry.at) if (lemma >= 0) counts.set(lemma, (counts.get(lemma) ?? 0) + 1);
  return [...counts]
    .map(([index, n]) => ({ index, lemma: entry.lemmas[index] ?? '', n }))
    .filter(f => f.lemma !== '')
    .sort((a, b) => b.n - a.n || a.index - b.index);
}

export type RootPlace = { surah: number; ayah: number; position: number; lemma: number };
export type RootSection = { surah: number; data: RootPlace[] };

/** The places, in muṣḥaf order, a section per surah; only `lemma`'s when one is given. */
export function rootSections(entry: RootEntry, lemma?: number | null): RootSection[] {
  const out: RootSection[] = [];
  for (const [surah, ayah, position, l] of entry.at) {
    if (lemma != null && l !== lemma) continue;
    const last = out[out.length - 1];
    const place = { surah, ayah, position, lemma: l };
    if (last && last.surah === surah) last.data.push(place);
    else out.push({ surah, data: [place] });
  }
  return out;
}

export type Excerpt = {
  /** The words before the marked one, with "…" first when some are left out. */
  before: string;
  word: string;
  after: string;
};

/**
 * The marked word with up to `span` words either side — the word always in
 * view, however long the āyah (2:282 is 128 words). Null when `index` is
 * not one of `words`.
 */
export function excerptAround(words: readonly string[], index: number, span = 6): Excerpt | null {
  if (index < 0 || index >= words.length) return null;
  const from = Math.max(0, index - span);
  const to = Math.min(words.length, index + span + 1);
  const before = words.slice(from, index).join(' ');
  const after = words.slice(index + 1, to).join(' ');
  return {
    before: `${from > 0 ? '… ' : ''}${before}${before ? ' ' : ''}`,
    word: words[index] ?? '',
    after: `${after ? ' ' : ''}${after}${to < words.length ? ' …' : ''}`,
  };
}

/** A pause mark standing after a word, as `textWords` keeps it (ۖ ۚ ۗ …). */
const TRAILING_PAUSE = /\s+[\u0610-\u061A\u06D6-\u06ED]+$/;

/** The word alone, without the pause mark the text sets after it. */
export function bareWord(word: string): string {
  return word.replace(TRAILING_PAUSE, '');
}
