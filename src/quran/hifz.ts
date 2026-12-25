/**
 * Hifz — what the reader knows by heart, and when to recite it again (#121).
 *
 * A PORTION is a run of ayahs the reader has memorised: a whole surah, or
 * a stretch of one ("an-Naba 1–20"), kept as absolute ayah indices
 * (`ayahIndexOf`, 1 to 6236) so it holds across every reading and reader. Each portion carries its own
 * revision schedule: the day it is next due and the interval that got it
 * there. Reciting it from memory and saying how it went moves it on.
 *
 * THE SCHEDULE IS THE QURAN'S, NOT A FLASHCARD'S. A card in a spaced-
 * repetition app can earn an interval of years; no hafiz leaves a surah a
 * year. The traditional structure is new, recent and old: what was just
 * memorised is recited daily, what was memorised lately often, and the
 * whole stock cycled through within a fixed span. So the intervals are
 * 1 → 3 → 7 → 14 → 30 days and stop at a CAP the reader chooses (7, 14 or
 * 30), "needed help" sends a portion back to daily, and "fluent" skips a
 * step. The arithmetic is in `scheduleAfter`.
 *
 * It lives inside the Qur'an blob (`QuranState.hifz`, additive), so it
 * travels with every backup and sync round the khatmah does, merged the
 * same way (`mergeHifz`): newest copy of a portion wins by id, a removal
 * is a fact with a date on it (`removed`), and a merge of a state with
 * itself is that state. Nothing here reads the clock: every function takes
 * the day, so the tests can hold any date.
 */
import { ayahAtIndex, ayahCount, ayahIndexOf, TOTAL_AYAHS } from './ayahIndex';
import { hifzPagesOf, hifzPieces, sameHifzCell } from './hifzPages';
import { mergeRemovals, removedAfter } from './quranState';
import type { Removal } from './quranTypes';
import { sure } from '../utils/sure';

/** How a recitation from memory went. */
export type HifzGrade = 'again' | 'fine' | 'fluent';

export type HifzReview = { at: number; grade: HifzGrade };

export type HifzPortion = {
  id: string;
  /** Absolute ayah indices (`ayahIndexOf`, 1-based), both inclusive. */
  start: number;
  end: number;
  /** Epoch ms it was marked memorised. */
  memorisedAt: number;
  /** Epoch ms of the last change, for the merge. */
  updatedAt: number;
  /**
   * Epoch ms the SCHEDULE alone was last moved by the app rather than by
   * the reader: the rota laid again, the cycle changed, a pause ended.
   *
   * Those used to restamp `updatedAt`, and a portion stamped after its
   * removal outranks the removal (`removedAfter`) — the rule that lets a
   * recitation survive a removal made on another device. So a range taken
   * out on one device came back when another device, before the two
   * synced, merely added stock and laid the rota again (#157). A day that
   * the app moved is not the reader saying the portion is held: it gets
   * this stamp, `updatedAt` is left alone, and between two copies of one
   * `updatedAt` the later-laid one is the schedule (`mergeHifz`).
   */
  laidAt?: number;
  /** Days between the last recitation and the next; the schedule's step. */
  interval: number;
  /** The day it is next due, local `YYYY-MM-DD`. */
  due: string;
  /** The last recitations, newest last; kept to `REVIEWS_KEPT`. */
  reviews: HifzReview[];
  /**
   * The ayahs (absolute indices) marked "missed" in the last sitting, if
   * any: the next read-over shows them, and the portion counts as weak
   * until a sitting without one.
   */
  missed?: number[];
};

/** The cycle, in days: the longest any portion waits. 3 to 60; the page offers `HIFZ_CAPS`. */
export type HifzCap = number;

export type HifzState = {
  portions: HifzPortion[];
  /** Portions the reader took away, with the time — a tombstone, as for bookmarks. */
  removed?: Removal[];
  /** No portion waits longer than this many days between recitations. */
  cap?: HifzCap;
  /**
   * How many PAGES a day's revision asks for before the rest wait for
   * tomorrow (`hifzPages.ts`). It was a count of portions while a portion
   * could be a whole surah; the stored number is read as pages now.
   */
  budget?: number;
  /**
   * The weekdays the reader recites on (0 Sunday … 6 Saturday), when not
   * every day. The rota's shares fall on these days only, and the amount
   * that follows the stock is sized for them; a day off is never "missed".
   */
  days?: number[];
  /**
   * Which lay-out of the old stock this state has had (`ensureLaid`): 1
   * once stock laid out the old way has been put in the order of the
   * muṣḥaf — and the reader has yet to be told; 2 when there is nothing
   * to tell (they were told, or it was in order from the start).
   */
  laid?: number;
  /**
   * Revision paused since this day: nothing is asked for, nothing falls
   * behind, and on resuming every date moves on by the days away.
   */
  pausedAt?: string;
  /** When cap or budget last changed, for the merge. */
  prefsUpdatedAt?: number;
  /**
   * Written by a build that knows `days` and `pausedAt` (2). A copy
   * without it came through a build that does not: that build drops the
   * two fields from whatever it writes, so their absence there says
   * nothing — see `mergeHifz`.
   */
  rev?: number;
};

/** The revision this build writes (`HifzState.rev`). */
export const HIFZ_REV = 2;

export const HIFZ_INTERVALS = [1, 3, 7, 14, 30] as const;
export const HIFZ_DEFAULT_CAP: HifzCap = 30;
export const HIFZ_CAPS: readonly HifzCap[] = [7, 10, 14, 20, 30];
export const HIFZ_MIN_CAP = 3;
export const HIFZ_MAX_CAP = 60;
/** Pages a day, at most: a seven-day cycle of the whole Qur'an is 87. */
export const HIFZ_MAX_BUDGET = 100;
/**
 * Nothing reads further back than the last recitation and today's. Thirty
 * of them on each of 700 portions was 400 KB in a blob that is synced
 * whole.
 */
const REVIEWS_KEPT = 3;
const MISSED_KEPT = 60;
/** The colour the reader draws Hifz in — a green apart from the khatmah's teal and the marker's rust. */
export const HIFZ_COLOR = '#2e7d4f';
/**
 * The green as text or an outline. On a dark page the fill green is under
 * 3:1 against the card; this one is over 7:1 there and stays HIFZ_COLOR on
 * a light page. Fills carrying white keep HIFZ_COLOR (5:1 with white).
 */
export function hifzInk(isDark: boolean): string {
  return isDark ? '#7fd3a3' : HIFZ_COLOR;
}

export const EMPTY_HIFZ: HifzState = { portions: [] };

// ── Days ─────────────────────────────────────────────────────────────

/**
 * The Hifz day turns at 03:00, not at midnight: a recitation after the
 * night prayer, at half past twelve, belongs to the evening it was made
 * in — it is that day's revision done, not tomorrow's begun.
 */
export const HIFZ_DAY_TURNS_AT = 3;

const key = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** The Hifz day of an instant, `YYYY-MM-DD`: the local calendar day, turning at 03:00. */
export function dayOf(ms: number): string {
  const d = new Date(ms);
  d.setHours(d.getHours() - HIFZ_DAY_TURNS_AT);
  return key(d);
}

/** `days` calendar days after a day key. */
export function addDays(day: string, days: number): string {
  const [y = NaN, m = NaN, d = NaN] = day.split('-').map(Number);
  return key(new Date(y, m - 1, d + days));
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export function daysBetween(a: string, b: string): number {
  const [ay = NaN, am = NaN, ad] = a.split('-').map(Number);
  const [by = NaN, bm = NaN, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 864e5);
}

// ── The schedule ─────────────────────────────────────────────────────

export function capOf(state: HifzState): HifzCap {
  return state.cap ?? HIFZ_DEFAULT_CAP;
}

/** The ladder for a cycle: 1, 3, 7, 14, 30 as far as the cycle goes, and the cycle itself on top. */
export function intervalSteps(cap: HifzCap): number[] {
  return [...HIFZ_INTERVALS.filter(d => d < cap), cap];
}

/**
 * THE THREE STRANDS — new, recent, old — which is how the Qur'an has
 * always been kept: the lesson recited every day until it holds, what was
 * learned lately coming round often, and the stock cycled whole. Read off
 * the interval; never stored.
 */
export type HifzStrand = 'new' | 'recent' | 'old';
export function strandOf(p: { interval: number }, cap: HifzCap): HifzStrand {
  if (p.interval >= cap) return 'old';
  return p.interval <= 1 ? 'new' : 'recent';
}

/** Whether the last recitation of a portion needed help. */
export function neededHelpLast(p: HifzPortion): boolean {
  return p.reviews[p.reviews.length - 1]?.grade === 'again';
}

/** Weak: needed help last time, or had ayahs missed in its last sitting. */
export function isWeak(p: HifzPortion): boolean {
  return neededHelpLast(p) || (p.missed?.length ?? 0) > 0;
}

/**
 * The next interval after a recitation graded `grade`, from the interval
 * the portion had. `fine` is the next step, `fluent` the step after that.
 *
 * `again` is TWO STEPS DOWN, not the bottom: a page held for years that
 * slips once comes back in a week (30 → 7), not tomorrow and every day
 * after — which is what the ladder is for when a page is new, and a
 * punishment when it is old. A second `again` running (`againBefore`)
 * does go back to daily: then it is not a slip. Never past the cycle,
 * never under a day.
 */
export function nextInterval(interval: number, grade: HifzGrade, cap: HifzCap, againBefore = false): number {
  const steps = intervalSteps(cap);
  // The step the portion is on: the largest not above its interval.
  let i = 0;
  steps.forEach((step, k) => {
    if (step <= interval) i = k;
  });
  if (grade === 'again') return againBefore ? 1 : steps[Math.max(0, i - 2)] ?? 1;
  const up = grade === 'fluent' ? 2 : 1;
  return steps[Math.min(i + up, steps.length - 1)] ?? 1;
}

/** The portion after a recitation on `today`, graded. */
export function scheduleAfter(p: HifzPortion, grade: HifzGrade, today: string, cap: HifzCap, now: number): HifzPortion {
  const interval = nextInterval(p.interval, grade, cap, neededHelpLast(p));
  // A recitation is the reader's own word on the schedule: whatever the
  // app laid before it is overtaken, and its stamp is not carried about
  // (twenty bytes on each of 700 portions, in a blob synced whole).
  const { laidAt: _overtaken, ...rest } = p;
  return {
    ...rest,
    interval,
    due: addDays(today, interval),
    reviews: [...p.reviews, { at: now, grade }].slice(-REVIEWS_KEPT),
    updatedAt: now,
  };
}

/** Days a portion is overdue on `today` (0 when due today, negative when not yet). */
export function overdueBy(p: HifzPortion, today: string): number {
  return daysBetween(p.due, today);
}

/** A portion's size in pages of the Madinah muṣḥaf (`hifzPages.ts`). */
export function portionPages(p: { start: number; end: number }): number {
  return hifzPagesOf(p.start, p.end);
}

/**
 * What the stock needs, in pages a day, for everything to come round on
 * time: the old strand once a cycle, everything else as often as its
 * interval says.
 */
export function hifzPace(state: HifzState): number {
  const cap = capOf(state);
  return state.portions.reduce((n, p) => n + portionPages(p) / Math.min(cap, Math.max(1, p.interval)), 0);
}

/**
 * The amount that follows the stock: the pace with a little room (a day
 * missed is made up in a week, not never), to the half page.
 */
export function autoBudget(state: HifzState): number {
  // Fewer days a week carry the same week's pages.
  const perDay = (hifzPace(state) * 7) / recitationDays(state).length;
  return Math.min(HIFZ_MAX_BUDGET, Math.max(0.5, Math.ceil(perDay * 1.15 * 2) / 2));
}

/** The weekdays recited on, 0 Sunday … 6 Saturday: the reader's, or all seven. */
export function recitationDays(state: HifzState): number[] {
  return state.days && state.days.length > 0 ? state.days : [0, 1, 2, 3, 4, 5, 6];
}

/** The weekday of a day key, 0 Sunday … 6 Saturday. */
export function weekdayOf(day: string): number {
  const [y = NaN, m = NaN, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** Whether the reader recites on `day`. */
export function isRecitationDay(state: HifzState, day: string): boolean {
  return recitationDays(state).includes(weekdayOf(day));
}

/** Pages a day: the reader's own number, or — left alone — the one that follows the stock. */
export function budgetOf(state: HifzState): number {
  return state.budget ?? autoBudget(state);
}

/**
 * Today's revision. Every portion due, in the order it should be recited:
 *
 *   - the NEW first, in the muṣḥaf's order: the lesson is what the day
 *     must not lose, so it is asked for before anything else;
 *   - then the rest, the most overdue first; among the equally due the
 *     recent before the old, a weak portion before a sound one, and then
 *     the muṣḥaf's order — which, with the old stock laid out in that
 *     order (`relayOld`), makes a day's old pages one stretch.
 *
 * The day asks for `budget` PAGES in all: what was recited today counts
 * towards it, `shown` is what is left of it — portions are taken while
 * there is room, so the last may run a little over — and `more` is what
 * waits for another day. A recitation moves its portion's due date on, so
 * `due` never holds one recited today.
 */
export function todaysRevision(state: HifzState, today: string): { due: HifzPortion[]; shown: HifzPortion[]; more: number } {
  if (state.pausedAt) return { due: [], shown: [], more: 0 };
  const cap = capOf(state);
  const rank = (p: HifzPortion) => (strandOf(p, cap) === 'recent' ? 0 : 1);
  const all = state.portions.filter(p => overdueBy(p, today) >= 0);
  const fresh = all.filter(p => strandOf(p, cap) === 'new').sort((a, b) => a.start - b.start);
  const rest = all
    .filter(p => strandOf(p, cap) !== 'new')
    .sort(
      (a, b) =>
        overdueBy(b, today) - overdueBy(a, today) ||
        rank(a) - rank(b) ||
        Number(isWeak(b)) - Number(isWeak(a)) ||
        a.start - b.start,
    );
  const budget = Math.max(0.5, budgetOf(state));
  let used = recitedToday(state, today).reduce((n, p) => n + portionPages(p), 0);
  const shown: HifzPortion[] = [];
  const due = [...fresh, ...rest];
  for (const p of due) {
    // A hair of slack: page shares are fractions, and 0.999… is a full page.
    if (used >= budget - 1e-6) break;
    shown.push(p);
    used += portionPages(p);
  }
  return { due, shown, more: due.length - shown.length };
}

/**
 * A RUN: portions that follow one another in the muṣḥaf, to be recited as
 * one stretch and shown as one row. The schedule stays a page at a time —
 * that is what lets one weak page come back without its neighbours — but
 * nobody recites al-Muṭaffifīn as two errands, or a juz' as twenty.
 */
export type HifzRun = { portions: HifzPortion[]; start: number; end: number; pages: number };

/** `portions` as runs, each run in the muṣḥaf's order, the runs in the order their first portion was given. */
export function runsOf(portions: readonly HifzPortion[]): HifzRun[] {
  const order = new Map(portions.map((p, k) => [p.id, k]));
  const sorted = [...portions].sort((a, b) => a.start - b.start);
  const runs: HifzRun[] = [];
  for (const p of sorted) {
    const last = runs[runs.length - 1];
    if (last && last.end + 1 === p.start) {
      last.portions.push(p);
      last.end = p.end;
      last.pages += portionPages(p);
    } else runs.push({ portions: [p], start: p.start, end: p.end, pages: portionPages(p) });
  }
  const first = (r: HifzRun) => Math.min(...r.portions.map(p => order.get(p.id) ?? 0));
  return runs.sort((a, b) => first(a) - first(b));
}

/**
 * How far ahead a portion is offered to practise before it is due, days:
 * tomorrow and the day after. A week ahead filled the four cards with
 * portions far from mattering while today's were still waiting.
 */
export const PRACTISE_WITHIN = 2;

/**
 * What to practise: today's portions not yet marked done first — the most
 * overdue first, then the muṣḥaf's order — and after them the ones coming
 * up tomorrow and the day after (`PRACTISE_WITHIN`), a portion that needed
 * help last time a day sooner than its date. Four at most.
 *
 * So the cards follow the day: while today's revision is open its portions
 * are here to rehearse before reciting them; marking one done moves its
 * due date on and takes it out (a recitation today counts as done), and
 * tomorrow's and the day after's take the room it leaves. Practising
 * itself records nothing (the reader's practice mode), so it never marks
 * a portion done or moves the schedule.
 */
export function practiseAhead(state: HifzState, today: string, max = 4): HifzPortion[] {
  if (state.pausedAt) return [];
  const recited = new Set(recitedToday(state, today).map(p => p.id));
  const open = state.portions.filter(p => !recited.has(p.id));
  const dueNow = open
    .filter(p => overdueBy(p, today) >= 0)
    .sort((a, b) => overdueBy(b, today) - overdueBy(a, today) || a.start - b.start);
  const coming = open
    .map(p => ({ p, days: daysBetween(today, p.due) }))
    .filter(({ days }) => days > 0)
    .map(x => ({ ...x, rank: x.days - (neededHelpLast(x.p) ? 1 : 0) }))
    .filter(({ rank }) => rank <= PRACTISE_WITHIN)
    .sort((a, b) => a.rank - b.rank || a.days - b.days || a.p.start - b.p.start)
    .map(x => x.p);
  return [...dueNow, ...coming].slice(0, max);
}

/** The portions recited today (a review dated today), for "2 of 3 done". */
export function recitedToday(state: HifzState, today: string): HifzPortion[] {
  return state.portions.filter(p => p.reviews.some(r => dayOf(r.at) === today));
}

// ── Portions ─────────────────────────────────────────────────────────

/**
 * A fresh portion over an index range, due tomorrow.
 *
 * The id carries where the portion starts as well as when it was made.
 * Marking a juz makes some forty portions in one millisecond, and with
 * the time and a random number alone two of them shared an id about once
 * in 1,300 times — one of the pair then lost its place in the rota and,
 * merged by id, could be dropped by a sync. Portions of one state never
 * start at the same āyah, so the start makes them distinct; the random
 * part still separates one made on another device at the same instant.
 */
function newPortion(start: number, end: number, today: string, now: number): HifzPortion {
  return {
    id: `h${now.toString(36)}-${start.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    start,
    end,
    memorisedAt: now,
    updatedAt: now,
    interval: 1,
    due: addDays(today, 1),
    reviews: [],
  };
}

/**
 * A portion KNOWN for a long time rather than being learned now: straight
 * into the old strand. Its day is given by `relayOld`, which the marking
 * runs once the whole range is in.
 */
function knownPortion(state: HifzState, start: number, end: number, today: string, now: number): HifzPortion {
  return { ...newPortion(start, end, today, now), interval: capOf(state) };
}

/**
 * The step a portion KNOWN BUT WEAKLY starts on: the recent strand — a
 * week on the ladder 1, 3, 7, 14, 30, and the step below the cycle when
 * the cycle is shorter than that.
 */
export function weakInterval(cap: HifzCap): number {
  const steps = intervalSteps(cap);
  return steps[Math.max(0, Math.min(2, steps.length - 2))] ?? 1;
}

/**
 * A portion known, but not well enough to be left a whole cycle: into the
 * recent strand, where it comes round often and climbs to the cycle by
 * being recited — the middle answer between "I am learning this" (daily)
 * and "I have known this for years" (the rota). `k` is its place among
 * the pieces marked with it: they are laid one a day across the step, so
 * ten weak pages are not all due on one morning.
 */
function weakPortion(state: HifzState, start: number, end: number, today: string, now: number, k: number): HifzPortion {
  const interval = weakInterval(capOf(state));
  return { ...newPortion(start, end, today, now), interval, due: addDays(today, 1 + (k % Math.max(1, interval))) };
}

/**
 * THE OLD STOCK IS A ROTA IN THE MUṢḤAF'S ORDER.
 *
 * The cycle used to be filled by putting each page on the day holding the
 * fewest: even days, and page 3 of al-Baqarah on Monday with page 4 a
 * fortnight later. Nobody revises like that. The stock is recited through,
 * in order, a share a day, and round again.
 *
 * So: the old portions in the muṣḥaf's order, cut into as many consecutive
 * shares as the cycle has days, each as near the same number of pages as
 * the portions allow — a surah of under two pages is never split between
 * days. Which share falls on which day is then a single choice, the
 * rotation: the one that moves what is already scheduled the least (a day
 * later counts in full, a day sooner a quarter; `fresh` portions, just
 * marked, have no day to keep). Only portions whose day changes are
 * touched.
 *
 * It holds itself afterwards: an old portion recited on its day is due a
 * cycle later, and so are its neighbours.
 */
export function relayOld(state: HifzState, today: string, now: number, fresh?: ReadonlySet<string>): HifzState {
  const cap = capOf(state);
  const old = state.portions.filter(p => strandOf(p, cap) === 'old').sort((a, b) => a.start - b.start);
  if (old.length === 0) return state;
  // Units: a short surah whole, a long one page by page.
  const bySurah = new Map<number, number>();
  for (const p of old) {
    const n = ayahAtIndex(p.start).surah;
    bySurah.set(n, (bySurah.get(n) ?? 0) + portionPages(p));
  }
  const units: Array<{ ps: HifzPortion[]; w: number }> = [];
  for (const p of old) {
    const n = ayahAtIndex(p.start).surah;
    const lastUnit = units[units.length - 1];
    const whole = (bySurah.get(n) ?? 0) < 2;
    const opens = lastUnit?.ps[0];
    if (whole && lastUnit && opens && ayahAtIndex(opens.start).surah === n) {
      lastUnit.ps.push(p);
      lastUnit.w += portionPages(p);
    } else units.push({ ps: [p], w: portionPages(p) });
  }
  // The days of the coming cycle the reader recites on: one share each.
  const on: number[] = [];
  for (let d = 1; d <= cap; d++) if (isRecitationDay(state, addDays(today, d))) on.push(d);
  if (on.length === 0) return state;
  const shares = on.length;
  const total = units.reduce((n, u) => n + u.w, 0);
  const share = total / shares;
  const slot = new Map<string, number>();
  let cum = 0;
  for (const u of units) {
    const k = Math.min(shares - 1, Math.floor((cum + u.w / 2) / share));
    for (const p of u.ps) slot.set(p.id, k);
    cum += u.w;
  }
  let best = 0;
  let bestCost = Infinity;
  for (let r = 0; r < shares; r++) {
    let cost = 0;
    for (const p of old) {
      if (fresh?.has(p.id)) continue;
      const moved = (on[(slot.get(p.id)! + r) % shares] ?? 0) - daysBetween(today, p.due);
      cost += portionPages(p) * (moved > 0 ? moved : -moved * 0.25);
      if (cost >= bestCost) break;
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = r;
    }
  }
  const dueOf = (p: HifzPortion) => addDays(today, on[(slot.get(p.id)! + best) % shares] ?? 0);
  let changed = false;
  const portions = state.portions.map(p => {
    if (!slot.has(p.id)) return p;
    const due = dueOf(p);
    if (due === p.due) return p;
    changed = true;
    return laid({ ...p, due }, now);
  });
  return changed ? { ...state, portions } : state;
}

/**
 * Once per reader: the stock that was laid out by "fewest pages" is put in
 * the muṣḥaf's order. A deliberate act with a date on it (unlike the cut
 * to the grid, it depends on the day), so the device that does it last
 * wins for every portion, and two devices end the same. `laid` is not a
 * preference and does not move the preferences' stamp: a merge keeps it
 * if either side has it.
 */
export function ensureLaid(state: HifzState, today: string, now: number): HifzState {
  if ((state.laid ?? 0) >= 1) return state;
  const cap = capOf(state);
  if (!state.portions.some(p => strandOf(p, cap) === 'old')) return state;
  return { ...relayOld(state, today, now), laid: 1 };
}

/**
 * How a newly marked range enters the schedule. `learning` — memorised now
 * (from the reader, a drill): daily first, then out as it holds. `known` —
 * memorised long ago (the grid, the juz' chips, the part sheet): straight
 * into the long cycle, spread over it.
 */
export type HifzMarkAs = 'learning' | 'weak' | 'known';

/** The surah and ayahs a portion spans. */
export function portionSpan(p: HifzPortion): {
  surah: number;
  from: number;
  endSurah: number;
  to: number;
  wholeSurah: boolean;
} {
  const a = ayahAtIndex(p.start);
  const b = ayahAtIndex(p.end);
  const wholeSurah = a.surah === b.surah && a.ayah === 1 && b.ayah === ayahCount(a.surah);
  return { surah: a.surah, from: a.ayah, endSurah: b.surah, to: b.ayah, wholeSurah };
}

/** The portion holding this ayah, if any. */
export function portionAt(state: HifzState, surah: number, ayah: number): HifzPortion | undefined {
  const i = ayahIndexOf(surah, ayah);
  return state.portions.find(p => p.start <= i && i <= p.end);
}

/** The share of a surah's ayahs held, 0 to 1. */
export function surahShare(state: HifzState, surah: number): number {
  const s = ayahIndexOf(surah, 1);
  const e = ayahIndexOf(surah, ayahCount(surah));
  let held = 0;
  for (const p of state.portions) {
    const lo = Math.max(s, p.start);
    const hi = Math.min(e, p.end);
    if (hi >= lo) held += hi - lo + 1;
  }
  return held / (e - s + 1);
}

/** The portions touching a surah, in order. */
export function portionsOfSurah(state: HifzState, surah: number): HifzPortion[] {
  const s = ayahIndexOf(surah, 1);
  const e = ayahIndexOf(surah, ayahCount(surah));
  return state.portions.filter(p => p.start <= e && p.end >= s).sort((a, b) => a.start - b.start);
}

/** Whether the whole surah is held, in one portion or several. */
export function surahMemorised(state: HifzState, surah: number): boolean {
  const s = ayahIndexOf(surah, 1);
  const e = ayahIndexOf(surah, ayahCount(surah));
  let at = s;
  for (const p of portionsOfSurah(state, surah)) {
    if (p.start > at) return false;
    at = Math.max(at, p.end + 1);
  }
  return at > e;
}

/** A stretch of one surah, by its ayah numbers, both inclusive. */
export type HifzAyahRange = { from: number; to: number };

/**
 * WHAT IS HELD OF A SURAH, AS THE READER THINKS OF IT (#157).
 *
 * A surah is often memorised in pieces that do not meet: al-Baqarah 1–15,
 * then 20–30, then the last two ayahs. Each piece is one RANGE here, in the
 * surah's order: ayahs held that follow one another without a gap, however
 * many portions the grid keeps them as (a range of forty ayahs is several
 * pages, so several portions; two ranges on one page are two portions).
 * Portions are the schedule's unit and ranges are the reader's; this is the
 * only place the one is turned into the other.
 */
export function surahRanges(state: HifzState, surah: number): HifzAyahRange[] {
  const s = ayahIndexOf(surah, 1);
  const e = ayahIndexOf(surah, ayahCount(surah));
  const runs: Array<{ start: number; end: number }> = [];
  for (const p of portionsOfSurah(state, surah)) {
    const lo = Math.max(s, p.start);
    const hi = Math.min(e, p.end);
    const last = runs[runs.length - 1];
    if (last && lo <= last.end + 1) last.end = Math.max(last.end, hi);
    else runs.push({ start: lo, end: hi });
  }
  return runs.map(r => ({ from: r.start - s + 1, to: r.end - s + 1 }));
}

/** One surah of the stock: its ranges, how much of it they are, and the portion of it due soonest. */
export type HifzSurahStock = { surah: number; ranges: HifzAyahRange[]; held: number; total: number; soonest: HifzPortion };

/**
 * THE STOCK BY SURAH (#157), in the muṣḥaf's order. The list by day is the
 * schedule's view — a portion is a page, so three ranges of al-Baqarah are
 * a dozen rows scattered by date. This is the reader's: one row a surah,
 * with what is held of it.
 */
export function stockBySurah(state: HifzState): HifzSurahStock[] {
  const seen = new Set<number>();
  const out: HifzSurahStock[] = [];
  for (const p of [...state.portions].sort((a, b) => a.start - b.start)) {
    for (let surah = ayahAtIndex(p.start).surah; surah <= ayahAtIndex(p.end).surah; surah++) {
      if (seen.has(surah)) continue;
      seen.add(surah);
      const ranges = surahRanges(state, surah);
      const mine = portionsOfSurah(state, surah);
      out.push({
        surah,
        ranges,
        held: ranges.reduce((n, r) => n + r.to - r.from + 1, 0),
        total: ayahCount(surah),
        soonest: mine.reduce((x, q) => (q.due < x.due ? q : x)),
      });
    }
  }
  return out;
}

/**
 * Two ayah numbers as a range of the surah: in order whichever way round
 * they were given (30 and 20 is 20–30), and inside the surah. Null when
 * neither is a number at all — there is nothing to guess a range from.
 */
export function ayahRangeOf(surah: number, from: number | null, to: number | null): HifzAyahRange | null {
  const max = ayahCount(surah);
  const ok = (n: number | null): n is number => n != null && Number.isFinite(n);
  if (!ok(from) && !ok(to)) return null;
  const clamp = (n: number) => Math.max(1, Math.min(max, Math.round(n)));
  const a = ok(from) ? clamp(from) : 1;
  const b = ok(to) ? clamp(to) : max;
  return { from: Math.min(a, b), to: Math.max(a, b) };
}

/**
 * The range to offer when a surah's ranges are opened FROM an ayah (the
 * reader's ayah sheet). On an ayah not yet held it is what "up to here"
 * most likely means with other ranges about: from the ayah after the last
 * one held before it (the surah's first, when there is none) to this one.
 * On an ayah already held it is the ayah itself. An offer, in two fields:
 * a range that starts later is one number away.
 */
export function rangeEndingAt(state: HifzState, surah: number, ayah: number): HifzAyahRange {
  const ranges = surahRanges(state, surah);
  if (ranges.some(r => r.from <= ayah && ayah <= r.to)) return { from: ayah, to: ayah };
  const before = ranges.filter(r => r.to < ayah);
  return { from: (before[before.length - 1]?.to ?? 0) + 1, to: ayah };
}

/**
 * Add a range of a surah to what is held, and leave everything else of the
 * surah as it is: a second range beside the first, not instead of it. A
 * range that meets or overlaps one already held joins it (`markRange`).
 */
export function markAyahs(
  state: HifzState,
  surah: number,
  range: HifzAyahRange,
  today: string,
  now: number,
  as: HifzMarkAs = 'learning',
): HifzState {
  return markRange(state, ayahIndexOf(surah, range.from), ayahIndexOf(surah, range.to), today, now, as);
}

/** Take a range of a surah out of what is held; what lies on either side stays, with its schedule. */
export function unmarkAyahs(state: HifzState, surah: number, range: HifzAyahRange, now: number): HifzState {
  return unmarkRange(state, ayahIndexOf(surah, range.from), ayahIndexOf(surah, range.to), now);
}

/**
 * Undo taking something out: every portion of `before` that is no longer
 * there as it was comes back (`restorePortion`) — whole if it went whole,
 * and joined to what is left of it if it was cut, which keeps the schedule
 * it had, since the pieces a cut leaves carry it.
 */
export function restorePortions(state: HifzState, before: readonly HifzPortion[], today: string, now: number): HifzState {
  let next = state;
  for (const p of before) {
    const have = next.portions.find(q => q.id === p.id);
    if (have && have.start === p.start && have.end === p.end) continue;
    next = restorePortion(next, p, today, now);
  }
  return next;
}

/**
 * A schedule the app has just moved, stamped as that (`HifzPortion.laidAt`).
 * A portion made or changed in this same instant needs no second stamp:
 * its own says as much.
 */
function laid(p: HifzPortion, now: number): HifzPortion {
  return now > p.updatedAt ? { ...p, laidAt: now } : p;
}

/** A portion's missed ayahs are ayahs of the portion: one that has been cut drops the ones it no longer holds. */
function withOwnMissed(p: HifzPortion): HifzPortion {
  if (!p.missed) return p;
  const mine = p.missed.filter(i => i >= p.start && i <= p.end);
  if (mine.length === p.missed.length) return p;
  const { missed: _gone, ...rest } = p;
  return mine.length > 0 ? { ...rest, missed: mine } : rest;
}

function remove(state: HifzState, ids: string[], now: number): HifzState {
  if (ids.length === 0) return state;
  const removed = mergeRemovals(state.removed ?? [], ids.map(id => ({ id, at: now })));
  return { ...state, portions: state.portions.filter(p => !ids.includes(p.id)), removed };
}

/**
 * Portions on the page scale: any that crosses a page or a surah is cut
 * there (`hifzPieces`). What was marked while a portion could be a whole
 * surah — al-Baqarah as one — becomes a portion a page.
 *
 * DETERMINISTIC, because two devices will each do it to the same portion
 * before they sync: the first piece keeps the portion's id, the others
 * take `id.1`, `id.2`…, and every piece is stamped one past the portion's
 * own stamp — so both arrive at the same portions, and either outranks
 * the uncut copy. Each piece keeps the schedule and the recitations; the
 * due dates are laid one a day across the portion's interval, so forty-
 * eight pages due "in 30 days" do not all fall on one morning.
 */
export function splitToPages(portions: readonly HifzPortion[]): HifzPortion[] {
  let changed = false;
  const out: HifzPortion[] = [];
  for (const p of portions) {
    const pieces = hifzPieces(p.start, p.end);
    if (pieces.length <= 1) {
      out.push(p);
      continue;
    }
    changed = true;
    const spread = Math.max(1, p.interval);
    pieces.forEach((piece, k) => {
      out.push({
        ...p,
        id: k === 0 ? p.id : `${p.id}.${k}`,
        start: piece.start,
        end: piece.end,
        due: addDays(p.due, k % spread),
        updatedAt: p.updatedAt + 1,
      });
    });
  }
  if (!changed) return portions as HifzPortion[];
  // A piece id already held (cut on another device, then edited there)
  // keeps its newest copy.
  const byId = new Map<string, HifzPortion>();
  for (const p of out) {
    const have = byId.get(p.id);
    if (!have || p.updatedAt > have.updatedAt) byId.set(p.id, p);
  }
  return [...byId.values()].sort((a, b) => a.start - b.start);
}

/**
 * Portions that share a cell of the grid and touch are one portion. They
 * are never left apart by marking (`markPiece` joins them); they are found
 * apart only when the grid itself has moved under them — a crumb that was
 * a portion of its own while the scale was the bare page.
 *
 * DETERMINISTIC like the cut: the earliest keeps its id and takes the
 * whole stretch, the sooner due date and the shorter interval of them
 * (the weaker schedule: nothing is recited later for having been joined),
 * stamped one past the newest of them. The others are REMOVED with a
 * tombstone dated at their own stamp, so a device still holding one drops
 * it on the next merge instead of joining it all over again — and a copy
 * recited since, stamped later, survives its tombstone and is joined anew
 * with what it learned.
 */
function joinWithinCells(portions: readonly HifzPortion[]): { portions: HifzPortion[]; absorbed: Removal[] } {
  const sorted = [...portions].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  const out: HifzPortion[] = [];
  const absorbed: Removal[] = [];
  for (const p of sorted) {
    const keep = out[out.length - 1];
    if (keep && p.start <= keep.end + 1 && sameHifzCell(keep.start, p.start) && sameHifzCell(keep.start, p.end)) {
      out[out.length - 1] = {
        ...keep,
        end: Math.max(keep.end, p.end),
        due: p.due < keep.due ? p.due : keep.due,
        interval: Math.min(keep.interval, p.interval),
        memorisedAt: Math.min(keep.memorisedAt, p.memorisedAt),
        updatedAt: Math.max(keep.updatedAt, p.updatedAt) + 1,
      };
      absorbed.push({ id: p.id, at: p.updatedAt });
    } else out.push(p);
  }
  return { portions: absorbed.length > 0 ? out : (portions as HifzPortion[]), absorbed };
}

/**
 * The live portions, on the grid. The removals are applied on both sides
 * of the cut: before it, so a portion removed whole does not come back as
 * its pages (they would carry ids no removal names); after it, so a page
 * taken away since the cut stays away.
 */
function pageScaled(portions: readonly HifzPortion[], removed: readonly Removal[]): { portions: HifzPortion[]; removed: Removal[] } {
  const gone = (list: readonly Removal[]) => (p: HifzPortion) => removedAfter(list, p.id, p.updatedAt);
  const cut = splitToPages(portions.filter(p => !gone(removed)(p))).filter(p => !gone(removed)(p));
  const joined = joinWithinCells(cut);
  const all = joined.absorbed.length > 0 ? mergeRemovals([...removed], joined.absorbed) : [...removed];
  return {
    portions: joined.portions.filter(p => !gone(all)(p)).sort((a, b) => a.start - b.start),
    removed: all,
  };
}

function onPageScale(state: HifzState): HifzState {
  const next = pageScaled(state.portions, state.removed ?? []);
  const same =
    next.portions.length === state.portions.length &&
    next.portions.every((p, k) => p === state.portions[k]) &&
    next.removed.length === (state.removed ?? []).length;
  if (same) return state;
  return { ...state, portions: next.portions, ...(next.removed.length > 0 ? { removed: next.removed } : {}) };
}

/**
 * Mark a range memorised, on the page scale: the range is kept as one
 * portion per page of each surah it covers (`hifzPages.ts`). Within a
 * page, a piece that overlaps or touches what is already held there joins
 * it — the schedule of the earliest-due survivor is kept, so extending
 * "an-Naba 1–20" to 1–30 does not restart its revision — and a piece on
 * its own is new: due tomorrow when it is being learned, on the quietest
 * day of the cycle when it has long been known.
 */
export function markRange(
  state: HifzState,
  start: number,
  end: number,
  today: string,
  now: number,
  as: HifzMarkAs = 'learning',
): HifzState {
  if (!(start >= 1 && end >= start && end <= TOTAL_AYAHS)) return state;
  const base = onPageScale(state);
  let next = base;
  hifzPieces(start, end).forEach((piece, k) => {
    next = markPiece(next, piece.start, piece.end, today, now, as, k);
  });
  if (as !== 'known' || next === base) return next;
  // Known long ago: into the rota, at its place in the muṣḥaf.
  const had = new Set(base.portions.map(p => p.id));
  const fresh = new Set(next.portions.filter(p => !had.has(p.id)).map(p => p.id));
  const laid = fresh.size > 0 ? relayOld(next, today, now, fresh) : next;
  if ((laid.laid ?? 0) >= 1) return laid;
  // Stock that was there before, laid out the old way, has just been moved:
  // the reader is owed a word (1). A first marking has nothing to explain (2).
  const hadOld = base.portions.some(p => strandOf(p, capOf(base)) === 'old');
  return { ...laid, laid: hadOld ? 1 : 2 };
}

/** One piece, within one page of one surah. */
function markPiece(state: HifzState, start: number, end: number, today: string, now: number, as: HifzMarkAs, k = 0): HifzState {
  const touching = state.portions.filter(
    p =>
      (p.start <= end && p.end >= start) ||
      (p.end + 1 === start && sameHifzCell(p.end, start)) ||
      (end + 1 === p.start && sameHifzCell(end, p.start)),
  );
  if (touching.length === 0) {
    const fresh =
      as === 'known'
        ? knownPortion(state, start, end, today, now)
        : as === 'weak'
          ? weakPortion(state, start, end, today, now, k)
          : newPortion(start, end, today, now);
    return { ...state, portions: [...state.portions, fresh].sort((a, b) => a.start - b.start) };
  }
  const keep = sure([...touching].sort((a, b) => a.due.localeCompare(b.due) || a.start - b.start)[0], 'a portion touched');
  const lo = Math.min(start, ...touching.map(p => p.start));
  const hi = Math.max(end, ...touching.map(p => p.end));
  // Already held, exactly: nothing changes, and nothing is restamped.
  if (touching.length === 1 && keep.start === lo && keep.end === hi) return state;
  // What was missed in any of them is still missed in the one they become:
  // a weak stretch is not made sound by having a neighbour marked beside it.
  const missed = [...new Set(touching.flatMap(p => p.missed ?? []))].sort((a, b) => a - b).slice(0, MISSED_KEPT);
  const { missed: _own, ...kept } = keep;
  const joined: HifzPortion = {
    ...kept,
    start: lo,
    end: hi,
    memorisedAt: Math.min(...touching.map(p => p.memorisedAt)),
    updatedAt: now,
    ...(missed.length > 0 ? { missed } : {}),
  };
  const without = remove(state, touching.filter(p => p.id !== keep.id).map(p => p.id), now);
  return {
    ...without,
    portions: without.portions.map(p => (p.id === keep.id ? joined : p)).sort((a, b) => a.start - b.start),
  };
}

export function markSurah(state: HifzState, surah: number, today: string, now: number, as: HifzMarkAs = 'learning'): HifzState {
  return markRange(state, ayahIndexOf(surah, 1), ayahIndexOf(surah, ayahCount(surah)), today, now, as);
}

/** "Memorised up to here": from the surah's first ayah (or the held stretch before it) to this ayah. */
export function markUpTo(state: HifzState, surah: number, ayah: number, today: string, now: number): HifzState {
  return markRange(state, ayahIndexOf(surah, 1), ayahIndexOf(surah, ayah), today, now);
}

/**
 * Take a range out of the stock: whatever lies inside it goes, and a portion
 * reaching past either end keeps the part outside — with its schedule, since
 * the part still known is as known as it was.
 */
export function unmarkRange(state: HifzState, start: number, end: number, now: number): HifzState {
  const inside = state.portions.filter(p => p.start <= end && p.end >= start);
  if (inside.length === 0) return state;
  // The part before the range keeps the portion's id — it is the same
  // portion, shorter, and a merge reads it as an edit (newest `updatedAt`)
  // rather than a removal and a stranger. Failing that, the part after
  // does. Only a portion with nothing left is removed, with a tombstone.
  const gone = inside.filter(p => p.start >= start && p.end <= end).map(p => p.id);
  const next = remove(state, gone, now);
  const pieces: HifzPortion[] = [];
  for (const p of inside) {
    const head = p.start < start ? { start: p.start, end: start - 1 } : null;
    const tail = p.end > end ? { start: end + 1, end: p.end } : null;
    if (!head && !tail) continue;
    const first = head ?? tail!;
    pieces.push(withOwnMissed({ ...p, ...first, updatedAt: now }));
    if (head && tail) {
      // The middle taken out (#157): the part after it is as known as the
      // part before — the same schedule, the same recitations, memorised
      // when the portion was, and its own share of what was missed. Only
      // the id is new, since one portion has become two.
      pieces.push(withOwnMissed({ ...p, id: newPortion(tail.start, tail.end, dayOf(now), now).id, start: tail.start, end: tail.end, updatedAt: now }));
    }
  }
  const kept = new Set(pieces.map(p => p.id));
  const out: HifzState = {
    ...next,
    portions: [...next.portions.filter(p => !kept.has(p.id)), ...pieces].sort((a, b) => a.start - b.start),
  };
  return closeRota(state, out, inside, now);
}

/**
 * OLD STOCK TAKEN AWAY CLOSES THE GAP IT LEAVES.
 *
 * The rota gives each day a share of what is held. Take two surahs out
 * and their days used to stay empty, with every other day still carrying
 * the larger share it was given when they were in: on the maintainer's
 * phone, two surahs marked and unmarked by a slip of the hand left five
 * empty days in the middle of the cycle and moved the rest for good. A
 * mark that is undone has to be undone. So when what goes was in the old
 * strand, the rota is laid again — the same rule as when stock is added,
 * moving what stays as little as it can.
 */
function closeRota(before: HifzState, after: HifzState, gone: readonly HifzPortion[], now: number): HifzState {
  const cap = capOf(before);
  if (!gone.some(p => strandOf(p, cap) === 'old')) return after;
  return relayOld(after, dayOf(now), now);
}

/** Take a surah out of the stock: every portion in it, and the parts of portions that reach into it. */
export function unmarkSurah(state: HifzState, surah: number, now: number): HifzState {
  return unmarkRange(state, ayahIndexOf(surah, 1), ayahIndexOf(surah, ayahCount(surah)), now);
}

/**
 * "Not by heart from here": the RANGE holding this ayah ends before it
 * (`surahRanges`: the ayahs of the surah held without a gap). The tail is
 * what is forgotten, as a rule; the head keeps its schedule. From the
 * range's first ayah, it is the whole range.
 *
 * It used to end the PORTION, which was the same thing while a portion
 * could be a whole stretch. A portion is a page now: on al-Baqarah 1–100
 * "not by heart from 40" took out 40 to the foot of that page and left
 * the six pages after it marked — held, by the app's account, past the
 * place the reader had just said they no longer knew (#157).
 */
export function unmarkFrom(state: HifzState, surah: number, ayah: number, now: number): HifzState {
  const range = surahRanges(state, surah).find(r => r.from <= ayah && ayah <= r.to);
  if (!range) return state;
  return unmarkRange(state, ayahIndexOf(surah, ayah), ayahIndexOf(surah, range.to), now);
}

/**
 * Undo a removal: the portion back as it was — its schedule and its
 * recitations — stamped now, so it outranks its own tombstone in a merge
 * (`removedAfter` keeps a portion edited after its removal). If something
 * has been marked over it since, the two join as any marking does.
 */
export function restorePortion(state: HifzState, p: HifzPortion, today: string, now: number): HifzState {
  if (state.portions.some(q => q.start <= p.end && q.end >= p.start)) {
    return markRange(state, p.start, p.end, today, now);
  }
  const back: HifzState = { ...state, portions: [...state.portions, { ...p, updatedAt: now }].sort((a, b) => a.start - b.start) };
  // Back in the rota at its place, as when it was first marked.
  return strandOf(p, capOf(state)) === 'old' ? relayOld(back, today, now, new Set([p.id])) : back;
}

export function removePortion(state: HifzState, id: string, now: number): HifzState {
  const gone = state.portions.filter(p => p.id === id);
  return closeRota(state, remove(state, [id], now), gone, now);
}

/**
 * A recitation from memory, graded, on `today`. `missed`, when the sitting
 * marked ayahs, is what it missed of this portion (empty: none).
 *
 * A portion that has just climbed back to the cycle length rejoins its
 * neighbours in the rota — the day of the old portion before it in the
 * muṣḥaf, or after it — rather than starting a day of its own a cycle
 * from whenever it happened to recover.
 */
export function reviewPortion(
  state: HifzState,
  id: string,
  grade: HifzGrade,
  today: string,
  now: number,
  missed?: readonly number[],
): HifzState {
  const cap = capOf(state);
  const p = state.portions.find(x => x.id === id);
  if (!p) return state;
  let next = scheduleAfter(p, grade, today, cap, now);
  if (missed) {
    const mine = missed.filter(i => i >= p.start && i <= p.end).slice(0, MISSED_KEPT);
    const { missed: _old, ...rest } = next;
    next = mine.length > 0 ? { ...rest, missed: mine } : rest;
  }
  // An old portion recited a day or two before its day — practised the
  // evening before, and counted — keeps its day in the rota: due a cycle
  // from when it WAS due, with its neighbours, not a cycle from tonight.
  const early = daysBetween(today, p.due);
  if (next.interval >= cap && p.interval >= cap && early > 0 && early <= 2) {
    next = { ...next, due: addDays(p.due, cap) };
  }
  if (next.interval >= cap && p.interval < cap) {
    // Its neighbour's day, this cycle — or, when that is upon us, the next:
    // a page just recited is not recited again the day after.
    const near = (q: HifzPortion | undefined) => {
      if (!q) return null;
      let d = daysBetween(today, q.due);
      if (d < 3) d += cap;
      return d <= cap + 2 ? addDays(today, d) : null;
    };
    const isOld = (q: HifzPortion) => q.id !== id && strandOf(q, cap) === 'old';
    const due =
      near(state.portions.find(q => isOld(q) && q.end + 1 === p.start)) ??
      near(state.portions.find(q => isOld(q) && q.start === p.end + 1));
    if (due) next = { ...next, due };
  }
  return { ...state, portions: state.portions.map(x => (x.id === id ? next : x)) };
}

/**
 * A new cycle length. Nothing waits longer than it, so what was on a
 * longer interval comes down to it; and the old stock is laid over the
 * new cycle in order — not "all of it due today", which is what a shorter
 * cycle used to do to a reader.
 */
export function setCap(state: HifzState, cap: HifzCap, today: string, now: number): HifzState {
  const next = Math.max(HIFZ_MIN_CAP, Math.min(HIFZ_MAX_CAP, Math.round(cap)));
  const was = capOf(state);
  const portions = state.portions.map(p => {
    // The old strand follows the cycle either way; the rest only comes down.
    const interval = p.interval >= was ? next : Math.min(p.interval, next);
    return interval === p.interval ? p : laid({ ...p, interval }, now);
  });
  return relayOld({ ...state, cap: next, prefsUpdatedAt: now, portions }, today, now);
}

/** The day's amount in pages; `null` hands it back to the app (`autoBudget`). */
export function setBudget(state: HifzState, budget: number | null, now: number): HifzState {
  const { budget: _was, ...rest } = state;
  if (budget == null) return { ...rest, prefsUpdatedAt: now };
  return { ...rest, budget: Math.max(0.5, Math.min(HIFZ_MAX_BUDGET, Math.round(budget * 2) / 2)), prefsUpdatedAt: now };
}

/** The weekdays recited on (`null`: every day); the old stock is laid over them. */
export function setDays(state: HifzState, days: readonly number[] | null, today: string, now: number): HifzState {
  const { days: _was, ...rest } = state;
  const clean = days ? [...new Set(days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b) : [];
  const next: HifzState =
    clean.length === 0 || clean.length === 7 ? { ...rest, prefsUpdatedAt: now } : { ...rest, days: clean, prefsUpdatedAt: now };
  return relayOld(next, today, now);
}

/** Start the cycle again from tomorrow, in order: for a reader far behind, or back after a long while. */
export function restartCycle(state: HifzState, today: string, now: number): HifzState {
  const cap = capOf(state);
  const fresh = new Set(state.portions.filter(p => strandOf(p, cap) === 'old').map(p => p.id));
  return relayOld(state, today, now, fresh);
}

/** The reader has been told the stock is in the muṣḥaf's order now. */
export function ackLaid(state: HifzState): HifzState {
  return state.laid === 1 ? { ...state, laid: 2 } : state;
}

/**
 * The week ahead: the pages each of the next `days` days will ask for,
 * today first (today is what is still to recite, overdue included).
 */
export function weekAhead(state: HifzState, today: string, days = 7): Array<{ day: string; pages: number }> {
  const out: Array<{ day: string; pages: number }> = [];
  for (let d = 0; d < days; d++) {
    const day = addDays(today, d);
    const pages = state.pausedAt
      ? 0
      : state.portions.filter(p => (d === 0 ? p.due <= day : p.due === day)).reduce((n, p) => n + portionPages(p), 0);
    out.push({ day, pages });
  }
  return out;
}

/** Pause revision from `today` (`pausedAt`). */
export function pauseHifz(state: HifzState, today: string, now: number): HifzState {
  return state.pausedAt ? state : { ...state, pausedAt: today, prefsUpdatedAt: now };
}

/** Resume: every date moves on by the days away, so nothing is behind for having been paused. */
export function resumeHifz(state: HifzState, today: string, now: number): HifzState {
  if (!state.pausedAt) return state;
  const away = Math.max(0, daysBetween(state.pausedAt, today));
  const { pausedAt: _was, ...rest } = state;
  return {
    ...rest,
    prefsUpdatedAt: now,
    portions: away === 0 ? state.portions : state.portions.map(p => laid({ ...p, due: addDays(p.due, away) }, now)),
  };
}

/**
 * Send portions back down the ladder, by the reader's own word rather
 * than a grade: `recent` — "it has weakened", a week's interval, due
 * tomorrow; `new` — "I have forgotten it", daily again. Their history
 * stays.
 */
export function demotePortions(
  state: HifzState,
  ids: readonly string[],
  to: 'recent' | 'new',
  today: string,
  now: number,
): HifzState {
  const cap = capOf(state);
  const steps = intervalSteps(cap);
  const interval = to === 'new' ? 1 : steps[Math.max(0, Math.min(steps.length - 2, 2))] ?? 1;
  const set = new Set(ids);
  return {
    ...state,
    portions: state.portions.map(p => (set.has(p.id) ? { ...p, interval, due: addDays(today, 1), updatedAt: now } : p)),
  };
}

/**
 * REBUILD: for a reader back after a long while who no longer holds the
 * stock as they did. It is laid out in order from tomorrow, a share a
 * day, as a restart is — but one step below the cycle, so each share is
 * recited, and only what goes well returns to the long cycle; what does
 * not comes back sooner. The stock is re-earned in order rather than
 * faced at once.
 */
export function rebuildStock(state: HifzState, today: string, now: number): HifzState {
  const cap = capOf(state);
  const steps = intervalSteps(cap);
  const below = steps[Math.max(0, steps.length - 2)] ?? 1;
  const laid = restartCycle(state, today, now);
  return {
    ...laid,
    portions: laid.portions.map(p => (strandOf(p, cap) === 'old' ? { ...p, interval: below, updatedAt: now } : p)),
  };
}

/** Pages due and not recited that were due before `today`: how far behind the reader is. */
export function hifzBehind(state: HifzState, today: string): number {
  if (state.pausedAt) return 0;
  return state.portions.filter(p => overdueBy(p, today) > 0).reduce((n, p) => n + portionPages(p), 0);
}

/** The stock: how many ayahs, and how many whole surahs. */
export function hifzStock(state: HifzState): { ayahs: number; surahs: number } {
  const ayahs = state.portions.reduce((n, p) => n + (p.end - p.start + 1), 0);
  let surahs = 0;
  for (let s = 1; s <= 114; s++) if (surahMemorised(state, s)) surahs++;
  return { ayahs, surahs };
}

// ── Storage and sync ─────────────────────────────────────────────────

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function coercePortion(v: unknown): HifzPortion | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id) return null;
  const start = r.start, end = r.end;
  if (typeof start !== 'number' || typeof end !== 'number' || !Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start < 1 || end < start || end > TOTAL_AYAHS) return null;
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  const memorisedAt = num(r.memorisedAt, 0);
  const updatedAt = num(r.updatedAt, memorisedAt);
  const interval = Math.max(1, Math.min(HIFZ_MAX_CAP, Math.round(num(r.interval, 1))));
  const due = typeof r.due === 'string' && DAY_RE.test(r.due) ? r.due : dayOf(memorisedAt || 0);
  const reviews: HifzReview[] = [];
  if (Array.isArray(r.reviews)) {
    for (const x of r.reviews) {
      const rv = x as Record<string, unknown>;
      if (!rv || typeof rv !== 'object') continue;
      if (typeof rv.at !== 'number' || !Number.isFinite(rv.at)) continue;
      if (rv.grade !== 'again' && rv.grade !== 'fine' && rv.grade !== 'fluent') continue;
      reviews.push({ at: rv.at, grade: rv.grade });
    }
  }
  const missed = Array.isArray(r.missed)
    ? r.missed.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= start && x <= end).slice(0, MISSED_KEPT)
    : [];
  return {
    id: r.id,
    start,
    end,
    memorisedAt,
    updatedAt,
    interval,
    due,
    reviews: reviews.slice(-REVIEWS_KEPT),
    ...(missed.length > 0 ? { missed } : {}),
    ...(typeof r.laidAt === 'number' && Number.isFinite(r.laidAt) && r.laidAt > updatedAt ? { laidAt: r.laidAt } : {}),
  };
}

/** A blob's Hifz, or null when it holds none; shapes it cannot read are dropped. */
export function coerceHifz(raw: unknown): HifzState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const portions = (Array.isArray(r.portions) ? r.portions : []).map(coercePortion).filter((p): p is HifzPortion => p !== null);
  const removedRaw = mergeRemovals(
    (Array.isArray(r.removed) ? r.removed : [])
      .filter((x): x is Removal => !!x && typeof x === 'object' && typeof (x as Removal).id === 'string' && typeof (x as Removal).at === 'number')
      .map(x => ({ id: x.id, at: x.at })),
    [],
  );
  const scaled = pageScaled(portions, removedRaw);
  const live = scaled.portions;
  const removed = scaled.removed;
  const cap =
    typeof r.cap === 'number' && Number.isInteger(r.cap) && r.cap >= HIFZ_MIN_CAP && r.cap <= HIFZ_MAX_CAP ? r.cap : undefined;
  const laid = r.laid === 1 || r.laid === 2 ? r.laid : undefined;
  const pausedAt = typeof r.pausedAt === 'string' && DAY_RE.test(r.pausedAt) ? r.pausedAt : undefined;
  const rev = r.rev === HIFZ_REV ? HIFZ_REV : undefined;
  const dayList = Array.isArray(r.days)
    ? [...new Set(r.days.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
    : [];
  const days = dayList.length > 0 && dayList.length < 7 ? dayList : undefined;
  const budget =
    typeof r.budget === 'number' && Number.isFinite(r.budget)
      ? Math.max(0.5, Math.min(HIFZ_MAX_BUDGET, Math.round(r.budget * 2) / 2))
      : undefined;
  const prefsUpdatedAt = typeof r.prefsUpdatedAt === 'number' && r.prefsUpdatedAt > 0 ? r.prefsUpdatedAt : undefined;
  if (live.length === 0 && removed.length === 0 && cap === undefined && budget === undefined && laid === undefined && days === undefined && pausedAt === undefined) return null;
  return {
    portions: live,
    ...(removed.length > 0 ? { removed } : {}),
    ...(cap !== undefined ? { cap } : {}),
    ...(budget !== undefined ? { budget } : {}),
    ...(days !== undefined ? { days } : {}),
    ...(pausedAt !== undefined ? { pausedAt } : {}),
    ...(laid !== undefined ? { laid } : {}),
    ...(prefsUpdatedAt !== undefined ? { prefsUpdatedAt } : {}),
    ...(rev !== undefined ? { rev } : {}),
  };
}

/**
 * Two devices' Hifz as one: a portion's newest copy wins by id (ties keep
 * the local), a removal beats a copy older than it, and the preferences
 * follow their stamp. `mergeHifz(a, a)` is `a`, and the result is the same
 * whichever side is local when no stamps tie.
 */
export function mergeHifz(local: HifzState | undefined, incoming: HifzState | undefined): HifzState | undefined {
  if (!local) return incoming;
  if (!incoming) return local;
  // A tie keeps the local copy — unless only the incoming one was written
  // by a build that knows everything this one does: then it is the fuller
  // of two copies of the same moment (the other has been through an older
  // build, which drops what it does not know).
  const theirsFuller = incoming.rev === HIFZ_REV && local.rev !== HIFZ_REV;
  const byId = new Map(local.portions.map(p => [p.id, p]));
  for (const p of incoming.portions) {
    const mine = byId.get(p.id);
    if (!mine || p.updatedAt > mine.updatedAt) {
      byId.set(p.id, p);
      continue;
    }
    if (p.updatedAt < mine.updatedAt) continue;
    // The same portion as the reader left it, on both: the copy whose
    // schedule the app moved last is the schedule (`HifzPortion.laidAt`).
    const theirs = p.laidAt ?? 0;
    const ours = mine.laidAt ?? 0;
    if (theirs > ours || (theirs === ours && theirsFuller)) byId.set(p.id, p);
  }
  const scaled = pageScaled([...byId.values()], mergeRemovals(local.removed ?? [], incoming.removed ?? []));
  const removed = scaled.removed;
  // A build before the 10- and 20-day cycles schedules to 30 days whatever
  // the cycle is: what it recited comes back within the cycle here.
  const theirsNewer =
    (incoming.prefsUpdatedAt ?? 0) > (local.prefsUpdatedAt ?? 0) ||
    (theirsFuller && (incoming.prefsUpdatedAt ?? 0) === (local.prefsUpdatedAt ?? 0));
  const cycle = (theirsNewer ? incoming.cap : local.cap) ?? HIFZ_DEFAULT_CAP;
  const portions = scaled.portions.map(p => (p.interval > cycle ? { ...p, interval: cycle } : p));
  const prefs = theirsNewer ? incoming : local;
  /**
   * `days` and `pausedAt` from a copy that could have written them. A
   * build before them rebuilds the preferences from the fields it knows,
   * so a cycle changed on such a device arrives newer and WITHOUT them —
   * which used to read as "every day" and "not paused": a pause ended in
   * silence, with everything behind. When the newer side lacks the mark
   * (`rev`) and the other has it, the two fields are the other side's.
   */
  const other = theirsNewer ? local : incoming;
  const knows = prefs.rev === HIFZ_REV || other.rev !== HIFZ_REV ? prefs : other;
  const rev = local.rev === HIFZ_REV || incoming.rev === HIFZ_REV ? HIFZ_REV : undefined;
  const prefsUpdatedAt = Math.max(local.prefsUpdatedAt ?? 0, incoming.prefsUpdatedAt ?? 0);
  return {
    portions,
    ...(removed.length > 0 ? { removed } : {}),
    ...(prefs.cap !== undefined ? { cap: prefs.cap } : {}),
    ...(prefs.budget !== undefined ? { budget: prefs.budget } : {}),
    ...(knows.days !== undefined ? { days: knows.days } : {}),
    ...(knows.pausedAt !== undefined ? { pausedAt: knows.pausedAt } : {}),
    // Laid out once is laid out, and told once is told: the further of the two.
    ...(Math.max(local.laid ?? 0, incoming.laid ?? 0) >= 1 ? { laid: Math.max(local.laid ?? 0, incoming.laid ?? 0) } : {}),
    ...(prefsUpdatedAt > 0 ? { prefsUpdatedAt } : {}),
    ...(rev !== undefined ? { rev } : {}),
  };
}
