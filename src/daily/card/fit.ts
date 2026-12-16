/**
 * Fitting a card's text (docs/daily-cards-plan.md §4.3, §12.6 step 5): the
 * arithmetic, apart from the measuring, so it can be tested.
 *
 *  1. The type steps down from its starting sizes to the floors (§12.2),
 *     a tenth at a time, every size in proportion.
 *  2. The first step at which everything fits the text room is used: the
 *     column, and at most TEXT_BLOCK_MAX of the card's height.
 *  3. Where nothing fits with the tafsir on, page 1 keeps the Arabic and the
 *     translation, and the tafsir continues on further pages, split ONLY at
 *     sentence ends. At most MAX_PAGES in all; an edition that needs more
 *     for the unit is not offered for it. Religious text is never cut.
 *  4. Where the Arabic and translation do not fit one page even at the
 *     floors, the card says so (`tooLong`); the fit sweep (step 11) finds
 *     every such pick before a reader can.
 */
import { MAX_PAGES, TEXT_BLOCK_MAX, TYPE_FLOOR } from '../constants';
import type { CardType } from './CardView';

/** Starting sizes, px at the export width (§12.2: Arabic ≈ 2 × the translation). */
export const START_TYPE: CardType = { arabic: 72, translation: 36, tafsir: 30, credits: 24 };
const STEP = 0.9;

/** Every size from the start down to the floors, a tenth at a time; the last step is the floors themselves. */
export function typeSteps(start: CardType = START_TYPE): CardType[] {
  const out: CardType[] = [];
  for (let f = 1; ; f *= STEP) {
    const t: CardType = {
      arabic: Math.max(TYPE_FLOOR.arabic, Math.round(start.arabic * f)),
      translation: Math.max(TYPE_FLOOR.translation, Math.round(start.translation * f)),
      tafsir: Math.max(TYPE_FLOOR.tafsir, Math.round(start.tafsir * f)),
      credits: Math.max(TYPE_FLOOR.credits, Math.round(start.credits * f)),
    };
    const prev = out[out.length - 1];
    if (prev && prev.arabic === t.arabic && prev.translation === t.translation && prev.tafsir === t.tafsir && prev.credits === t.credits) break;
    out.push(t);
  }
  return out;
}

/**
 * LARGER TYPE FOR A SHORT TEXT, largest first (Dec 2026). The start sizes
 * are right for an ayah of middling length; a short one — 94:5–6, most of
 * juzʾ ʿAmma — sat small in the middle of an empty card. These are tried
 * before the start sizes and taken only where the text then fills no more
 * than GROW_FILL of its room, so growing never crowds a card. The Arabic
 * grows by the whole factor and the translation by half of it: the ayah
 * is what the card is for. The tafsir and the credits stay as they are.
 */
export const GROW = [1.5, 1.3, 1.15] as const;
export const GROW_FILL = 0.8;
export function growSteps(start: CardType = START_TYPE): CardType[] {
  return GROW.map(f => ({
    arabic: Math.round(start.arabic * f),
    translation: Math.round(start.translation * (1 + (f - 1) / 2)),
    tafsir: start.tafsir,
    credits: start.credits,
  }));
}

/**
 * LINES OF LIKE LENGTH. Words wrap greedily, so a passage can end on one
 * short word under four full lines. Given each word's width and the row's,
 * the narrowest row that still takes no more lines than the full one: the
 * same number of lines, evened out. As a fraction of the row, with a little
 * slack, since the export lays the same text out at another scale. 1 where
 * there is one line or nothing to gain.
 */
export function balancedWidth(words: readonly number[], row: number): number {
  if (!(row > 0) || words.length < 2) return 1;
  const linesAt = (w: number) => {
    let n = 1;
    let at = 0;
    for (const x of words) {
      if (at > 0 && at + x > w) {
        n++;
        at = 0;
      }
      at += x;
    }
    return n;
  };
  const lines = linesAt(row);
  if (lines < 2) return 1;
  let lo = Math.max(...words);
  let hi = row;
  if (linesAt(lo) === lines) hi = lo;
  while (hi - lo > 0.5) {
    const mid = (lo + hi) / 2;
    if (linesAt(mid) === lines) hi = mid;
    else lo = mid;
  }
  return Math.min(1, (hi + row * 0.02) / row);
}

/** How much room the text has, in points: the column, and never more than TEXT_BLOCK_MAX of the card. */
export function textRoom(column: number, cardHeight: number): number {
  return Math.min(column, TEXT_BLOCK_MAX * cardHeight);
}

/**
 * Where sentences end, as character offsets just past the end mark and any
 * closing quote or bracket after it. The marks: . ! ? and the Arabic, Urdu
 * and Chinese ones (؟ ۔ 。 ！ ？). A full stop between digits (1.5) or in an
 * abbreviation followed by a lower-case letter is not an end.
 */
export function sentenceEnds(text: string): number[] {
  const ends: number[] = [];
  const marks = /[.!?؟۔。！？]/;
  for (let i = 0; i < text.length; i++) {
    if (!marks.test(text[i])) continue;
    if (text[i] === '.' && /\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '')) continue;
    let j = i + 1;
    while (j < text.length && /["'”’»)\]）」』]/.test(text[j])) j++;
    // A western mark ends a sentence only before a space or the end, and not before a lower-case letter.
    if (/[.!?]/.test(text[i])) {
      if (j < text.length && !/\s/.test(text[j])) continue;
      const next = text.slice(j).trimStart()[0];
      if (next && /\p{Ll}/u.test(next)) continue;
    }
    ends.push(j);
    i = j - 1;
  }
  if (!ends.length || ends[ends.length - 1] < text.trimEnd().length) ends.push(text.length);
  return ends;
}

/** A laid-out line: its text and its height in points (onTextLayout's `lines`). */
export type Line = { text: string; height: number };

/**
 * The tafsir's pages, as [start, end) character ranges, each ending at a
 * sentence end and each no taller than `room`. Null when a single sentence
 * is taller than a page, or more than `maxPages` are needed: that edition
 * is then not offered for this unit.
 */
export function tafsirPages(text: string, lines: readonly Line[], room: number, maxPages: number): [number, number][] | null {
  // Each line's end offset and the height of the text up to it. A platform
  // that reports lines without some of their whitespace gives a total a
  // little short of the text: the offsets are stretched to the text.
  const lineEnd: number[] = [];
  const lineTop: number[] = [];
  let at = 0;
  let h = 0;
  const total = lines.reduce((n, l) => n + l.text.length, 0) || 1;
  const scale = text.length / total;
  for (const l of lines) {
    lineTop.push(h);
    at += l.text.length;
    h += l.height;
    lineEnd.push(Math.round(at * scale));
  }
  if (lineEnd.length) lineEnd[lineEnd.length - 1] = text.length;
  // Whitespace at a page's edges belongs to neither page: skip it, so a
  // space left at the end of a line does not count that line twice.
  const heightTo = (offset: number) => {
    let o = offset;
    while (o > 0 && /\s/.test(text[o - 1])) o--;
    // The bottom of the line holding the character before `o`.
    const i = lineEnd.findIndex(e => e >= o);
    return i < 0 ? h : lineTop[i] + lines[i].height;
  };
  const topOf = (offset: number) => {
    let o = offset;
    while (o < text.length && /\s/.test(text[o])) o++;
    const i = lineEnd.findIndex(e => e > o);
    return i < 0 ? h : lineTop[i];
  };
  const ends = sentenceEnds(text);
  const pages: [number, number][] = [];
  let start = 0;
  let last = -1;
  for (const e of ends) {
    if (heightTo(e) - topOf(start) <= room) {
      last = e;
      continue;
    }
    if (last <= start) return null; // one sentence taller than a page
    pages.push([start, last]);
    start = last;
    if (heightTo(e) - topOf(start) > room) return null;
    last = e;
  }
  if (last > start) pages.push([start, last]);
  return pages.length <= maxPages ? pages : null;
}

export type FitResult =
  | { kind: 'one'; type: CardType }
  | { kind: 'pages'; type: CardType; tafsir: [number, number][] }
  | { kind: 'tafsirTooLong'; type: CardType }
  | { kind: 'tooLong' };

/**
 * The decision, given what was measured at each step: `whole[i]` the height
 * of everything at step i (or undefined, not measured), `main[i]` the
 * Arabic and translation alone. Picks the first step where the whole card
 * fits; else the first where page 1 fits, and pages the tafsir.
 */
export function decide(opts: {
  steps: readonly CardType[];
  room: number;
  whole: readonly (number | undefined)[];
  main: readonly (number | undefined)[];
  hasTafsir: boolean;
  /** The tafsir paged at a step; null where it cannot be; undefined while not yet measured. */
  paged?: (step: number) => [number, number][] | null | undefined;
  /** How many of the first steps are `growSteps`: taken only for a whole card that fills at most GROW_FILL of the room. */
  grown?: number;
}): FitResult | 'measure-more' {
  const { steps, room, whole, main, hasTafsir } = opts;
  const grown = opts.grown ?? 0;
  for (let i = 0; i < steps.length; i++) {
    if (whole[i] === undefined) return 'measure-more';
    if (whole[i]! <= (i < grown ? room * GROW_FILL : room)) return { kind: 'one', type: steps[i] };
  }
  if (!hasTafsir) return { kind: 'tooLong' };
  for (let i = grown; i < steps.length; i++) {
    if (main[i] === undefined) return 'measure-more';
    if (main[i]! <= room) {
      const pages = opts.paged?.(i);
      if (pages === undefined) return 'measure-more';
      // The tafsir's pages come after page 1, which holds the ayat.
      return pages && pages.length + 1 <= MAX_PAGES
        ? { kind: 'pages', type: steps[i], tafsir: pages }
        : { kind: 'tafsirTooLong', type: steps[i] };
    }
  }
  return { kind: 'tooLong' };
}
