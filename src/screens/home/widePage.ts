/**
 * Today on a page with room beside the day: a desktop window (the Mac,
 * Windows, Linux, the browser) at every size, and a tablet on its side.
 *
 * ONE PAGE THAT REFLOWS. The sky runs the width of the page; the day's
 * times are under it, with the cards beside them or below, as the window
 * allows. It was two pages: from 1180 points a wide one, whose second
 * column stood empty for most readers, and under that the phone's column
 * at 720 with bare sides, where the hadith, the log and the graph were not
 * shown at all.
 *
 *   under 720     one column; the cards follow, two abreast from 560
 *   from 720      the times, and one column of cards beside them
 *   from 1120     the times, and two columns of cards
 *   low windows   the sky stands beside the times instead of over them, so
 *                 the times are never pushed under the window's foot
 *
 * Plain arithmetic on the window, so every size is tested without one.
 */

/** The page stops growing here; a larger window is filled by zooming it (`scale`). */
export const WIDE_MAX_WIDTH = 1440;
const ONE_SIDE_FROM = 720;
const TWO_SIDES_FROM = 1120;
const PAIRED_FROM = 560;
/** From this width the sky and the times fit beside each other. */
const BESIDE_FROM = 600;
/** Shorter than this the sky goes beside the times. */
const LOW_UNDER = 560;
/** The page's own height at its full width, for the zoom. */
const FULL_HEIGHT = 860;
const MAX_SCALE = 1.75;

export const WIDE_HERO_MIN = 200;
export const WIDE_HERO_MAX = 420;
/** The table's height before it has been measured. */
export const WIDE_TABLE_GUESS = 320;

export type WidePage = {
  /** The page's width, before the zoom. */
  width: number;
  /** Space at the window's sides, and between the cards. */
  gutter: number;
  gap: number;
  scale: number;
  /** The sky beside the times, not over them. */
  beside: boolean;
  /** Columns of cards beside the times (0: they follow below). */
  sides: 0 | 1 | 2;
  /** Columns of cards below the times, where none stand beside them. */
  below: 1 | 2 | 3;
  /** Room for the sky and the times together, in the page's own points. */
  room: number;
};

export function widePage(windowWidth: number, pageHeight: number): WidePage {
  const gutter = windowWidth < 420 ? 12 : windowWidth < ONE_SIDE_FROM ? 16 : 24;
  const gap = windowWidth < ONE_SIDE_FROM ? 12 : 16;
  const inner = Math.max(0, windowWidth - gutter * 2);
  const width = Math.min(WIDE_MAX_WIDTH, inner);
  const scale =
    inner > WIDE_MAX_WIDTH
      ? Math.max(1, Math.min(MAX_SCALE, inner / WIDE_MAX_WIDTH, pageHeight / FULL_HEIGHT))
      : 1;
  const beside = width >= BESIDE_FROM && pageHeight < LOW_UNDER;
  const sides = beside || width < ONE_SIDE_FROM ? 0 : width < TWO_SIDES_FROM ? 1 : 2;
  const below = width >= TWO_SIDES_FROM ? 3 : width >= PAIRED_FROM ? 2 : 1;
  return { width, gutter, gap, scale, beside, sides, below, room: pageHeight / scale - gap * 2 };
}

/** Down to this the sky gives its height up for the cards beside the times; past it, only for the times. */
const HERO_FOR_CARDS = 250;

/**
 * The sky's height over the times. It takes what the times leave of the
 * window, and gives some of that back while the cards beside them
 * (`rowHeight`: the times and the cards, the taller) are longer than they
 * are — so the page fits the window whole where it can.
 */
export function wideHeroHeight(page: Pick<WidePage, 'room' | 'gap'>, tableHeight: number, rowHeight = tableHeight): number {
  const overTimes = page.room - tableHeight - page.gap;
  const overAll = page.room - Math.max(tableHeight, rowHeight) - page.gap;
  const wanted = Math.min(overTimes, Math.max(overAll, HERO_FOR_CARDS));
  return Math.round(Math.max(WIDE_HERO_MIN, Math.min(WIDE_HERO_MAX, wanted)));
}

/** A card, and roughly how tall it is: enough to deal them evenly. */
export type WideCard<T> = { card: T; weight: number };

/**
 * The cards dealt into columns: each, in reading order, goes to the column
 * that is shortest so far, so none ends long before the others. `day`: the
 * first column has the day's times on top, this tall.
 */
export function dealCards<T>(cards: readonly (WideCard<T> | null)[], columns: number, day = 0): T[][] {
  const here = cards.filter((c): c is WideCard<T> => c != null);
  const n = Math.max(1, Math.min(columns, here.length + (day > 0 ? 1 : 0)));
  const out: T[][] = Array.from({ length: n }, () => []);
  const tall = out.map((_, i) => (i === 0 ? day : 0));
  for (const { card, weight } of here) {
    const to = tall.indexOf(Math.min(...tall));
    out[to]?.push(card);
    tall[to] = (tall[to] ?? 0) + weight;
  }
  return out;
}
