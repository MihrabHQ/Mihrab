/**
 * The hadith of the day: one a day, the same one for everyone on that
 * day, from the hadith al-Bukhārī and Muslim both report.
 *
 * FROM A PICKED LIST INSIDE "AGREED UPON" (`DAILY_IDS`, daily-list.json). A
 * hadith put in front of a reader who did not go looking for it — on
 * Today, in a notification — is the app choosing for them. Two things
 * are asked of it. That it is sound beyond question: every one is an
 * entry HadeethEnc attributes to both Ṣaḥīḥs and grades ṣaḥīḥ. And that
 * it stands alone: it was the whole of "Agreed upon", and a card that
 * opened the day on the cutting of a thief's hand was a ruling out of
 * the context it is taught in. So a rule draws candidates by HadeethEnc's
 * own topics (virtues, character, remembrance, the heart, the Prophet ﷺ,
 * the hereafter — never punishments, family law, battles or the grave),
 * and a reader picks from those the ones complete on their own
 * (`scripts/hadith/daily-list.js`; the list for review is
 * docs/hadith/daily-review.md).
 *
 * BY THE DATE, IN A SHUFFLED ORDER. The day is the reader's own calendar
 * day (year, month, day — no clock, no zone arithmetic: `zoneClock.ts` has
 * why offsets are not parsed here), counted from a fixed day. The days fall
 * into cycles as long as the list: each cycle shows every hadith once, in
 * an order shuffled by the cycle's own number (`cycleOrder`) — so it is
 * another order every cycle, and still the same on every device, before
 * and after a reinstall, which is what lets two people talk about
 * "today's". Nothing is stored and nothing depends on the time of day.
 *
 * It was a fixed step through the list (613 places, which came to 11 back
 * each day), the same order every cycle, and it kept landing in one topic:
 * the list is in HadeethEnc's order, which runs by topic.
 *
 * TWO DAYS RUNNING ARE APART. The first day of a cycle is never the last
 * day of the one before, nor of its subject area; inside a cycle, a day
 * whose area is the day before's is swapped with the nearest later day
 * that is not (the areas come with the list, `daily-list.json`). The last day
 * of a cycle stays where the shuffle put it, so the next cycle can know it
 * without working out the one before that.
 *
 * When the list is rebuilt (`scripts/hadith/daily-list.js`) its length
 * changes and so do the cycles: tomorrow's hadith is another than it
 * would have been. Nothing depends on yesterday's.
 */
import DAILY from './daily-list.json';

/** The hadith of the day's list (HadeethEnc ids), in "Agreed upon"'s order. */
export const DAILY_IDS: readonly string[] = DAILY.ids;
/** Each one's subject area (`scripts/hadith/daily-list.js`): two days running are kept apart by it. */
export const DAILY_AREAS: readonly string[] = DAILY.areas;

/** A small fixed pseudo-random sequence (mulberry32): the same numbers for the same seed, on every device. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A cycle's seed: its number, mixed, so neighbouring cycles start far apart (negative cycles too). */
const cycleSeed = (cycle: number) => Math.imul(cycle ^ 0x5bd1e995, 0x9e3779b1) ^ 0x2c1b3c6d;

/** Positions 0…length−1 in the cycle's own shuffled order (Fisher–Yates), before any spacing. */
function shuffled(cycle: number, length: number): number[] {
  const rnd = seeded(cycleSeed(cycle));
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const memo = { key: '', order: [] as number[] };

/**
 * The order of a cycle: every position of the list once (the header).
 * `areas`, when given, is each position's subject area; without it only
 * the join with the cycle before is kept apart (by the hadith itself).
 */
export function cycleOrder(cycle: number, length: number, areas?: readonly string[]): number[] {
  const key = `${cycle}:${length}:${areas ? areas.length : 0}`;
  if (memo.key === key) return memo.order;
  const order = shuffled(cycle, length);
  const same = (x: number, y: number) => x === y || (!!areas && areas[x] === areas[y]);
  const swap = (i: number, j: number) => {
    [order[i], order[j]] = [order[j], order[i]];
  };
  if (length > 2) {
    // The join: the day before this cycle's first is the last of the previous shuffle, which nothing moves.
    const before = shuffled(cycle - 1, length)[length - 1];
    if (same(order[0], before)) {
      const j = order.findIndex((x, i) => i > 0 && i < length - 1 && !same(x, before));
      if (j > 0) swap(0, j);
    }
    // Inside: a day that matches the day before takes the nearest later day that does not. The last stays.
    for (let k = 1; k < length - 1; k++) {
      if (!same(order[k], order[k - 1])) continue;
      for (let j = k + 1; j < length - 1; j++) {
        if (!same(order[j], order[k - 1])) {
          swap(k, j);
          break;
        }
      }
    }
    // What the forward pass could not place (it pushes the leftovers to the end): each day still matching
    // the day before is traded with any day, earlier or later, where the trade leaves fewer matches
    // around both. The first day (the join) and the last (the next cycle's join) stay where they are.
    const clash = (b: number) => b > 0 && b < length && same(order[b], order[b - 1]);
    const around = (i: number, j: number) =>
      [...new Set([i, i + 1, j, j + 1])].filter(b => clash(b)).length;
    for (let pass = 0; pass < 4; pass++) {
      let changed = false;
      for (let k = 1; k < length; k++) {
        if (!clash(k)) continue;
        for (const i of [k, k - 1]) {
          if (i < 1 || i > length - 2 || !clash(k)) continue;
          for (let j = 1; j < length - 1; j++) {
            if (j === i) continue;
            const was = around(i, j);
            swap(i, j);
            if (around(i, j) < was) {
              changed = true;
              break;
            }
            swap(i, j);
          }
        }
      }
      if (!changed) break;
    }
  }
  memo.key = key;
  memo.order = order;
  return order;
}

/** Days from 1 January 2026 to this calendar day, by the calendar alone. */
export function dayNumber(year: number, month: number, day: number): number {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(2026, 0, 1)) / 86_400_000);
}

/** Where in a list of `length` the day stands: its place in its cycle's order. */
export function dailyIndex(day: number, length: number, areas?: readonly string[]): number {
  if (length <= 0) return -1;
  const cycle = Math.floor(day / length);
  return cycleOrder(cycle, length, areas)[day - cycle * length];
}

/** The entry id (`h:<HadeethEnc id>`) of the hadith of this calendar day, or null where the list is empty. */
export function dailyHadithId(date: Date, ids: readonly string[] = DAILY_IDS): string | null {
  const areas = ids === DAILY_IDS && DAILY_AREAS.length === ids.length ? DAILY_AREAS : undefined;
  const at = dailyIndex(dayNumber(date.getFullYear(), date.getMonth() + 1, date.getDate()), ids.length, areas);
  return at < 0 ? null : `h:${ids[at]}`;
}
