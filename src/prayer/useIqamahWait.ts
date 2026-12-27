/**
 * The wait for the iqamah that is on now, if one is — from a prayer's
 * adhan until its iqamah (issue #149; opt-in, `iqamahEnabled`).
 *
 * FOR THE HERO. The wait was a row of its own under the times ("Dhuhr
 * iqamah · in 12 m 40 s"), there for a quarter of an hour five times a
 * day, and the page grew and shrank by a row each time. The hero counts
 * to it instead, as it counts to Imsak in Ramadan: "Dhuhr iqamah in",
 * from the adhan to the iqamah, and then on to the next prayer.
 *
 * No tick of its own: the hero ticks. This only says when a wait begins
 * and ends — it looks again at the iqamah, at the next adhan, or in half
 * a minute, whichever is soonest — and only while the screen is looked at.
 */
import { useEffect, useState } from 'react';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import { useIsActive } from '../hooks/useIsActive';
import type { TimingsMap } from '../types/prayer';
import { addDays, startOfLocalDay } from '../utils/prayerTimes';
import { currentIqamah, iqamahWindows, type IqamahKey, type IqamahWindow } from './iqamah';

export type IqamahWait = { key: IqamahKey; at: number };

/** How soon to look again when no iqamah is being waited for, ms: at the next adhan, or in half a minute. */
export function untilNextAdhan(windows: readonly IqamahWindow[], nowMs: number): number {
  let next = 30_000;
  for (const w of windows) {
    const d = w.adhanAt.getTime() - nowMs;
    if (d > 0 && d < next) next = d;
  }
  return Math.max(250, next);
}

export function useIqamahWait(
  /** The days on the phone's clock, as the alerts read them; `today` is the day of `baseDate`. */
  yesterday: TimingsMap | undefined,
  today: TimingsMap | undefined,
  tomorrow: TimingsMap | undefined,
  baseDate: Date | undefined,
): IqamahWait | null {
  const { settings } = usePrayerSettings('iqamahEnabled', 'iqamahMinutes');
  const active = useIsActive();
  const enabled = settings.iqamahEnabled;
  const minutes = settings.iqamahMinutes;
  const [wait, setWait] = useState<IqamahWait | null>(null);
  useEffect(() => {
    if (!enabled || !today || !baseDate) {
      setWait(null);
      return undefined;
    }
    if (!active) return undefined;
    const windows = iqamahWindows([yesterday, today, tomorrow], addDays(startOfLocalDay(baseDate), -1), minutes);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      const now = Date.now();
      const w = currentIqamah(windows, new Date(now));
      const at = w ? w.at.getTime() : 0;
      setWait(prev => (w ? (prev && prev.key === w.key && prev.at === at ? prev : { key: w.key, at }) : null));
      timer = setTimeout(look, w ? Math.max(250, at - now + 250) : untilNextAdhan(windows, now));
    };
    look();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [enabled, active, yesterday, today, tomorrow, baseDate, minutes]);
  return wait;
}
