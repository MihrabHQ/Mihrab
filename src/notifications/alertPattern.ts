/**
 * ALERTS FOR DAYS THE APP HAS NOT MADE.
 *
 * The app makes its alerts two weeks or a month ahead (alertPlan.ts) and
 * leaves them with the native side. When those run out with the app still
 * closed, the native side can work out more days itself, for an authority
 * whose method it has (nativeDays.ts), and needs then to know what an alert
 * says. It is not told in words of its own: a day's alerts as they were made
 * here are turned into a PATTERN, with every time in them named by the
 * prayer it is — `{{ms:Fajr:0:0}}`, `{{clock:Dhuhr:0:0}}`, the next day's
 * Fajr `{{ms:Fajr:1:0}}` — and filled in with another day's times (AlertPattern.kt
 * and .swift do as `fill` does here).
 *
 * THE PATTERN IS PROVED BEFORE IT IS GIVEN. Filled in with the times of each
 * of the days made here it has to give back those days' alerts, all of them
 * and to the letter; else there is none, and the app is opened for more, as
 * it always was. So what a pattern cannot say — a night mark, an iqamah at a
 * fixed clock time, a pause for some days, one prayer silenced once — needs
 * no list of exceptions here.
 */
import { clockParts, joinClockParts } from '../utils/clockFormat';
import { ADHAN_ACTION_SNOOZE } from './adhanActionIds';
import { MAX_LINGER_MS } from './alertPlan';
import { SNOOZE_KEEP_MIN } from './snoozeWindow';
import { sure } from '../utils/sure';

export const EDGES = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
export type Edge = (typeof EDGES)[number];
/** A day's six instants (epoch ms), under its date `YYYY-MM-DD`. */
export type PatternDay = { date: string; at: Record<Edge, number> };

/** How a time of day is written: `clockFormat.ts`'s answer for this reader, as data. */
export type PatternClock = { h12: boolean; am: string; pm: string; prefix: boolean; gap: string; isolate: boolean };

/** One alert of a day: at `minutes` from `edge`, `notification` and `trigger` with the times named. */
export type AlertPattern = {
  edge: Edge; minutes: number; notification: object; trigger: object;
  /**
   * An alert with a snooze: until when it may be snoozed (the edge, and its
   * day), and how many of the lengths have to fit before that, at least and at
   * most, for the alert to be like this one. A day where they do not is not
   * made from the pattern, and nor is any after it.
   */
  snooze?: { to: [Edge, number]; least: number; most: number };
};
/** The snooze lengths and what each is called, shortest first (prayerAlertActions.ts). */
export type SnoozeLabels = ReadonlyArray<readonly [minutes: number, label: string]>;

type Made = { at: number; notification: object; trigger: object };
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

const MIN = 60_000;
/** Written by whoever registers the alert (alertCoverage.ts): never a part of what is compared. */
const COVERED = 'coveredUntil';

export function patternClock(hour12: boolean, locale: string): PatternClock {
  const am = clockParts(9, 0, true, locale);
  const pm = clockParts(21, 0, true, locale);
  return {
    h12: hour12, am: am.dayPeriod ?? 'AM', pm: pm.dayPeriod ?? 'PM',
    prefix: am.dayPeriodFirst, gap: am.gap ?? '', isolate: am.isolate === true,
  };
}

/** A time as the alerts write it, from the data alone — as the native side has to. */
export function writeClock(ms: number, c: PatternClock): string {
  const d = new Date(ms);
  const m = String(d.getMinutes()).padStart(2, '0');
  if (!c.h12) return `${String(d.getHours()).padStart(2, '0')}:${m}`;
  return joinClockParts({
    digits: `${d.getHours() % 12 || 12}:${m}`,
    dayPeriod: d.getHours() < 12 ? c.am : c.pm,
    dayPeriodFirst: c.prefix, gap: c.gap, ...(c.isolate ? { isolate: true } : null),
  });
}

/** An alert stays until the next one: a minute at least, and `MAX_LINGER_MS` at most. */
const stays = (ms: number): number => Math.max(MIN, Math.min(ms, MAX_LINGER_MS));

/** The snoozes that leave enough before the next edge (`snoozeMenu`). */
const fitting = (labels: SnoozeLabels, left: number): string[] => labels.filter(([m]) => m * MIN <= left - SNOOZE_KEEP_MIN * MIN).map(([, l]) => l);

/** What of a prayer's instant, on which day (0: the alert's own), and how many minutes from it. */
const TOKEN = /\{\{(ms|clock):(\w+):(\d):(-?\d+)\}\}|\{\{day:(\d)\}\}/g;

/** A pattern with the times of `days[i]` and the day after it. */
export function fill<T>(pattern: T, days: readonly PatternDay[], i: number, clock: PatternClock): T {
  const instant = (edge: string, day: number, minutes: number) => dayAt(days, i + day).at[edge as Edge] + minutes * MIN;
  const walk = (v: Json): Json => {
    if (typeof v === 'string') {
      return v.replace(TOKEN, (_, what: string | undefined, edge: string, day: string, minutes: string, date: string) => {
        if (!what) return dayAt(days, i + Number(date)).date;
        const ms = instant(edge, Number(day), Number(minutes));
        return what === 'ms' ? String(ms) : writeClock(ms, clock);
      });
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v.$ms)) return instant(...(v.$ms as [string, number, number]));
    if (Array.isArray(v.$until)) {
      const [edge, minutes, next, day] = v.$until as [string, number, string, number];
      return stays(instant(next, day, 0) - instant(edge, 0, minutes));
    }
    if (Array.isArray(v.$fits)) {
      const [edge, minutes, next, day, labels] = v.$fits as [string, number, string, number, [number, string][]];
      return fitting(labels, instant(next, day, 0) - instant(edge, 0, minutes));
    }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  };
  return walk(pattern as unknown as Json) as unknown as T;
}

/** The prayer an alert is counted from: the one its id names. */
const edgeOf = (m: Made): Edge | undefined => {
  const last = (m.notification as { id: string }).id.split('-').pop();
  return EDGES.find(e => e === last);
};


/** Every day a pattern is read against is in the list it was made from, or nothing is made (`patternOf`, `furtherAlerts.ts`). */
const dayAt = (days: readonly PatternDay[], i: number): PatternDay => sure(days[i], `day ${i} of the pattern`);

/** One alert of day `i`, its times named. `next`: the alert at a prayer's time that comes after it. */
function named(m: Made, edge: Edge, i: number, days: readonly PatternDay[], next: { edge: Edge; day: number } | null, clock: PatternClock, labels: SnoozeLabels): AlertPattern {
  const minutes = (m.at - dayAt(days, i).at[edge]) / MIN;
  // Its own instant first, its prayer's next, then what comes after it, the nearest first, and what came before: two
  // of them can be written alike, and an alert speaks of what is next (this morning's Fajr and tomorrow's, at 6:04 both).
  const known = [
    { of: `${edge}:0:${minutes}`, ms: m.at },
    { of: `${edge}:0:0`, ms: dayAt(days, i).at[edge] },
    ...[0, 1]
      .flatMap(day => EDGES.map(e => ({ of: `${e}:${day}:0`, ms: dayAt(days, i + day).at[e] })))
      .sort((a, b) => Number(a.ms < m.at) - Number(b.ms < m.at) || Math.abs(a.ms - m.at) - Math.abs(b.ms - m.at)),
  ];
  const text = (s: string): string => {
    let out = s;
    for (const k of known) out = out.split(String(k.ms)).join(`{{ms:${k.of}}}`);
    for (const k of known) {
      const t = writeClock(k.ms, clock).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(`(?<![\\d:])${t}(?![\\d:])`, 'g'), `{{clock:${k.of}}}`);
    }
    for (const day of [0, 1]) out = out.split(dayAt(days, i + day).date).join(`{{day:${day}}}`);
    return out;
  };
  // Where the prayer ends, and which snoozes that leaves.
  const ends = sure(known.slice(2).filter(k => k.ms > m.at).sort((a, b) => a.ms - b.ms)[0], 'what ends the prayer');
  const [endEdge = '', endDay] = ends.of.split(':');
  const fits = fitting(labels, ends.ms - m.at);
  let chosen = false;
  const walk = (v: Json | undefined, key?: string): Json => {
    if (key === 'choices' && Array.isArray(v) && fits.length > 0 && v.join('\n') === fits.join('\n')) {
      chosen = true;
      return { $fits: [edge, minutes, endEdge, Number(endDay), labels.map(l => [...l])] };
    }
    if (key === COVERED) return '0';
    if (typeof v === 'string') return text(v);
    if (v === m.at) return { $ms: [edge, 0, minutes] };
    if (key === 'timeoutAfter' && next && v === stays(dayAt(days, i + next.day).at[next.edge] - m.at)) return { $until: [edge, minutes, next.edge, next.day] };
    if (Array.isArray(v)) return v.map(x => walk(x));
    if (v == null || typeof v !== 'object') return v ?? null;
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, walk(x, k)]));
  };
  const notification = walk(m.notification as Json) as object;
  const snoozes = JSON.stringify(m.notification).includes(ADHAN_ACTION_SNOOZE);
  // The alarm screen's own buttons are drawn from the same lengths, and are not named one by one.
  const strict = !chosen || 'fullScreenAction' in ((m.notification as { android?: object }).android ?? {});
  return {
    edge, minutes, notification, trigger: walk(m.trigger as Json) as object,
    ...(snoozes ? { snooze: { to: [endEdge as Edge, Number(endDay)] as [Edge, number], least: strict ? fits.length : 1, most: strict ? fits.length : labels.length } } : null),
  };
}

const plain = (m: { notification: object; trigger: object }): string =>
  JSON.stringify([m.notification, m.trigger], (k, v: unknown) =>
    k === COVERED ? '0' : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );

/** One filled in: the alert of day `i`, or null where that day's is not like the pattern. */
export function alertOf(p: AlertPattern, days: readonly PatternDay[], i: number, clock: PatternClock, lengths: readonly number[]): Made | null {
  if (p.snooze) {
    const [edge, day] = p.snooze.to;
    const n = fitting(lengths.map(m => [m, '']), dayAt(days, i + day).at[edge] - dayAt(days, i).at[p.edge] - p.minutes * MIN).length;
    if (n < p.snooze.least || n > p.snooze.most) return null;
  }
  return { at: dayAt(days, i).at[p.edge] + p.minutes * MIN, ...fill({ notification: p.notification, trigger: p.trigger }, days, i, clock) };
}

/**
 * The pattern of a day's alerts, or null where one day is not like another.
 * `days`: the days made, the first left out (some of it has passed), the last
 * there only for its Fajr. `made`: every alert of them.
 */
export function patternOf(made: readonly Made[], days: readonly PatternDay[], clock: PatternClock, labels: SnoozeLabels): AlertPattern[] | null {
  if (days.length < 4) return null;
  const last = days.length - 2;
  const byDay: Made[][] = days.map(() => []);
  for (const m of made) {
    const edge = edgeOf(m);
    if (!edge) return null;
    // A day's own: within half a day of that prayer's time on it.
    const i = days.findIndex(d => Math.abs(m.at - d.at[edge]) < 12 * 60 * MIN);
    if (i < 0) continue;
    byDay[i]?.push(m);
  }
  const main = (i: number) => (byDay[i] ?? []).filter(m => /^pt-\d+-/.test((m.notification as { id: string }).id)).sort((a, b) => a.at - b.at);
  const nextOf = (m: Made): { edge: Edge; day: number } | null => {
    for (const day of [0, 1]) {
      const n = main(last + day).find(x => x.at > m.at);
      const edge = n && edgeOf(n);
      if (edge) return { edge, day };
    }
    return null;
  };
  const pattern = (byDay[last] ?? []).map(m => named(m, edgeOf(m)!, last, days, nextOf(m), clock, labels));
  if (pattern.length === 0) return null;
  for (let i = 1; i <= last; i++) {
    const want = (byDay[i] ?? []).map(plain).sort();
    const filled = pattern.map(p => alertOf(p, days, i, clock, labels.map(([m]) => m)));
    const got = filled.map(f => (f ? plain(f) : '')).sort();
    if (want.length !== got.length || want.some((w, k) => w !== got[k])) return null;
  }
  return pattern;
}
