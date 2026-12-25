/**
 * One a day, the same one for everyone, from a list: the cycle.
 *
 * The hadith of the day's and the ayah of the day's (docs/daily-cards-plan.md
 * §1.6). It was written for the hadith and lived in `hadith/daily.ts`, whose
 * header has the whole reasoning; nothing in it was ever about hadith — it
 * takes a list's LENGTH and, optionally, each position's subject AREA.
 *
 * BY THE DATE, IN A SHUFFLED ORDER. The day is the reader's own calendar
 * day, counted from 1 January 2026 (`dayNumber`). The days fall into cycles
 * as long as the list: each cycle shows every entry once, in an order
 * shuffled by the cycle's own number (`cycleOrder`) — another order every
 * cycle, and still the same on every device, before and after a reinstall.
 * Nothing is stored and nothing depends on the time of day.
 *
 * TWO DAYS RUNNING ARE APART. The first day of a cycle is never the last of
 * the one before, nor of its area; inside a cycle, a day whose area is the
 * day before's is swapped with the nearest later day that is not.
 *
 * A list whose length changes changes every day after it. The days as they
 * were on 15 December 2026 are held by `__tests__/dailyCycleUnchanged.test.ts`:
 * a change here that moves them is a change to what everyone sees today.
 */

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

/** Two places of a list, changed about. */
function trade(order: number[], i: number, j: number) {
  const a = order[i], b = order[j];
  if (a === undefined || b === undefined) return;
  order[i] = b;
  order[j] = a;
}

/** Positions 0…length−1 in the cycle's own shuffled order (Fisher–Yates), before any spacing. */
function shuffled(cycle: number, length: number): number[] {
  const rnd = seeded(cycleSeed(cycle));
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    trade(order, i, j);
  }
  return order;
}

// The last order worked out, kept because a screen asks for the same day
// again and again. Held by the AREAS' own array as well as the numbers: the
// hadith's list and the ayah's share this module, and two lists of one
// length would otherwise be handed each other's order.
const memo = { key: '', areas: undefined as readonly string[] | undefined, order: [] as number[] };

/**
 * The order of a cycle: every position of the list once (the header).
 * `areas`, when given, is each position's subject area; without it only
 * the join with the cycle before is kept apart (by the hadith itself).
 */
export function cycleOrder(cycle: number, length: number, areas?: readonly string[]): number[] {
  const key = `${cycle}:${length}`;
  if (memo.key === key && memo.areas === areas) return memo.order;
  const order = shuffled(cycle, length);
  const same = (x: number | undefined, y: number | undefined) => x === y || (!!areas && x !== undefined && y !== undefined && areas[x] === areas[y]);
  const swap = (i: number, j: number) => {
    trade(order, i, j);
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
  memo.areas = areas;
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
  return cycleOrder(cycle, length, areas)[day - cycle * length] ?? -1;
}
