/**
 * THE NEXT PRAYER, AS A ROW IN THE CAR — off unless the reader turns it on.
 *
 * The one thing Mihrab lists in Android Auto that is not something to play:
 * "Asr · 14:12" at the head of the Tilawah tab, opening to today's times.
 * It is a clock time and not a countdown on purpose: the car reads the row
 * when the screen is opened and never again, and "in 23 min" read forty
 * minutes later is wrong where "14:12" is not.
 *
 * The times are the app's own, as its widgets have them: handed over by
 * the same republish that writes the widgets (`setCarPrayerDays`), so the
 * offsets, the method and the place are already in them, and a headless
 * process has them too.
 */
import i18n from '../i18n';
import type { TimingsMap } from '../types/prayer';
import { eventAt } from '../utils/prayerTimes';
import { activeClock } from '../utils/activeClock';

const FIVE = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

let today: TimingsMap | null = null;
let tomorrow: TimingsMap | null = null;
let dayOfToday = '';

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** Today's and tomorrow's times as the app shows them, or null when it has none. */
export function setCarPrayerDays(first: TimingsMap | null, second: TimingsMap | null, now: Date = new Date()): void {
  today = first;
  tomorrow = second;
  dayOfToday = dayKey(now);
}

export type CarPrayerRows = {
  /** The row in the Tilawah tab: a folder, since it is nothing to play. */
  row: { id: string; k: 'dir'; t: string; s: string };
  /** What it opens to: the day's five, each a line to read. */
  times: { id: string; k: 'info'; t: string; s: string }[];
};

/** The row and what it opens to, or null: no times, or times for another day. */
export function carNextPrayerRows(now: Date = new Date()): CarPrayerRows | null {
  if (!today || dayOfToday !== dayKey(now)) return null;
  const clock = activeClock();
  const name = (key: string) => String(i18n.t(`prayer.${key}`, { defaultValue: key }));
  const at = (key: string, day: TimingsMap, base: Date): Date | null => {
    try {
      return day[key] ? eventAt(key, day, base) : null;
    } catch {
      return null;
    }
  };
  const times = FIVE.map(key => ({ key, when: at(key, today as TimingsMap, now) })).filter(
    (e): e is { key: (typeof FIVE)[number]; when: Date } => e.when != null,
  );
  if (times.length === 0) return null;
  let next: { key: string; when: Date } | undefined = times.find(e => e.when.getTime() > now.getTime());
  if (!next && tomorrow) {
    const dayAfter = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const fajr = at('Fajr', tomorrow, dayAfter);
    if (fajr) next = { key: 'Fajr', when: fajr };
  }
  if (!next) return null;
  const label = String(i18n.t('home.nextPrayer', { defaultValue: 'Next prayer' }));
  return {
    row: { id: 'dir:prayers', k: 'dir', t: `${name(next.key)} · ${clock.fromDate(next.when)}`, s: label },
    times: times.map(e => ({
      id: `info:prayer:${e.key}`,
      k: 'info' as const,
      t: name(e.key),
      s: clock.fromDate(e.when),
    })),
  };
}

/** For tests. */
export function _resetCarNextPrayerForTests(): void {
  today = null;
  tomorrow = null;
  dayOfToday = '';
}
