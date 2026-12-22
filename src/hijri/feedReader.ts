// A copy of mihrab-methods' src/hijri.ts, made by scripts/sync-methods.js. Never edit it here.
/**
 * Reading hijri.json: the Hijri month starts the authorities print, as an
 * app takes them from the feed (docs/feed.md). This file is the reader
 * itself — the Mihrab app carries a copy of it — so what an installed app
 * accepts is what is tested here, and the feed check holds main to it.
 *
 * WRITTEN TO OUTLIVE THE FILE IT READS. An app in someone's pocket reads
 * whatever main serves for years, so the reader takes what it understands
 * and steps over what it does not:
 *   - a field it does not know is ignored;
 *   - a calendar it cannot honour (no English name, a month that is not a
 *     month, a rule to predict by that it has never heard of) is dropped
 *     alone, and the others are kept;
 *   - an optional part that does not hold (`predicted`, `countries`,
 *     `announces`) is left out, and the calendar kept;
 *   - only another `schema` number refuses the file: that number never
 *     changes. What would break this reader goes in a new file.
 * So the file may grow — new calendars, new fields, a better prediction —
 * and old apps keep reading it. It may not change what a field here means.
 *
 * No imports, on purpose: the copy in the app is this file.
 */

export type HijriMonth = { year: number; month: number; start: string };

/** The rules a month not printed yet is predicted by, in the tables an app carries. */
export type HijriRule = 'mabims' | 'khgt';

export type HijriCalendar = {
  /**
   * How the authority begins a month. 'sighting': announced the evening
   * before, so every month listed is an announcement. 'calculated': printed
   * ahead, and a sighting may still overrule it at Ramadan and the Eids —
   * its months are never announcements. A file that does not say is read
   * as calculated: the claim that needs proof is the other one.
   */
  basis: 'sighting' | 'calculated';
  /** The rule its unprinted months are predicted by, where `predicted` does not give them. */
  before: HijriRule;
  /** The Mihrab prayer sources whose readers follow it by default. */
  sources: readonly string[];
  /** The countries (ISO 3166 alpha-2) whose readers follow it by default, where no source's calendar does. */
  countries: readonly string[];
  /** The announcing authority (the app's two-letter id) whose Ramadan and Shawwal these months are; only a calendar by sighting has one. */
  announces: string | null;
  /** Its name by language; `en` always. */
  names: Readonly<Record<string, string>>;
  /** The first day of each month as the authority printed or announced it. */
  months: readonly HijriMonth[];
  /** Months it has not printed yet, as the feed predicts them: better than `before` where given, and never an announcement. */
  predicted: readonly HijriMonth[];
};

export type HijriFeed = { updated: string; calendars: Readonly<Record<string, HijriCalendar>> };

/** A calendar's id: what a setting may store. */
export const HIJRI_CALENDAR_ID = /^[a-z][a-z0-9]{1,19}$/;
/** Ids that are an app's own calendars or settings, which a feed calendar may not take. */
const RESERVED = new Set(['tabular', 'mabims', 'khgt', 'auto']);
const RULES: readonly string[] = ['mabims', 'khgt'];

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const UPDATED = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const isRealDay = (s: unknown): s is string =>
  typeof s === 'string' && YMD.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

function month(e: unknown): HijriMonth | null {
  const o = e as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return null;
  const { year, month: m, start } = o;
  if (!Number.isInteger(year) || (year as number) < 1400 || (year as number) > 1600) return null;
  if (!Number.isInteger(m) || (m as number) < 1 || (m as number) > 12) return null;
  if (!isRealDay(start)) return null;
  return { year: year as number, month: m as number, start };
}

/** A list of months, or null when anything in it is not one or a month is there twice. */
function months(v: unknown): HijriMonth[] | null {
  if (!Array.isArray(v)) return null;
  const list = v.map(month);
  if (list.some(m => !m)) return null;
  if (new Set((list as HijriMonth[]).map(m => m.year * 100 + m.month)).size !== list.length) return null;
  return list as HijriMonth[];
}

const strings = (v: unknown, re: RegExp): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && re.test(s)) : []);

/** The feed as this reader understands it, or null when it is not one. See the head of the file. */
export function parseHijriFeed(raw: unknown): HijriFeed | null {
  const f = raw as Record<string, unknown> | null;
  if (!f || typeof f !== 'object' || f.schema !== 1) return null;
  if (typeof f.updated !== 'string' || !UPDATED.test(f.updated)) return null;
  if (!f.calendars || typeof f.calendars !== 'object') return null;
  const calendars: Record<string, HijriCalendar> = {};
  for (const [id, c] of Object.entries(f.calendars as Record<string, unknown>)) {
    const o = c as Record<string, unknown> | null;
    if (!HIJRI_CALENDAR_ID.test(id) || RESERVED.has(id) || !o || typeof o !== 'object') continue;
    if (typeof o.before !== 'string' || !RULES.includes(o.before)) continue;
    const names = o.names as Record<string, unknown> | undefined;
    if (!names || typeof names !== 'object' || typeof names.en !== 'string' || !names.en) continue;
    const listed = months(o.months);
    if (!listed) continue;
    const basis = o.basis === 'sighting' ? 'sighting' : 'calculated';
    const keys = new Set(listed.map(m => m.year * 100 + m.month));
    calendars[id] = {
      basis,
      before: o.before as HijriRule,
      sources: strings(o.sources, /^[a-z_]+$/),
      countries: strings(o.countries, /^[A-Z]{2}$/),
      announces: basis === 'sighting' && typeof o.announces === 'string' && /^[a-z]{2}$/.test(o.announces) ? o.announces : null,
      names: Object.fromEntries(Object.entries(names).filter(([, v]) => typeof v === 'string' && v)) as Record<string, string>,
      months: listed,
      // a prediction never stands where the authority has printed the month
      predicted: (months(o.predicted) ?? []).filter(m => !keys.has(m.year * 100 + m.month)),
    };
  }
  return { updated: f.updated, calendars };
}

/** `updated` as a moment (a bare date is its midnight UTC). */
export function hijriUpdatedMs(updated: string): number {
  const ms = Date.parse(updated.length === 10 ? `${updated}T00:00:00Z` : updated);
  return Number.isNaN(ms) ? -Infinity : ms;
}

/** Is `next` to be taken over `have`? Only a strictly newer one: a stale copy from a cache must not undo an announcement. */
export function isNewerHijriFeed(next: HijriFeed, have: HijriFeed | null): boolean {
  return !have || !have.updated || hijriUpdatedMs(next.updated) > hijriUpdatedMs(have.updated);
}

/**
 * The calendar a reader follows by default: the one that names their prayer
 * source, else the one that names their country, else none (the app's own
 * default). A source's calendar comes first: someone on Diyanet's times
 * abroad follows Diyanet's calendar.
 */
export function hijriCalendarFor(feed: HijriFeed, reader: { source?: string | null; country?: string | null }): string | null {
  const entries = Object.entries(feed.calendars);
  if (reader.source) for (const [id, c] of entries) if (c.sources.includes(reader.source)) return id;
  const cc = reader.country?.toUpperCase();
  if (cc) for (const [id, c] of entries) if (c.countries.includes(cc)) return id;
  return null;
}

/** The calendar whose months are an authority's announcements (its Ramadan, its Shawwal), if the feed has one. */
export function hijriAnnouncementsOf(feed: HijriFeed, authority: string): readonly HijriMonth[] {
  for (const c of Object.values(feed.calendars)) if (c.basis === 'sighting' && c.announces === authority) return c.months;
  return [];
}

/** A calendar's name in a language ("sv", "sv-SE"), or its English one. */
export function hijriCalendarName(feed: HijriFeed, id: string, lang: string): string | null {
  const c = feed.calendars[id];
  if (!c) return null;
  return c.names[lang] ?? c.names[lang.split('-')[0]] ?? c.names.en;
}

/** How far a printed or predicted month may be from the rule's own date and still be taken (days). */
export const HIJRI_MAX_FROM_RULE = 4;

/**
 * A calendar's month starts as day numbers: the rule's table (`rule[i]`,
 * one a month, 29 or 30 days apart) with the authority's printed months laid
 * into it exactly (`fixed`, index → day) and the feed's predictions where
 * nothing is printed and they fit beside what is (`soft`), every month kept
 * 29 or 30 days long.
 *
 * A printed month is never moved and never skipped for its neighbours'
 * sake: the months around it that are only predicted move instead, as
 * little as possible — before it as well as after it. (Laying a month over
 * a table and skipping it when the predicted month before would come out
 * 28 or 31 days left that printed date unshown.) Only a day further than
 * HIJRI_MAX_FROM_RULE from the rule's is not a month start at all, and a
 * printed month that cannot follow the printed one before it by whole
 * months is left out; the feed's own check refuses both before any app
 * sees them.
 */
export function settleHijriStarts(
  rule: readonly number[],
  fixed: ReadonlyMap<number, number>,
  soft: ReadonlyMap<number, number> = new Map(),
): number[] {
  const n = rule.length;
  const near = (i: number, day: number) => Number.isInteger(i) && i >= 0 && i < n && Number.isInteger(day) && Math.abs(day - rule[i]) <= HIJRI_MAX_FROM_RULE;
  const guess = rule;
  // The printed months that hold together, in order; then the predictions
  // that fit between them. Each is whole months from its neighbours.
  const anchors: [number, number][] = [];
  const fits = (i: number, day: number) => {
    for (const [j, d] of anchors) {
      const k = Math.abs(i - j);
      const days = i > j ? day - d : d - day;
      if (k === 0 || days < 29 * k || days > 30 * k) return false;
    }
    return true;
  };
  for (const list of [fixed, soft]) {
    for (const [i, day] of [...list].sort((a, b) => a[0] - b[0])) if (near(i, day) && fits(i, day)) anchors.push([i, day]);
  }
  anchors.sort((a, b) => a[0] - b[0]);
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const out = guess.slice();
  if (anchors.length === 0) {
    for (let j = 1; j < n; j++) out[j] = clamp(guess[j], out[j - 1] + 29, out[j - 1] + 30);
    return out;
  }
  for (const [i, day] of anchors) out[i] = day;
  const [first] = anchors[0];
  for (let j = first - 1; j >= 0; j--) out[j] = clamp(guess[j], out[j + 1] - 30, out[j + 1] - 29);
  for (let a = 0; a < anchors.length; a++) {
    const from = anchors[a][0];
    const next = anchors[a + 1];
    const to = next ? next[0] : n;
    for (let j = from + 1; j < to; j++) {
      let lo = out[j - 1] + 29;
      let hi = out[j - 1] + 30;
      if (next) {
        lo = Math.max(lo, next[1] - 30 * (next[0] - j));
        hi = Math.min(hi, next[1] - 29 * (next[0] - j));
      }
      out[j] = clamp(guess[j], lo, hi);
    }
  }
  return out;
}
