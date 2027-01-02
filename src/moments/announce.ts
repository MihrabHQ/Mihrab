/**
 * From what a log changed to what is said and drawn for it: the one way in
 * for every place a tap logs something (Today's checks, its long press, the
 * Log, the fast's buttons).
 *
 * It is told the record before and after and reads the difference, so no
 * caller decides what was new. It never waits and never fails a log: the
 * record is already published and being written when it is called.
 */
import { useCallback } from 'react';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import { fastStateOf, findFastEntry, isNoFastDate, type FastEntry } from '../fasting/fasting';
import { gregorianToHijri } from '../hijri/convert';
import { sunsetToday } from '../hijri/islamicDay';
import { getEntryStatus, inCongregation, type JournalEntry, type JournalPrayer } from '../journal/journal';
import { dayAt, fieldFor, isSunnahComplete, type SunnahLog } from '../journal/sunnah';
import { dayKey } from '../practice/practiceStore';
import { NOTHING_LOGGED, type FastDay, type LogChange, type LogState } from './moments';
import { closeMoment, pulse, showMoment } from './momentStore';

/** The three records a log can change. */
export type Practice = { journal: JournalEntry[]; sunnah: SunnahLog; fasts: FastEntry[] };

export function stateOf(p: Practice, date: string, prayer: JournalPrayer | null): LogState {
  const day = dayAt(p.sunnah, date);
  const field = prayer ? fieldFor(prayer) : null;
  const entry = findFastEntry(p.fasts, date);
  return {
    ...NOTHING_LOGGED,
    fard: prayer ? getEntryStatus(p.journal, date, prayer) : null,
    congregation: prayer ? inCongregation(p.journal, date, prayer) : false,
    sunnah: field ? (day[field] as number) : 0,
    duha: day.duha,
    witr: day.witr,
    qiyam: day.qiyam,
    complete: isSunnahComplete(day),
    fast: entry && fastStateOf(entry) === 'fasted' ? entry.type : null,
  };
}

/** The kind of day a voluntary fast of this date is kept on. */
export function fastDayOf(date: Date): FastDay {
  if (isNoFastDate(date)) return null;
  const h = gregorianToHijri(date);
  if (h.month === 12 && h.day === 9) return 'arafah';
  if (h.month === 1 && h.day === 10) return 'ashura';
  if (h.month === 10) return 'shawwal';
  if (h.day >= 13 && h.day <= 15) return 'white';
  const dow = date.getDay();
  if (dow === 1 || dow === 4) return 'mondayThursday';
  return h.month === 1 ? 'muharram' : null;
}

/** The civil day of a key, at noon: no clock change can move it. */
function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
}

function dayBefore(date: string): string {
  const d = parseDayKey(date);
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

/** The change, with what the day itself adds to it. */
export function changeOf(
  before: Practice,
  after: Practice,
  date: string,
  prayer: JournalPrayer | null,
  now: Date = new Date(),
): LogChange {
  const day = parseDayKey(date);
  const maghrib = sunsetToday();
  return {
    prayer,
    before: stateOf(before, date, prayer),
    after: stateOf(after, date, prayer),
    friday: day.getDay() === 5,
    ishaBeforeInCongregation: inCongregation(after.journal, dayBefore(date), 'Isha'),
    breakingFast: date === dayKey(now) && maghrib != null && dayKey(maghrib) === date && now >= maghrib,
    fastDay: fastDayOf(day),
  };
}

/** Which checks were just ticked. */
export function pulsesOf(c: LogChange, date: string): string[] {
  const { before: b, after: a, prayer: p } = c;
  const out: string[] = [];
  // A prayer recorded as missed is recorded, not celebrated.
  if (p && a.fard && a.fard !== b.fard && a.fard !== 'missed') out.push(`${date}|${p}`);
  if (p && a.sunnah > b.sunnah) out.push(`${date}|${p}|sunnah`);
  if (p && a.congregation && !b.congregation) out.push(`${date}|${p}|congregation`);
  if (a.duha && !b.duha) out.push(`${date}|duha`);
  if (a.witr && !b.witr) out.push(`${date}|witr`);
  if (a.qiyam > b.qiyam) out.push(`${date}|qiyam`);
  if (a.fast && a.fast !== b.fast) out.push(`${date}|fast`);
  return out;
}

export type Announce = (before: Practice, after: Practice, date: string, prayer: JournalPrayer | null) => void;

export function useAnnounce(): Announce {
  const { settings } = usePrayerSettings('duaWhenLogged');
  const on = settings.duaWhenLogged;
  return useCallback(
    (before, after, date, prayer) => {
      const change = changeOf(before, after, date, prayer);
      const ticked = pulsesOf(change, date);
      if (ticked.length) pulse(...ticked);
      if (on) showMoment(change);
      else closeMoment();
    },
    [on],
  );
}
