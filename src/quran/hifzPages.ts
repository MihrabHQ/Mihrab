/**
 * The scale Hifz is measured on: the page of the Madinah muṣḥaf.
 *
 * A surah is not a unit of work. Al-Baqarah is forty-eight pages and
 * al-Ikhlāṣ a quarter of one, and a schedule that calls each of them "one
 * portion" asks for a morning on one day and half a minute on the next.
 * The page (the wajh) is what memorisation and revision have always been
 * counted in, so that is the scale here:
 *
 *   - a portion never crosses a page or a surah (`hifzPieces`): marking
 *     al-Baqarah makes one portion a page, each with its own day — except
 *     that a page turn does not leave CRUMBS: the two or three ayahs of a
 *     surah that spill onto the next page (or start at the foot of the one
 *     before) are not a portion anybody recites alone, so a piece under a
 *     third of a page belongs with its neighbour in the same surah
 *     (`CELL_STARTS`). A portion is a third of a page to about a page and
 *     a third; a whole surah shorter than that stays whole;
 *   - a portion WEIGHS the share of a page it covers (`hifzPagesOf`), and
 *     a day's revision is so many pages, not so many portions — so several
 *     short surahs fill a day the way one page of a long surah does.
 *
 * The Ḥafṣ Madinah pagination, whatever muṣḥaf is on screen: the portions
 * are kept as absolute ayah indices and synced between devices, and a
 * scale that moved with the reader's riwayah would cut the same range
 * differently on two phones.
 */
import { ayahCount, ayahIndexOf, TOTAL_AYAHS } from './ayahIndex';

const data = require('./data/pages.json') as {
  pages: Array<{ page: number; start: { surah: number; ayah: number } }>;
};

/** The absolute index of each page's first ayah, by page order. */
const PAGE_STARTS: number[] = data.pages
  .map(p => ayahIndexOf(p.start.surah, p.start.ayah))
  .sort((a, b) => a - b);

/** Position in PAGE_STARTS of the page holding `index` (0-based). */
function pageSlot(index: number): number {
  let lo = 0;
  let hi = PAGE_STARTS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((PAGE_STARTS[mid] ?? Infinity) <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function pageBounds(slot: number): { first: number; last: number } {
  const first = PAGE_STARTS[slot] ?? 1;
  const last = (PAGE_STARTS[slot + 1] ?? TOTAL_AYAHS + 1) - 1;
  return { first, last };
}

/** Under this share of a page, a surah's piece of a page joins its neighbour. */
const CRUMB = 1 / 3;

function rawPages(start: number, end: number): number {
  let pages = 0;
  for (let slot = pageSlot(start); slot < PAGE_STARTS.length; slot++) {
    const { first, last } = pageBounds(slot);
    if (first > end) break;
    const lo = Math.max(start, first);
    const hi = Math.min(end, last);
    if (hi >= lo) pages += (hi - lo + 1) / (last - first + 1);
  }
  return pages;
}

/**
 * THE GRID: where a portion may begin, for the whole muṣḥaf — every surah
 * cut at its page turns, crumbs joined to the larger neighbour in the same
 * surah (the earlier one when they are equal). Fixed, and the same on
 * every device: it depends on nothing the reader has done.
 */
const CELL_STARTS: number[] = (() => {
  const starts: number[] = [];
  for (let surah = 1; surah <= 114; surah++) {
    const surahEnd = ayahIndexOf(surah, ayahCount(surah));
    const cells: Array<{ start: number; end: number; w: number }> = [];
    for (let at = ayahIndexOf(surah, 1); at <= surahEnd; ) {
      const end = Math.min(surahEnd, pageBounds(pageSlot(at)).last);
      cells.push({ start: at, end, w: rawPages(at, end) });
      at = end + 1;
    }
    for (;;) {
      if (cells.length <= 1) break;
      const k = cells.findIndex(c => c.w < CRUMB - 1e-9);
      if (k < 0) break;
      const prev = cells[k - 1];
      const next = cells[k + 1];
      const into = prev && (!next || prev.w >= next.w) ? k - 1 : k + 1;
      const a = Math.min(k, into);
      const one = cells[a], two = cells[a + 1];
      if (!one || !two) break;
      cells.splice(a, 2, { start: one.start, end: two.end, w: one.w + two.w });
    }
    for (const c of cells) starts.push(c.start);
  }
  return starts;
})();

/** Position in CELL_STARTS of the cell holding `index`. */
export function hifzCellOf(index: number): number {
  let lo = 0;
  let hi = CELL_STARTS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((CELL_STARTS[mid] ?? Infinity) <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** The last index of the cell holding `index`. */
function cellEnd(index: number): number {
  const slot = hifzCellOf(index);
  return (CELL_STARTS[slot + 1] ?? TOTAL_AYAHS + 1) - 1;
}

/** Whether two indices belong to one portion's worth: one cell of the grid. */
export function sameHifzCell(a: number, b: number): boolean {
  return hifzCellOf(a) === hifzCellOf(b);
}

/** `start`–`end` cut along the grid: the portions it is kept as. */
export function hifzPieces(start: number, end: number): Array<{ start: number; end: number }> {
  const out: Array<{ start: number; end: number }> = [];
  let at = start;
  while (at <= end) {
    const stop = Math.min(end, cellEnd(at));
    out.push({ start: at, end: stop });
    at = stop + 1;
  }
  return out;
}

/** How many pages `start`–`end` covers, counting a part of a page by its share of the page's ayahs. */
export function hifzPagesOf(start: number, end: number): number {
  return rawPages(start, end);
}
