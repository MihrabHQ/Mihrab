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
 */
import { compareSlots, livePeriods, type ExcusedPeriod, type ExcusedStore } from './excused';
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
  const live = livePeriods(store.periods);
  if (live.length === 0) return () => false;
  return date => live.some(p => touchesDay(p, date));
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
  if (period.deleted) return [];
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
  const live = livePeriods(store.periods);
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
