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
 *     al-Baqarah makes one portion a page, each with its own day;
 *   - a portion WEIGHS the share of a page it covers (`hifzPagesOf`), and
 *     a day's revision is so many pages, not so many portions — so several
 *     short surahs fill a day the way one page of a long surah does.
 *
 * The Ḥafṣ Madinah pagination, whatever muṣḥaf is on screen: the portions
 * are kept as absolute ayah indices and synced between devices, and a
 * scale that moved with the reader's riwayah would cut the same range
 * differently on two phones.
 */
import { ayahAtIndex, ayahCount, ayahIndexOf, TOTAL_AYAHS } from './ayahIndex';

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
    if (PAGE_STARTS[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function pageBounds(slot: number): { first: number; last: number } {
  const first = PAGE_STARTS[slot];
  const last = slot + 1 < PAGE_STARTS.length ? PAGE_STARTS[slot + 1] - 1 : TOTAL_AYAHS;
  return { first, last };
}

/** The last index that is on the same page and in the same surah as `index`. */
function cellEnd(index: number): number {
  const { surah } = ayahAtIndex(index);
  const surahEnd = ayahIndexOf(surah, ayahCount(surah));
  return Math.min(surahEnd, pageBounds(pageSlot(index)).last);
}

/** Whether two indices are on one page and in one surah. */
export function sameHifzCell(a: number, b: number): boolean {
  return pageSlot(a) === pageSlot(b) && ayahAtIndex(a).surah === ayahAtIndex(b).surah;
}

/** `start`–`end` cut wherever a page or a surah ends: the portions it is kept as. */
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
  let pages = 0;
  let slot = pageSlot(start);
  for (; slot < PAGE_STARTS.length; slot++) {
    const { first, last } = pageBounds(slot);
    if (first > end) break;
    const lo = Math.max(start, first);
    const hi = Math.min(end, last);
    if (hi >= lo) pages += (hi - lo + 1) / (last - first + 1);
  }
  return pages;
}
