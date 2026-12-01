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
import { compareSlots, EXCUSED_PRAYERS, type ExcusedStore, type Slot } from './excused';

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
  const [y, m, d] = ymd.split('-').map(Number);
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
  const [y, m, d] = open.from.date.split('-').map(Number);
  return new Date(y, m - 1, d + store.checkInDays, CHECK_IN_HOUR, 0, 0, 0);
}
