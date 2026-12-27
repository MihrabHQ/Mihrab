/**
 * WHICH HIJRI CALENDAR, and by how many days to move it.
 *
 * Until this existed the app had one Hijri calendar, the arithmetic
 * (tabular) one in `convert.ts`. It is a good average and it is nobody's
 * announcement. In Indonesia the three that matter differ by a day more
 * often than not at the months people fast and celebrate: Ramadan 1447
 * began on 18 February 2026 for Muhammadiyah and on the 19th for the
 * government and NU, and Eid al-Fitr on 20 and 21 March. Asked for by
 * email (2026-10-08).
 *
 *   'tabular'  The arithmetic calendar — the app's default, unchanged.
 *   'mabims'   Indonesia, government (Kemenag) and NU: MABIMS 3° / 6.4°.
 *   'khgt'     Indonesia, Muhammadiyah: the Global Hijri Calendar, 5° / 8°.
 *
 * The two Indonesian ones are tables (`data/monthStarts.json`), worked out
 * in advance from the moon's position by `tools/hijri-calendars` and checked
 * against every date each body has announced since adopting its rule.
 * Before a table begins and after it ends, the tabular calendar answers.
 *
 * The adjustment is for everyone else: a local announcement a day either
 * side of whichever calendar is chosen. +1 shows tomorrow's Hijri date.
 *
 * Module state, not React state: the conversion is called from places that
 * have no React around them (notification scheduling, the widget payload),
 * and every one of them should agree. `storage.ts` sets it whenever
 * settings are loaded or saved; components that print a Hijri date list
 * `useHijriCalendarVersion()` among their dependencies.
 */
import data from './data/monthStarts.json';
import { FEED_ID, feedAnnouncementsOf, hijriFeed, replaceHijriFeed, settleHijriStarts, type FeedCalendar, type HijriFeed } from './feedCalendars';
import bundledOverrides from '../../data/hijri/v1/overrides.json';
import { isRealDay, parseOverrides } from './overridesFile';
import type { UserMonthStart } from './userMonthStarts';
import type { AuthorityId } from './authorities';
import { announcedRowsFor, type AnnouncedStart, type Announcement } from './announcementsFile';
import { effectiveMonthStarts, type MonthStartRow } from './effectiveMonthStarts';
import { sure } from '../utils/sure';

/**
 * 'tabular', 'mabims' and 'khgt' are the app's own; any other is an
 * authority's, from mihrab-methods' feed (`feedCalendars.ts`): its printed
 * month starts laid over the MABIMS or KHGT table, as the feed says, for the
 * months it has not printed yet (December 2026, #172). The overlay moves a
 * month by at most two days.
 */
export type HijriCalendarId = 'tabular' | 'mabims' | 'khgt' | (string & {});

/** The app's own calendars. */
export const HIJRI_CALENDAR_IDS: readonly HijriCalendarId[] = ['tabular', 'mabims', 'khgt'];
/** The adjustment's range, in days. */
export const HIJRI_ADJUST_MIN = -2;
export const HIJRI_ADJUST_MAX = 2;

let active: HijriCalendarId = 'tabular';
let adjust = 0;
let version = 0;
const listeners = new Set<() => void>();

/**
 * A stored calendar: one of the app's own, or an id the feed may name —
 * kept even when the feed in hand does not have it yet, and read as the
 * arithmetic calendar until it does (`monthTable`).
 */
export function coerceHijriCalendarId(value: unknown): HijriCalendarId {
  if (HIJRI_CALENDAR_IDS.includes(value as HijriCalendarId)) return value as HijriCalendarId;
  return typeof value === 'string' && FEED_ID.test(value) && value !== 'auto' ? value : 'tabular';
}

export function coerceHijriAdjust(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(HIJRI_ADJUST_MAX, Math.max(HIJRI_ADJUST_MIN, Math.round(value)));
}

/** Make this the calendar every Hijri date is read in. */
export function setHijriCalendar(id: unknown, adjustDays: unknown): void {
  const nextId = coerceHijriCalendarId(id);
  const nextAdjust = coerceHijriAdjust(adjustDays);
  if (nextId === active && nextAdjust === adjust) return;
  active = nextId;
  adjust = nextAdjust;
  // The user's month starts are placed in a table by the adjustment
  // (`hijriUserStartEntries`), so every table built under the old one is
  // stale.
  for (const k of Object.keys(tables) as HijriCalendarId[]) delete tables[k];
  version += 1;
  listeners.forEach(l => l());
}

export function activeHijriCalendar(): { id: HijriCalendarId; adjustDays: number } {
  return { id: active, adjustDays: adjust };
}

export function hijriCalendarVersion(): number {
  return version;
}

export function subscribeHijriCalendar(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ── The tables ───────────────────────────────────────────────────────────

type RawTable = { year: number; month: number; start: string; lengths: string };

export type MonthTable = {
  /** Julian Day Number of the first day of each month; one more than months. */
  starts: number[];
  year: number;
  month: number;
};

/** JDN of a proleptic Gregorian date. */
export function julianDay(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

/**
 * The bundled table, decoded — or null when it is not exactly what the
 * build writes (a start date, a month 1–12, lengths of only '9' and '0'),
 * in which case the arithmetic calendar answers rather than a guess.
 */
export function expand(raw: RawTable | undefined): MonthTable | null {
  if (
    !raw ||
    !Number.isInteger(raw.year) ||
    !Number.isInteger(raw.month) ||
    raw.month < 1 ||
    raw.month > 12 ||
    typeof raw.lengths !== 'string' ||
    !/^[90]+$/.test(raw.lengths)
  ) {
    return null;
  }
  const start = ymdToJd(raw.start);
  if (start == null) return null;
  const starts = [start];
  for (const ch of raw.lengths) {
    starts.push(monthStart(starts, starts.length - 1) + (ch === '9' ? 29 : 30));
  }
  return { starts, year: raw.year, month: raw.month };
}

/** The day (a Julian day number) month `i` of a table begins on. */
const monthStart = (starts: readonly number[], i: number): number => sure(starts[i], `month ${i} of the calendar`);

const tables: Partial<Record<HijriCalendarId, MonthTable>> = {};
/** The same tables before the user's own month starts are settled into them. */
const baseTables: Partial<Record<HijriCalendarId, MonthTable>> = {};

// ── Announced corrections ────────────────────────────────────────────────

/**
 * A month start as announced, replacing the table's: Kemenag's sidang isbat
 * can overrule the MABIMS prediction, and this is how the app hears about
 * it without a release. See `overrides.ts` (fetching) and
 * data/hijri/v1/overrides.json (the file).
 */
export type MonthStartOverride = { year: number; month: number; start: string };

/** How far an announcement may move a month from the table's date. */
export const MAX_OVERRIDE_SHIFT_DAYS = 2;

// The copy bundled with this build, from the first conversion on.
const bundled = parseOverrides(bundledOverrides);
let overrides: Partial<Record<HijriCalendarId, MonthStartOverride[]>> = bundled
  ? { mabims: bundled.mabims, khgt: bundled.khgt }
  : {};
let overridesUpdated = bundled?.updated ?? '';

/** The `updated` date of the corrections in force ('' for none). */
export function hijriOverridesUpdated(): string {
  return overridesUpdated;
}

/** Replace the announced corrections; every table is rebuilt with them. */
export function setHijriOverrides(
  next: Partial<Record<HijriCalendarId, MonthStartOverride[]>>,
  updated = '',
): void {
  overrides = next;
  overridesUpdated = updated;
  for (const k of Object.keys(tables) as HijriCalendarId[]) delete tables[k];
  for (const k of Object.keys(baseTables) as HijriCalendarId[]) delete baseTables[k];
  // Indonesia's announcements are the `mabims` list: they may have moved.
  settleEffectiveStarts();
  version += 1;
  listeners.forEach(l => l());
}

/** Make this feed of the authorities' calendars the one in force; every table is rebuilt with it. */
export function setHijriFeed(next: HijriFeed): void {
  replaceHijriFeed(next);
  for (const k of Object.keys(tables) as HijriCalendarId[]) delete tables[k];
  for (const k of Object.keys(baseTables) as HijriCalendarId[]) delete baseTables[k];
  // Morocco's and Saudi Arabia's Ramadan and Shawwal are in it: the
  // announcements in force may have moved.
  settleEffectiveStarts();
  version += 1;
  listeners.forEach(l => l());
}

function ymdToJd(ymd: unknown): number | null {
  if (typeof ymd !== 'string' || !isRealDay(ymd)) return null;
  const [y = NaN, m = NaN, d = NaN] = ymd.split('-').map(Number);
  return julianDay(y, m, d);
}

/**
 * Put announced starts into a table. A month is 29 or 30 days, so:
 *   • an announcement more than two days from the table's own date is a
 *     mistake in the file (the wrong month or year), not an announcement,
 *     and is skipped;
 *   • an announcement that would make the month BEFORE it shorter than 29
 *     or longer than 30 days cannot be right for this table and is skipped;
 *   • the months AFTER it are moved, as little as possible, until each is
 *     29 or 30 days again — Ramadan announced a day late ends a day late
 *     unless Syawal is announced too.
 */
export function applyOverrides(table: MonthTable, list: readonly MonthStartOverride[]): MonthTable {
  const starts = table.starts.slice();
  const sorted = [...list].sort((a, b) => a.year - b.year || a.month - b.month);
  for (const o of sorted) {
    const i = (o.year - table.year) * 12 + (o.month - table.month);
    const jd = ymdToJd(o.start);
    if (jd == null || i <= 0 || i >= starts.length) continue;
    if (Math.abs(jd - monthStart(table.starts, i)) > MAX_OVERRIDE_SHIFT_DAYS) continue;
    const before = jd - monthStart(starts, i - 1);
    if (before < 29 || before > 30) continue;
    starts[i] = jd;
    for (let k = i + 1; k < starts.length; k++) {
      const before = monthStart(starts, k - 1);
      const len = monthStart(starts, k) - before;
      if (len < 29) starts[k] = before + 29;
      else if (len > 30) starts[k] = before + 30;
      else break;
    }
  }
  return { ...table, starts };
}

/**
 * An authority's calendar: the rule's table with every month the authority
 * printed laid in exactly, and the feed's own predictions where nothing is
 * printed (`settleHijriStarts`, the library's). Unlike an announcement over
 * Indonesia's table (`applyOverrides`), a printed month is never skipped
 * for the predicted month before it: that one moves instead.
 */
function layFeedCalendar(table: MonthTable, calendar: FeedCalendar): MonthTable {
  const index = (list: FeedCalendar['months']) => {
    const out = new Map<number, number>();
    for (const m of list) {
      const jd = ymdToJd(m.start);
      if (jd != null) out.set((m.year - table.year) * 12 + (m.month - table.month), jd);
    }
    return out;
  };
  return { ...table, starts: settleHijriStarts(table.starts, index(calendar.months), index(calendar.predicted)) };
}

export function monthTable(id: HijriCalendarId): MonthTable | null {
  if (id === 'tabular') return null;
  if (!tables[id]) {
    const base = baseMonthTable(id);
    if (!base) return null;
    // The server's announcements first, then the user's own answers over
    // them: what the user was told where they live is the last word.
    tables[id] = settleUserStarts(base, hijriUserStartEntries());
  }
  return tables[id] ?? null;
}

/**
 * The calendar's own table, with the server's announcements and WITHOUT
 * the user's answers — for the one reader that must not follow them
 * (`calendarGregorianToHijri`).
 */
export function baseMonthTable(id: HijriCalendarId): MonthTable | null {
  if (id === 'tabular') return null;
  if (!baseTables[id]) {
    const raw = data as unknown as Record<string, RawTable | undefined>;
    // The app's own (mabims, khgt) with the announced corrections; or an
    // authority's calendar: the feed's months over the table it names. An id
    // neither has is no calendar, and the arithmetic one answers.
    const fromFeed = hijriFeed().calendars[id];
    const own = raw[id];
    if (!own && !fromFeed) return null;
    const from = own ?? (fromFeed && raw[fromFeed.before]);
    const table = from ? expand(from) : null;
    if (!table) return null;
    baseTables[id] = own || !fromFeed ? applyOverrides(table, overrides[id] ?? []) : layFeedCalendar(table, fromFeed);
  }
  return baseTables[id] ?? null;
}

// ── The user's own month starts ──────────────────────────────────────────

/**
 * Ramadan and Shawwal as the user confirmed them (`userMonthStarts.ts`),
 * set from settings like the calendar itself. Empty for everyone who has
 * never answered, and then every conversion takes exactly the path it took
 * before this existed.
 */
let ownStarts: readonly UserMonthStart[] = [];

/**
 * …and, beside them, the announcements of the authority the user follows
 * (docs/ramadan-excused-plan.md §4.10): the downloaded file's entries and
 * the authority in force, set from `hijri/announcements.ts`. The rows in
 * force are both merged (`effectiveMonthStarts`, D16) — what every table and
 * every Ramadan reader below uses.
 */
let announcementList: readonly Announcement[] = [];
let announcementAuthority: AuthorityId | null = null;
let announcedStarts: readonly AnnouncedStart[] = [];
let userStarts: readonly MonthStartRow[] = [];

/**
 * Recompute the rows in force; true when they changed (the caller rebuilds
 * the tables and wakes the listeners).
 */
/**
 * An authority's announced months from the feed: those of the calendar that
 * says it gives that authority's announcements — only one by sighting can
 * (`feedReader.ts`), whose every month is an announcement. Morocco's does.
 * Not Saudi Arabia's: Umm al-Qura is calculated ahead, and the kingdom's
 * Ramadan and Eid are announced by sighting and can differ from it; those
 * stay entered by hand (announcements.json). Which calendar announces for
 * whom is the feed's to say, so another can without an update.
 */
function printedAnnouncements(authority: AuthorityId | null): readonly MonthStartOverride[] {
  return authority ? feedAnnouncementsOf(authority) : [];
}

function settleEffectiveStarts(): boolean {
  announcedStarts = announcedRowsFor(
    announcementAuthority,
    announcementList,
    overrides.mabims ?? [],
    printedAnnouncements(announcementAuthority),
  );
  const next = effectiveMonthStarts(ownStarts, announcedStarts);
  // Settings are saved whole, so the setters are called with equal values on
  // every unrelated change; only a real change counts. `confirmed` and
  // `announcedBy` count: the Ramadan core and the screens read them.
  if (JSON.stringify(next) === JSON.stringify(userStarts)) return false;
  userStarts = next;
  for (const k of Object.keys(tables) as HijriCalendarId[]) delete tables[k];
  return true;
}

function settleAndNotify(): void {
  if (!settleEffectiveStarts()) return;
  version += 1;
  listeners.forEach(l => l());
}

/** Make these the user's month starts. Expects a coerced list. */
export function setHijriUserMonthStarts(list: readonly UserMonthStart[]): void {
  ownStarts = Array.isArray(list) ? list : [];
  settleAndNotify();
}

/** The downloaded announcements (all authorities); `announcements.ts` sets them. */
export function setHijriAnnouncements(list: readonly Announcement[]): void {
  announcementList = Array.isArray(list) ? list : [];
  settleAndNotify();
}

/** The authority whose announcements are followed, or null for none. */
export function setHijriAnnouncementAuthority(id: AuthorityId | null): void {
  if (id === announcementAuthority) return;
  announcementAuthority = id;
  // A change of authority is news even when no row moves (neither has
  // announced anything yet): Settings names whom Automatic follows.
  settleEffectiveStarts();
  version += 1;
  listeners.forEach(l => l());
}

export function hijriAnnouncementAuthority(): AuthorityId | null {
  return announcementAuthority;
}

/** The followed authority's announced months, whether or not they are in force. */
export function hijriAnnouncedStarts(): readonly AnnouncedStart[] {
  return announcedStarts;
}

/** The Ramadan and Shawwal in force: the user's answers and the announcements. */
export function hijriUserMonthStarts(): readonly MonthStartRow[] {
  return userStarts;
}

/**
 * The first day of a month as the authority of the calendar in force gave
 * it itself — printed in its calendar or announced — or null when the date
 * in the table is only a rule's prediction. What the Ramadan core takes for
 * an unanswered Eid (`ramadan/ramadanYear.ts`): a date the authority put
 * its name to, never a guess.
 *
 *   - an authority's calendar from the feed: its own `months`, not its
 *     `predicted` ones and not the rule's;
 *   - Muhammadiyah's (KHGT): the years it has published;
 *   - the arithmetic calendar and the MABIMS prediction: never.
 *
 * Null too when the date is adjusted by hand: the reader has said that the
 * calendar's day is not theirs.
 */
export function authorityMonthStart(year: number, month: number): string | null {
  if (adjust !== 0) return null;
  const own = hijriFeed().calendars[active];
  if (own) return own.months.find(m => m.year === year && m.month === month)?.start ?? null;
  if (active !== 'khgt') return null;
  const through = (data as unknown as { khgtOfficialThrough?: string }).khgtOfficialThrough;
  if (!through || `${year}-${String(month).padStart(2, '0')}` > through) return null;
  const table = baseMonthTable('khgt');
  const jd = table?.starts[(year - table.year) * 12 + (month - table.month)];
  return jd == null ? null : jdToYmd(jd);
}

/** A Julian Day Number as its civil date (2440588 is 1 January 1970). */
function jdToYmd(jd: number): string {
  return new Date((jd - 2440588) * 86_400_000).toISOString().slice(0, 10);
}

/** A user's month start as a table position: the JDN the lookup will ask for. */
export type UserStartEntry = { year: number; month: number; jd: number };

/**
 * The user's rows as table positions. `gregorianToHijri` looks a civil day
 * up at `jd + adjustDays`, so a confirmed civil date is placed there too:
 * it reads as day 1 whatever the adjustment is, and moving the adjustment
 * later does not move a month the user confirmed.
 */
export function hijriUserStartEntries(): UserStartEntry[] {
  const out: UserStartEntry[] = [];
  for (const r of userStarts) {
    const jd = ymdToJd(r.start);
    if (jd != null) out.push({ year: r.year, month: r.month, jd: jd + adjust });
  }
  return out;
}

/**
 * Put the user's month starts into a table, keeping every month 29 or 30
 * days.
 *
 * NOT `applyOverrides`, which only moves the months after an announcement.
 * The server's corrections can live with that; the user's answer cannot. In
 * the arithmetic calendar Sha'ban is always 29 days, so "Ramadan began
 * today", a day before the calendar's date, would make Sha'ban 28 days and
 * `applyOverrides` would drop the answer the user just gave. A Ramadan a
 * day early means Sha'ban began a day early too, where they live — so here
 * the months on both sides move, each as little as it can, until every
 * month is 29 or 30 days again.
 *
 * What is refused, as with the server's file:
 *   • a start more than `MAX_OVERRIDE_SHIFT_DAYS` from the table's own;
 *     (a Shawwal that ends the user's own Ramadan at 29 or 30 days is not
 *     held to this — see below);
 *   • a start that could only stand by moving one the user already gave
 *     (a Shawwal that would make the confirmed Ramadan 28 or 31 days), or
 *     the table's first or last edge, which hold it to the calendar beyond.
 */
export function settleUserStarts(
  table: MonthTable,
  entries: readonly UserStartEntry[],
): MonthTable {
  if (entries.length === 0) return table;
  let starts = table.starts.slice();
  const pinned = new Set<number>();
  const ordered = [...entries].sort((a, b) => a.year - b.year || a.month - b.month);
  for (const e of ordered) {
    const i = (e.year - table.year) * 12 + (e.month - table.month);
    if (i <= 0 || i >= starts.length - 1) continue;
    // Too far from the table's own date to be an answer about this month —
    // unless it closes a month the user already gave: a Shawwal 29 or 30
    // days after their own Ramadan is that Ramadan's end, however far the
    // pair has moved together. (Ramadan confirmed two days late, in a
    // table whose Ramadan is 29 days, and thirty days fasted: Shawwal is
    // three days from the table's, and was refused — the 30th day became
    // Eid and the answer was asked for again.)
    const afterOwn = pinned.has(i - 1) ? e.jd - monthStart(starts, i - 1) : 0;
    const closesOwnMonth = afterOwn === 29 || afterOwn === 30;
    if (!closesOwnMonth && Math.abs(e.jd - monthStart(table.starts, i)) > MAX_OVERRIDE_SHIFT_DAYS) continue;
    const trial = starts.slice();
    trial[i] = e.jd;
    let ok = true;
    // Backwards: the month before must still be 29 or 30 days.
    for (let k = i - 1; k >= 0 && ok; k--) {
      const after = monthStart(trial, k + 1);
      const len = after - monthStart(trial, k);
      if (len >= 29 && len <= 30) break;
      if (k === 0 || pinned.has(k)) ok = false;
      else trial[k] = after - (len < 29 ? 29 : 30);
    }
    // Forwards: and so must this one, and the ones after it.
    for (let k = i + 1; k < trial.length && ok; k++) {
      const before = monthStart(trial, k - 1);
      const len = monthStart(trial, k) - before;
      if (len >= 29 && len <= 30) break;
      if (k === trial.length - 1 || pinned.has(k)) ok = false;
      else trial[k] = before + (len < 29 ? 29 : 30);
    }
    if (!ok) continue;
    starts = trial;
    pinned.add(i);
  }
  return { ...table, starts };
}

/**
 * The Hijri date of the day `jd` in a table, or null when the table does not
 * cover it.
 */
export function fromTable(
  table: MonthTable,
  jd: number,
): { year: number; month: number; day: number } | null {
  const s = table.starts;
  const first = s[0];
  const end = s[s.length - 1];
  if (first === undefined || end === undefined || jd < first || jd >= end) return null;
  let lo = 0;
  let hi = s.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (monthStart(s, mid) <= jd) lo = mid;
    else hi = mid - 1;
  }
  const index = table.month - 1 + lo;
  return {
    year: table.year + Math.floor(index / 12),
    month: (index % 12) + 1,
    day: jd - monthStart(s, lo) + 1,
  };
}
