/**
 * THE END OF THE MONTH (docs/ramadan-excused-plan.md T9): when the Eid
 * screen is due, when the after-Eid summary is, and the numbers they show.
 * Pure; the device's own "already shown" record is passed in
 * (`ramadanAsked.ts`).
 *
 * The Eid screen needs a CONFIRMED 1 Shawwal — the user's answer, or the
 * calendar's date when the app does not ask (`ramadanConfirmEdges` off).
 * A month nobody answered ends on the calendar's date, unconfirmed, and
 * never gets the screen: it would be a celebration on a guess. Answered
 * late, on the day after the 29th, as "today is the 30th", Eid is the
 * next day and the screen with it — the ignored question costs a day.
 *
 * It is due on the first look at Today from that day for `EID_SCREEN_DAYS`
 * days — the days of Eid — and once per year on this device.
 */
import { gregorianToHijri } from '../hijri/convert';
import { liveFasts, type FastEntry } from '../fasting/fasting';
import type { JournalEntry } from '../journal/journal';
import type { SunnahLog } from '../journal/sunnah';
import { fastBalance } from '../fasting/balance';
import type { RamadanOptions } from './ramadanSettings';
import { daysBetween, ramadanYearFor, type RamadanYear } from './ramadanYear';

/** The Eid screen is offered on 1–3 Shawwal and not after. */
export const EID_SCREEN_DAYS = 3;
/** The Log's summary card stays until dismissed, for at most this long. */
export const SUMMARY_DAYS = 30;

function yearEnded(today: string, opts: RamadanOptions): RamadanYear | null {
  const [y = NaN, m = NaN, d] = today.split('-').map(Number);
  const h = gregorianToHijri(new Date(y, m - 1, d, 12));
  // Shawwal is in the same Hijri year as the Ramadan before it.
  const year = ramadanYearFor(h.year, today, opts);
  if (!year || !year.end || today < year.end) return null;
  return year;
}

/** The Ramadan whose Eid screen is due on `today`, or null. */
export function eidScreenDue(
  today: string,
  opts: RamadanOptions,
  shown: Readonly<Record<string, string>>,
): RamadanYear | null {
  const year = yearEnded(today, opts);
  if (!year || !year.endConfirmed || !year.end) return null;
  if (daysBetween(year.end, today) >= EID_SCREEN_DAYS) return null;
  if (shown[String(year.hijriYear)]) return null;
  return year;
}

/** The Ramadan whose summary card is due on the Log on `today`, or null. */
export function summaryDue(
  today: string,
  opts: RamadanOptions,
  dismissed: Readonly<Record<string, string>>,
): RamadanYear | null {
  const year = yearEnded(today, opts);
  if (!year || !year.end) return null;
  if (daysBetween(year.end, today) >= SUMMARY_DAYS) return null;
  if (dismissed[String(year.hijriYear)]) return null;
  return year;
}

/** Days of that Ramadan recorded fasted, and still to make up from it. */
export function ramadanCounts(
  entries: readonly FastEntry[],
  year: RamadanYear,
  opts: RamadanOptions,
  today: string,
): { fasted: number; owed: number } {
  const end = year.end ?? '9999-12-31';
  const fasted = liveFasts(entries).filter(
    e => e.completed && e.type === 'ramadan' && e.date >= year.start && e.date < end,
  ).length;
  const owed =
    fastBalance(entries, opts, today).years.find(y => y.hijriYear === year.hijriYear)?.remaining ?? 0;
  return { fasted, owed };
}

/**
 * What the user recorded of that Ramadan, for the Eid screen: counts of
 * what is in the logs and nothing derived from them. No totals to be
 * measured against ("24 of 29"): days the user was excused, travelling or
 * simply did not log are not the screen's to weigh on a day of celebration.
 */
export type RamadanEffort = {
  /** Days recorded fasted. */
  fasted: number;
  /** Prayers recorded as prayed: on time, late or made up. */
  prayed: number;
  /** …of which on time. */
  onTime: number;
  /** Nights with Qiyam al-Layl recorded. */
  qiyamNights: number;
  /** Something was logged: the screen has something of theirs to say. */
  logged: boolean;
};

export function ramadanEffort(
  logs: { fasts: readonly FastEntry[]; journal: readonly JournalEntry[]; sunnah: SunnahLog },
  year: RamadanYear,
): RamadanEffort {
  const end = year.end ?? '9999-12-31';
  const inMonth = (date: string) => date >= year.start && date < end;
  const fasted = liveFasts([...logs.fasts]).filter(
    e => e.completed && e.type === 'ramadan' && inMonth(e.date),
  ).length;
  const prayers = logs.journal.filter(
    e => inMonth(e.date) && (e.status === 'on-time' || e.status === 'late' || e.status === 'qadha'),
  );
  const qiyamNights = Object.keys(logs.sunnah).filter(d => inMonth(d) && (logs.sunnah[d]?.qiyam ?? 0) > 0).length;
  return {
    fasted,
    prayed: prayers.length,
    onTime: prayers.filter(e => e.status === 'on-time').length,
    qiyamNights,
    logged: fasted > 0 || prayers.length > 0,
  };
}
