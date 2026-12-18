/**
 * WHICH PRAYERS ARE ALREADY PRAYED — for the schedules that stop caring.
 *
 * With "Stop a prayer's alerts once it is logged" on (`clearAlertsWhenPrayed`,
 * on by default), a prayer logged as prayed has nothing left to be reminded
 * of: the reminder that was snoozed, the iqamah's alert, the reminder before
 * it, the phone kept quiet for it. `prayedLeftovers.ts` takes those away at
 * the moment of the log; the schedules ask here so that their next write
 * does not put them back.
 *
 * "Prayed" is a record that says so: on time, late, or made up. `missed` is
 * a record too, but not of a prayer — someone who marks ʿAṣr missed at 16:40
 * may still pray it, and the reminders are for exactly that. An excused
 * prayer is not asked about here either; excused days have their own switch
 * ("Pause prayer alerts").
 *
 * Kept apart from `prayedLeftovers.ts`, which cancels, so the scheduler and
 * the quiet windows can import the question without importing each other.
 */
import {
  getEntryStatus,
  type JournalEntry,
  type JournalPrayer,
  type LoggedStatus,
} from '../journal/journal';
import { storedJournalEntries } from '../journal/loggedPrayers';
import { loadSettings } from '../settings/storage';
import { quiet } from '../utils/quiet';

export const PRAYED_PRAYERS: readonly JournalPrayer[] = [
  'Fajr',
  'Dhuhr',
  'Asr',
  'Maghrib',
  'Isha',
];

/** Asked by local day (YYYY-MM-DD) and the prayer's canonical name. */
export type PrayedFn = (date: string, prayer: string) => boolean;

export const NEVER_PRAYED: PrayedFn = () => false;

/** Local YYYY-MM-DD of an instant: the day the person is living in. */
export function ymdOf(at: Date | number): string {
  const d = typeof at === 'number' ? new Date(at) : at;
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** A record of a prayer prayed: anything logged but `missed`. */
export function isPrayedStatus(status: LoggedStatus | null | undefined): boolean {
  return status != null && status !== 'missed';
}

/** The prayers recorded as prayed on `date`, in the order the day runs. */
export function prayedOn(entries: JournalEntry[], date: string): JournalPrayer[] {
  return PRAYED_PRAYERS.filter(p => isPrayedStatus(getEntryStatus(entries, date, p)));
}

export function prayedFnFor(entries: JournalEntry[]): PrayedFn {
  return (date, prayer) =>
    (PRAYED_PRAYERS as readonly string[]).includes(prayer) &&
    isPrayedStatus(getEntryStatus(entries, date, prayer as JournalPrayer));
}

/**
 * The question, from the journal as stored — or `NEVER_PRAYED` with the
 * setting off. Lenient the safe way: a setting or a journal that cannot be
 * read answers "not prayed", so every alert still comes.
 */
export async function storedPrayedFn(): Promise<PrayedFn> {
  try {
    const settings = await loadSettings();
    if (settings.clearAlertsWhenPrayed === false) return NEVER_PRAYED;
    return prayedFnFor(await storedJournalEntries());
  } catch (quietError) {
    quiet('notifications/prayedStore', quietError);
    return NEVER_PRAYED;
  }
}

/**
 * A fingerprint of what the schedules read from here, for Today's writers:
 * the switch, and the prayers prayed on the days the schedule covers
 * (yesterday's ʿIshāʾ is still ahead in the small hours). A prayer logged or
 * un-logged, or the switch flipped, is a different answer to write.
 */
export function prayedPrint(
  on: boolean,
  entries: JournalEntry[],
  now: Date = new Date(),
): string {
  if (!on) return 'off';
  const days = [-1, 0, 1].map(offset => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return ymdOf(d);
  });
  return days.map(d => `${d}:${prayedOn(entries, d).join('')}`).join('|');
}
