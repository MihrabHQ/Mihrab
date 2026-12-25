/**
 * What the alerts' plan says of the days after its last (alertPlan.ts): the
 * place and method the native side may work them out with (nativeDays.ts), the
 * pattern of a day's alerts (alertPattern.ts), and the last days made here,
 * which the native method has to give again before it is believed.
 *
 * Null for nearly every reader: no authority is answered natively yet, and
 * where one is, days that are not alike have no pattern. The plan then ends
 * where it ends and the app is opened, or started, for more.
 */
import { asPosted, type Notification, type Trigger } from '../native/Alerts';
import { nativePlaceFor, NATIVE_DAYS, type NativePlace } from '../providers/nativeDays';
import { repeatsFrom } from '../providers/swedenCorrections';
import type { TimingsMap } from '../types/prayer';
import { ymdLocal } from './scheduling';
import { addDays, eventAt } from '../utils/prayerTimes';
import { EDGES, patternClock, patternOf, type AlertPattern, type Edge, type PatternClock, type PatternDay } from './alertPattern';
import { daysBeforeRamadanNotice } from './daysBeforeRamadanNotice';
import { SNOOZE_KEEP_MIN } from './snoozeWindow';
import { SNOOZE_PRESETS, snoozeLabels } from './prayerAlertActions';
import type { RamadanAlertSettings } from './ramadanAlerts';

export type FurtherAlerts = {
  place: NativePlace;
  clock: PatternClock;
  pattern: AlertPattern[];
  /** The snooze lengths there are, and what must be left after one, minutes. */
  snoozes: { lengths: number[]; keep: number };
  /** The last days made, for the native method to give again. */
  days: PatternDay[];
  /** The last day it may answer for: the correction list's, or the one before a Ramadan notice. Null: no end. */
  to: string | null;
};

/** How many of the days made the native method is held to. */
const PROOF_DAYS = 10;
/** How far ahead a Ramadan notice is looked for. */
const LOOK_DAYS = 45;

type Made = { at: number; notification: Notification; trigger: Trigger };

/** The days' six instants, or null where a day is not whole: a place with no Isha that night. */
export function patternDays(week: readonly TimingsMap[], base: Date): PatternDay[] | null {
  const out: PatternDay[] = [];
  for (const [i, timings] of week.entries()) {
    const day = addDays(base, i);
    const at = {} as Record<Edge, number>;
    for (const e of EDGES) {
      if (!/\d:\d\d/.test(timings[e] ?? '')) return null;
      at[e] = eventAt(e, timings, day).getTime();
    }
    out.push({ date: ymdLocal(day), at });
  }
  return out;
}

export async function furtherAlerts(p: {
  made: readonly Made[];
  /** Every day of the plan, whole, from `base`. */
  week: readonly TimingsMap[];
  base: Date;
  /** The first of them whose alerts are all in `made`. */
  from: number;
  source: Parameters<typeof nativePlaceFor>[0];
  hour12: boolean;
  locale: string;
  /** Where the app makes the days with a Ramadan notice in them itself: the reader's switches for those. */
  ramadan: RamadanAlertSettings | null;
}): Promise<FurtherAlerts | null> {
  if (!__DEV__ && NATIVE_DAYS.length === 0) return null;
  const days = patternDays(p.week.slice(Math.max(0, p.from - 1)), addDays(p.base, Math.max(0, p.from - 1)));
  if (!days) return null;
  const clock = patternClock(p.hour12, p.locale);
  const pattern = patternOf(p.made.map(m => ({ at: m.at, ...asPosted(m.notification, m.trigger) })), days, clock, snoozeLabels());
  if (!pattern) return null;
  const end = addDays(p.base, p.week.length - 1);
  const place = await nativePlaceFor(p.source, end);
  if (!place) return null;
  const ends: string[] = repeatsFrom(place.authority) ? [] : [place.corrections.to];
  if (p.ramadan) {
    // Only where the notices fall is asked: the times of the last day do for all of them.
    const like = Array.from({ length: LOOK_DAYS }, () => p.week[p.week.length - 1] ?? {});
    const free = daysBeforeRamadanNotice(p.ramadan, like, addDays(end, 1));
    ends.push(ymdLocal(addDays(end, free)));
  }
  return { place, clock, pattern, snoozes: { lengths: [...SNOOZE_PRESETS], keep: SNOOZE_KEEP_MIN }, days: days.slice(-PROOF_DAYS), to: ends.sort()[0] ?? null };
}
