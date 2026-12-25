/**
 * Where a period starts and ends, from the Log (docs/ramadan-excused-plan.md
 * §4.6, T13). Pure: the clock and the day's times are handed in.
 *
 * "FROM THE CURRENT PRAYER." The slot a switch starts or ends at is the
 * latest of the five whose time has come today — the same minutes-of-day
 * test `journal/upcoming.ts` greys the Log's rows with — and before today's
 * Fajr it is yesterday's Isha. With no times to hand there is no current
 * slot, and the Log opens the picker instead of guessing.
 */
import type { JournalPrayer } from '../journal/journal';
import type { TimingsMap } from '../types/prayer';
import {
  compareSlots,
  EXCUSED_PRAYERS,
  overlappingPeriod,
  type ExcusedPeriod,
  type ExcusedStore,
  type Slot,
  type SlotRange,
} from './excused';

function minutesOf(hhmm: string | undefined): number | null {
  const m = typeof hhmm === 'string' ? /^(\d{1,2}):(\d{2})/.exec(hhmm) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** yyyy-mm-dd of a local date. */
export function slotDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The civil day `n` days from `ymd` (noon-anchored, so no DST edge moves it). */
export function addSlotDays(ymd: string, n: number): string {
  const [y = NaN, m = NaN, d = NaN] = ymd.split('-').map(Number);
  return slotDayKey(new Date(y, m - 1, d + n, 12));
}

/**
 * The prayer whose time has come most recently, on `now`'s day — or
 * yesterday's Isha before today's Fajr. Null without today's times.
 */
export function currentSlot(now: Date, todayTimes: TimingsMap | undefined): Slot | null {
  if (!todayTimes) return null;
  const today = slotDayKey(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  let latest: JournalPrayer | null = null;
  for (const p of EXCUSED_PRAYERS) {
    const at = minutesOf(todayTimes[p]);
    if (at == null) return null;
    if (at <= mins) latest = p;
  }
  return latest ? { date: today, prayer: latest } : { date: addSlotDays(today, -1), prayer: 'Isha' };
}

export type SlotRefusal = 'future' | 'before-start' | 'after-end';

/**
 * Why a picked slot cannot be used, or null. A start or an end may not be
 * after the current prayer (nothing can be said about a prayer that has not
 * come); an end must come after its start, and a start before its end.
 */
export function slotRefusal(
  kind: 'start' | 'end',
  slot: Slot,
  current: Slot,
  other: Slot | null,
): SlotRefusal | null {
  if (compareSlots(slot, current) > 0) return 'future';
  if (kind === 'end' && other && compareSlots(slot, other) <= 0) return 'before-start';
  if (kind === 'start' && other && compareSlots(slot, other) >= 0) return 'after-end';
  return null;
}

/** The prayer after `slot`: the next of the five, or the next day's Fajr after Isha. */
export function nextSlot(slot: Slot): Slot {
  const i = EXCUSED_PRAYERS.indexOf(slot.prayer);
  const later = EXCUSED_PRAYERS[i + 1];
  return later
    ? { date: slot.date, prayer: later }
    : { date: addSlotDays(slot.date, 1), prayer: 'Fajr' };
}

/** What a pick is for — the Log's `SlotPick`, less its starting point. */
export type SlotPickPurpose = {
  kind: 'start' | 'end';
  /**
   * on: a period that runs on from the start; off: the end of every open
   * period; add-start / add-end: the two ends of a past period, start
   * first; edit: one end of period `id`, `other` its other end.
   */
  purpose: 'on' | 'off' | 'edit' | 'add-start' | 'add-end';
  other: Slot | null;
  id?: string;
};

/**
 * The period a picked slot would run into, or null — the picker's refusal
 * that keeps periods apart (`overlappingPeriod`, which the store applies
 * again). Ending periods only shortens them, so it is never refused here;
 * nor is an end before its start, which `slotRefusal` already refuses.
 */
export function slotConflict(
  periods: readonly ExcusedPeriod[],
  pick: SlotPickPurpose,
  slot: Slot,
): ExcusedPeriod | null {
  let range: SlotRange;
  switch (pick.purpose) {
    case 'off':
      return null;
    case 'on':
      range = { from: slot, to: null };
      break;
    case 'add-start':
      // Its end is asked next, and comes at the earliest one prayer later.
      range = { from: slot, to: nextSlot(slot) };
      break;
    case 'add-end':
      if (!pick.other) return null;
      range = { from: pick.other, to: slot };
      break;
    case 'edit':
      range = pick.kind === 'start' ? { from: slot, to: pick.other } : { from: pick.other ?? slot, to: slot };
      break;
  }
  if (range.to && compareSlots(range.to, range.from) <= 0) return null;
  return overlappingPeriod(periods, range, pick.purpose === 'edit' ? pick.id : undefined);
}

/**
 * Where a past period's end is first offered, once its start is picked:
 * just before the next period, when there is one before the current
 * prayer — so the picker opens on an end it will take.
 */
export function addEndInitial(periods: readonly ExcusedPeriod[], start: Slot, current: Slot): Slot {
  const next = periods
    .filter(p => !p.deleted && compareSlots(p.from, start) > 0)
    .sort((a, b) => compareSlots(a.from, b.from))[0];
  return next && compareSlots(next.from, current) < 0 ? next.from : current;
}

/**
 * Ending a period at a prayer tapped inside it (the Excused chip on a
 * prayer's row opens its period with these). Two ends, because a period's
 * end is the first prayer that is NOT excused:
 * - `after`: the tapped prayer was the last excused one — the end is the
 *   prayer after it. Not when that one has not come yet (nothing is said
 *   of a prayer that has not come; the period stays on until it has), nor
 *   when the period already ends there.
 * - `before`: the tapped prayer is the first not excused — the end is the
 *   prayer itself. Not at the period's first prayer (it would cover
 *   nothing), nor at a prayer that has not come.
 * Both null for a prayer the period does not cover. Only ever shortens it,
 * so no overlap can come of either.
 */
export function endChoicesAt(
  period: ExcusedPeriod,
  at: Slot,
  current: Slot,
): { after: Slot | null; before: Slot | null } {
  const covered =
    !period.deleted &&
    compareSlots(at, period.from) >= 0 &&
    (period.to == null || compareSlots(at, period.to) < 0);
  if (!covered) return { after: null, before: null };
  const next = nextSlot(at);
  const after =
    compareSlots(next, current) <= 0 && !(period.to && compareSlots(next, period.to) === 0) ? next : null;
  const before = compareSlots(at, period.from) > 0 && compareSlots(at, current) <= 0 ? at : null;
  return { after, before };
}

/** Midday, local, on the day the check-in is due. */
export const CHECK_IN_HOUR = 12;

/**
 * When the check-in is due (D7): `checkInDays` after the start of the
 * earliest open period, at midday — or null when nothing is on, the
 * feature is off, or the check-in is set to never. It never ends the
 * period; it asks.
 */
export function checkInAt(store: ExcusedStore): Date | null {
  if (!store.enabled || store.checkInDays <= 0) return null;
  const open = store.periods
    .filter(p => !p.deleted && p.to == null)
    .sort((a, b) => compareSlots(a.from, b.from))[0];
  if (!open) return null;
  const [y = NaN, m = NaN, d = NaN] = open.from.date.split('-').map(Number);
  return new Date(y, m - 1, d + store.checkInDays, CHECK_IN_HOUR, 0, 0, 0);
}
