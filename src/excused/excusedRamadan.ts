/**
 * THE LINK between excused periods and Ramadan's fasts
 * (docs/ramadan-excused-plan.md §4.7, T14). Pure.
 *
 * A period TOUCHES civil day D when it overlapped that day's fast, Fajr to
 * Maghrib: `from ≤ (D, Asr)` and (`to` is null or `to > (D, Fajr)`). A
 * period that begins at Maghrib, or ends at Fajr, leaves the day alone.
 *
 * While a period touches a Ramadan day, that day asks nothing about its
 * fast — no check on Today, no fast notice, no Suhoor notice. When a period
 * that touched Ramadan days is switched off, edited or added, the Log
 * offers those days, ticked, as fasts to make up: `missed: true,
 * via: 'excused'`. A day that already has an entry is listed unticked and
 * left alone unless it is ticked. Days it once added (`via: 'excused'`)
 * that no period touches any more are cleared; a row changed by hand (no
 * `via`) is never touched. Counted, never ruled on (D11).
 *
 * ONLY A PERIOD THAT EXCUSES THE FAST. In Ramadan a period may excuse the
 * prayer, the fast or both (`ExcusedScope`, asked once — `needsScope`). A
 * prayer-only period leaves every fast here as it was: asked about,
 * notified, never offered or cleared on its account.
 */
import { compareSlots, excusesFast, livePeriods, type ExcusedPeriod, type ExcusedStore } from './excused';
import { addSlotDays } from './excusedSlots';
import { findFastEntry, liveFasts, type FastEntry } from '../fasting/fasting';
import { ramadanDayOfDate } from '../ramadan/ramadanYear';
import type { RamadanOptions } from '../ramadan/ramadanSettings';

/** Does `period` overlap the fast of civil day `date`? */
export function touchesDay(period: ExcusedPeriod, date: string): boolean {
  if (period.deleted) return false;
  if (compareSlots(period.from, { date, prayer: 'Asr' }) > 0) return false;
  return period.to == null || compareSlots(period.to, { date, prayer: 'Fajr' }) > 0;
}

/** "Is the fast of `date` excused" — for the check, the notices. Nothing while the feature is off. */
export function fastExcusedFn(store: ExcusedStore): (date: string) => boolean {
  if (!store.enabled) return () => false;
  const live = livePeriods(store.periods).filter(excusesFast);
  if (live.length === 0) return () => false;
  return date => live.some(p => touchesDay(p, date));
}

/**
 * Is the fast of `date` greyed out on the Log — excused, and so not to be
 * logged until the period no longer covers it?
 *
 * ONLY ON A RAMADAN DAY. Outside Ramadan no fast is owed, so there is none
 * to be excused from: a voluntary fast stays loggable through any period.
 * In Ramadan the period's own answer decides (`ExcusedScope`):
 *   fasting only → the fast is locked, the prayers are logged as usual;
 *   prayer only  → the prayers are locked (`excusedFn`), the fast is logged;
 *   both, or not asked yet → both are locked.
 */
export function fastLocked(store: ExcusedStore, date: string, isRamadanDay: boolean): boolean {
  return isRamadanDay && fastExcusedFn(store)(date);
}

/** The civil days a period touches, up to `today` for one still on. Bounded at a year. */
function daysTouched(period: ExcusedPeriod, today: string): string[] {
  const out: string[] = [];
  const last = period.to ? period.to.date : today;
  let d = period.from.date;
  for (let i = 0; i < 400 && d <= last; i++, d = addSlotDays(d, 1)) {
    if (touchesDay(period, d)) out.push(d);
  }
  return out;
}

export type OfferedDay = {
  date: string;
  /** Ticked: no entry yet. An existing entry is shown unticked and left alone unless ticked. */
  ticked: boolean;
};

/**
 * The Ramadan days `period` touches, by the user's own month (`opts`), to
 * offer as fasts to make up. Days it already added are not offered again.
 * Empty: no sheet.
 */
export function ramadanDaysToOffer(
  period: ExcusedPeriod,
  fasts: readonly FastEntry[],
  opts: RamadanOptions,
  today: string,
): OfferedDay[] {
  if (period.deleted || !excusesFast(period)) return [];
  const live = liveFasts(fasts as FastEntry[]);
  const out: OfferedDay[] = [];
  for (const date of daysTouched(period, today)) {
    if (ramadanDayOfDate(date, opts, today) == null) continue;
    const entry = findFastEntry(live, date);
    if (entry?.via === 'excused') continue;
    out.push({ date, ticked: entry == null });
  }
  return out;
}

/**
 * Rows the link wrote that no live period touches any more — to clear.
 * Rows changed by hand (no `via`) are never in this list.
 */
export function excusedRowsToClear(store: ExcusedStore, fasts: readonly FastEntry[]): string[] {
  const live = livePeriods(store.periods).filter(excusesFast);
  return liveFasts(fasts as FastEntry[])
    .filter(f => f.via === 'excused' && !live.some(p => touchesDay(p, f.date)))
    .map(f => f.date);
}

/**
 * Whether the days are worth a sheet: at least one would be added as it
 * stands. Days that all have an entry already were logged by hand, and a
 * sheet of empty boxes after every edit is noise.
 */
export function worthOffering(days: readonly OfferedDay[]): boolean {
  return days.some(d => d.ticked);
}

/**
 * Does any prayer of `period` fall on a Ramadan day — by the user's own
 * month (`opts`), up to `today` for one still on? Its last prayer's day,
 * not the day its end falls on: a period that ends at Fajr ends the night
 * before. Bounded at a year, like `daysTouched`.
 */
export function periodInRamadan(period: ExcusedPeriod, opts: RamadanOptions, today: string): boolean {
  if (period.deleted) return false;
  const last = period.to ? (period.to.prayer === 'Fajr' ? addSlotDays(period.to.date, -1) : period.to.date) : today;
  let d = period.from.date;
  for (let i = 0; i < 400 && d <= last; i++, d = addSlotDays(d, 1)) {
    if (ramadanDayOfDate(d, opts, today) != null) return true;
  }
  return false;
}

/**
 * The Ramadan question is due: a live period that reaches Ramadan and has
 * not been asked what it excuses. Outside Ramadan it never is — there a
 * period excuses the prayer, and nothing else is at stake.
 */
export function needsScope(period: ExcusedPeriod, opts: RamadanOptions, today: string): boolean {
  return !period.deleted && period.scope === undefined && periodInRamadan(period, opts, today);
}
