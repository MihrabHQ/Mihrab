/**
 * How wide each column of the month is, and whether the table scrolls.
 *
 * Every column asks for the room its own words and figures need, in the
 * reader's language, clock and text size, and never gets less. Ten columns
 * sharing whatever width there was is what made the table unreadable: names
 * cut to three letters, times run into each other. So:
 *
 *   - all of it fits: the rest of the width is shared out;
 *   - it does not: the table scrolls sideways beside the day, which stays. It
 *     opens on Fajr, and where the prayers and sunrise fit the pane they fill
 *     it, so the day's own times need no scrolling. The night's marks stay in
 *     the order the day runs, Midnight and the Last Third before Fajr (they are
 *     that morning's) and the First Third after Isha;
 *   - the prayers do not fit either (a small phone, a long language, a
 *     twelve-hour clock): first the shorter word for sunrise, then the Hijri day
 *     without its month (the months stand over the table), then the times
 *     without their am or pm;
 *   - and still not (large text): no table. Each day is a block of its own with
 *     its times under it (MonthDays.tsx). Isha was cut at the edge before that,
 *     with nothing to say there was more.
 *
 * Plain sums, no React: `__tests__/monthLayout.test.ts`.
 */
import type { DisplayPrayerKey } from '../../types/prayer';

export type MonthSizes = { time: number; label: number; hijri: number };
export type MonthLayout = {
  day: number;
  columns: number[];
  /** All the columns together, and the width they are seen through. */
  body: number;
  pane: number;
  scrolls: boolean;
  /** Where it opens, from the first column: Fajr. */
  rest: number;
  sizes: MonthSizes;
  /** "Saturday" rather than "Sat". */
  longDays: boolean;
  /** What was given up for the prayers to fit, in this order. */
  shortNames: boolean;
  bareHijri: boolean;
  bareTimes: boolean;
  /** Not even so: a day to a block instead of a row. */
  blocks: boolean;
};

const SIZES: readonly MonthSizes[] = [
  { time: 16, label: 14, hijri: 13 },
  { time: 15, label: 13, hijri: 12 },
  { time: 14, label: 12, hijri: 12 },
];
/** The largest is for a table with room to spare, not one that just holds it. */
const LARGEST_FROM = 860;
/** Between a word and the next column's. */
const GAP = 7;
/** What a column gives of it where that is all the prayers lack to fit side by side. */
const GIVES = 3.5;
/** Before the day, the today bar beside it; and after. */
export const DAY_START = 12;
const DAY_END = 6;
/** After the columns that end the view, Isha's and the last: their figures kept off its edge. */
export const EDGE = 5;
export const endsView = (key: DisplayPrayerKey) => key === 'Isha' || key === 'Firstthird';

function charWidth(c: string): number {
  const code = c.codePointAt(0) ?? 0;
  if (code >= 0x2e80) return 1; // CJK
  // Written over, under or against the letter before: Bengali and Hindi vowels, Arabic vowel signs.
  if (/\p{Mn}/u.test(c)) return 0;
  if (/\p{Mc}/u.test(c)) return 0.34;
  if (code >= 0x0900 && code <= 0x0dff) return 0.66; // Devanagari, Bengali
  if (code >= 0x0600 && code <= 0x06ff) return 0.52; // Arabic, Urdu
  if (/[0-9]/.test(c)) return 0.6;
  if (/[ .,:'’ilIjtfr|]/.test(c)) return 0.34;
  if (/[mwMWЖШЩЮжшщюм]/.test(c)) return 0.88;
  if (c !== c.toLowerCase()) return 0.66;
  return 0.53;
}

/** A line of text's width, near enough and never under: letters are not measured before they are drawn. */
export function textWidth(text: string, size: number): number {
  let w = 0;
  for (const c of text) w += charWidth(c);
  return w * size * 1.04;
}

/** A heading over its column, on two lines where it has two words. */
function headingWidth(label: string, size: number): number {
  const words = label.split(' ').map(w => textWidth(w, size));
  const longest = Math.max(...words);
  return Math.max(longest, words.length > 2 ? (textWidth(label, size) / 2) * 1.15 : 0);
}

/** "10:58 PM" as "10:58", "下午10:58" too: under Maghrib nobody takes it for the morning. */
export const bareTime = (time: string): string => time.replace(/^[^\p{Nd}]+|[^\p{Nd}]+$/gu, '') || time;

export const isMark = (key: DisplayPrayerKey) => key === 'Midnight' || key === 'Lastthird' || key === 'Firstthird';
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

export function monthLayout({
  width,
  keys,
  labels,
  shortLabels = labels,
  times,
  days,
  longDays,
  hijri,
  fontScale,
}: {
  width: number;
  keys: readonly DisplayPrayerKey[];
  labels: readonly string[];
  /** The same, with the shorter word where a language has one. */
  shortLabels?: readonly string[];
  /** Times as this reader's clock writes them, the longest among them. */
  times: readonly string[];
  /** "Wed 26": the days' names with a number. */
  days: readonly string[];
  longDays: readonly string[];
  /** The Hijri dates of the month. */
  hijri: readonly string[];
  fontScale: number;
}): MonthLayout {
  const widest = (xs: readonly string[], size: number) => Math.max(0, ...xs.map(x => textWidth(x, size)));
  const ask = (s: MonthSizes, given: { shortNames?: boolean; bareHijri?: boolean; bareTimes?: boolean } = {}) => {
    const names = given.shortNames ? shortLabels : labels;
    const time = widest(given.bareTimes ? times.map(bareTime) : times, s.time * fontScale);
    return {
      sizes: s,
      names,
      time,
      shortNames: given.shortNames === true,
      bareHijri: given.bareHijri === true,
      bareTimes: given.bareTimes === true,
      day: Math.ceil(DAY_START + DAY_END + Math.max(widest(days, s.time * fontScale), given.bareHijri ? 0 : widest(hijri, s.hijri * fontScale))),
      dayLong: Math.ceil(DAY_START + DAY_END + Math.max(widest(longDays, s.time * fontScale), widest(hijri, s.hijri * fontScale))),
      columns: names.map(l => Math.ceil(GAP + Math.max(time, headingWidth(l, s.label * fontScale)))),
    };
  };
  const asks = SIZES.filter((_, i) => i > 0 || width >= LARGEST_FROM).map(s => ask(s));
  const all = asks.find(a => a.day + sum(a.columns) <= width);
  if (all) {
    const long = all.dayLong + sum(all.columns) <= width;
    const day = long ? all.dayLong : all.day;
    const share = (width - day - sum(all.columns)) / (all.columns.length + 1);
    const columns = all.columns.map(c => c + share);
    const pane = sum(columns);
    return { day: width - pane, columns, body: pane, pane, scrolls: false, rest: 0, sizes: all.sizes, longDays: long, shortNames: false, bareHijri: false, bareTimes: false, blocks: false };
  }
  const prayers = (a: (typeof asks)[number]) => EDGE + sum(a.columns.filter((_, i) => !isMark(keys[i] ?? 'Fajr')));
  /** What each prayer's column gets of the room left, or gives of what is short; null when they have not got it. */
  const spareOf = (a: (typeof asks)[number]) => {
    const left = width - a.day - prayers(a);
    // Short of it, only the columns as wide as their times give: a name has no room to lose.
    const named = a.names.map(l => headingWidth(l, a.sizes.label * fontScale) > a.time);
    const shares = keys.map((k, i) => !isMark(k) && (left >= 0 || !named[i]));
    const each = left / Math.max(1, shares.filter(Boolean).length);
    return each >= -GIVES ? { shares, spare: each } : null;
  };
  const small = SIZES[SIZES.length - 1]!;
  const tries = [
    ...asks,
    ask(small, { shortNames: true }),
    ask(small, { shortNames: true, bareHijri: true }),
    ask(small, { shortNames: true, bareHijri: true, bareTimes: true }),
  ];
  // The first that simply fits before one that has to be pressed together.
  const a = asks.find(x => x.day + prayers(x) <= width) ?? tries.find(x => spareOf(x) !== null) ?? tries[tries.length - 1]!;
  const pane = Math.max(1, width - a.day);
  const room = spareOf(a);
  const { shares, spare } = room ?? { shares: keys.map(() => false), spare: 0 };
  const columns = a.columns.map((c, i) => {
    const key = keys[i] ?? 'Fajr';
    return c + (shares[i] ? spare : 0) + (endsView(key) ? EDGE : 0);
  });
  return {
    day: a.day,
    columns,
    body: sum(columns),
    pane,
    scrolls: true,
    rest: sum(columns.slice(0, Math.max(0, keys.indexOf('Fajr')))),
    sizes: a.sizes,
    longDays: false,
    shortNames: a.shortNames,
    bareHijri: a.bareHijri,
    bareTimes: a.bareTimes,
    blocks: room === null,
  };
}

/**
 * `at` is how far the columns have gone from the first one; `x` is what a
 * scroll view calls it. Laid out right to left the two run opposite ways: iOS
 * and Android count from the left edge whatever the direction
 * (practice/heatmapScroll.ts), and a browser counts down from nought.
 */
export function scrollX(at: number, max: number, rtl: boolean, web: boolean): number {
  if (!rtl) return at;
  return web ? -at : max - at;
}
export function scrolledTo(x: number, max: number, rtl: boolean, web: boolean): number {
  if (!rtl) return x;
  return web ? -x : max - x;
}
