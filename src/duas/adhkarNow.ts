/**
 * Which of the day's adhkār this hour is for: the morning's from Fajr to
 * Dhuhr, the evening's from ʿAṣr to ʿIshāʾ, and sleep's from ʿIshāʾ to Fajr.
 * Between Dhuhr and ʿAṣr there is none.
 *
 * From the day's times already on the device, never a fetch: without them
 * the index of duas has no such row.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { usePrayerSettingsOrDefaults } from '../context/PrayerSettingsContext';
import { clockMinutes } from '../notifications/duaReminders';
import { getDatasetPrayerDayOrNull } from '../prayer/preparedTimetables';
import { getCachedPrayerDaysMany } from '../prayer/prayerCacheSlots';
import { getEffectiveDataProvider } from '../settings/effectiveProvider';
import type { PrayerAppSettings } from '../settings/types';
import type { TimingsMap } from '../types/prayer';
import { quiet } from '../utils/quiet';
import { onDeviceClock, startOfLocalDay } from '../utils/prayerTimes';

export type AdhkarNow = 'morning' | 'evening' | 'sleep';

export function adhkarFor(times: TimingsMap, minute: number): AdhkarNow | null {
  const [fajr, dhuhr, asr, isha] = [times.Fajr, times.Dhuhr, times.Asr, times.Isha].map(clockMinutes);
  if (fajr == null || dhuhr == null || asr == null || isha == null) return null;
  if (!(fajr < dhuhr && dhuhr < asr)) return null;
  // Isha after midnight, in a northern summer: until then it is still the evening.
  const night = isha < fajr ? minute >= isha && minute < fajr : minute >= isha || minute < fajr;
  if (night) return 'sleep';
  if (minute >= fajr && minute < dhuhr) return 'morning';
  return minute >= asr || minute < fajr ? 'evening' : null;
}

async function storedToday(s: PrayerAppSettings, now: Date): Promise<TimingsMap | null> {
  const auto = s.locationMode !== 'manual';
  const latitude = auto ? s.lastFetchedLatitude : s.manualLatitude;
  const longitude = auto ? s.lastFetchedLongitude : s.manualLongitude;
  if (!s.locationOnboardingComplete || latitude == null || longitude == null) return null;
  const params = {
    provider: getEffectiveDataProvider(s.dataProviderAuto, s.dataProvider, { latitude, longitude }, s.calculationMethod),
    latitude,
    longitude,
    calculationMethod: s.calculationMethod,
    school: s.school,
  };
  const date = startOfLocalDay(now);
  const day = (await getDatasetPrayerDayOrNull({ ...params, date })) ?? (await getCachedPrayerDaysMany(params, [date]))[0];
  return day ? onDeviceClock(day.timings, date, day.clock) : null;
}

/** Asked while the index is on screen (`wanted`), and again when the app comes back to it. */
export function useAdhkarNow(wanted: boolean): AdhkarNow | null {
  const { settings, hydrated } = usePrayerSettingsOrDefaults();
  const [now, setNow] = useState<AdhkarNow | null>(null);
  useEffect(() => {
    if (!wanted || !hydrated) return;
    let live = true;
    const ask = () => {
      const at = new Date();
      storedToday(settings, at)
        .then(times => {
          if (live) setNow(times ? adhkarFor(times, at.getHours() * 60 + at.getMinutes()) : null);
        })
        .catch(e => quiet('duas/adhkarNow', e));
    };
    ask();
    const back = AppState.addEventListener('change', state => {
      if (state === 'active') ask();
    });
    return () => {
      live = false;
      back.remove();
    };
  }, [wanted, hydrated, settings]);
  return now;
}
