import type { PrayerDayState } from '../../hooks/prayerDayState';
import type { PrayerAppSettings } from '../../settings/types';
import { useState, useEffect } from 'react';
import type { TimingsMap } from '../../types/prayer';
import { getCachedPrayerTimes } from '../../prayer/prayerStorage';
import { getEffectiveDataProvider } from '../../settings/effectiveProvider';
import { dateFromKey } from './logScreenParts';
import { injectNightTimes } from '../../utils/nightTimes';
import { applyImsakRule } from '../../providers/imsak';
import { applyOffsets, offsetsFor } from '../../settings/prayerOffsets';

/** The prayer times of the day the Log is on. */
export function useLogDayTimes({
  state,
  isToday,
  settings,
  selected,
}: {
  state: PrayerDayState;
  isToday: boolean;
  settings: PrayerAppSettings;
  selected: string;
}) {
  /**
   * The selected day's prayer times, for the row labels and the iftar line.
   *
   * Today comes straight from `usePrayerDay`, which is already loaded and
   * already carries the user's per-prayer offsets. An older day is read
   * from the local cache and put through the same two transforms, so the
   * time next to "Asr" here is the one the rest of the app would have
   * shown that day rather than a raw provider value four minutes off.
   *
   * A miss is normal and silent: the cache holds about a year, and a day
   * older than that — or one logged in another city — simply shows no
   * times. Nothing on this screen depends on them.
   */
  const [pastTimes, setPastTimes] = useState<TimingsMap | null>(null);
  const coords =
    state.phase === 'ready'
      ? { latitude: state.latitude, longitude: state.longitude }
      : null;
  const lat = coords?.latitude;
  const lon = coords?.longitude;
  useEffect(() => {
    if (isToday || lat === undefined || lon === undefined) {
      setPastTimes(null);
      return;
    }
    let cancelled = false;
    const provider = getEffectiveDataProvider(
      settings.dataProviderAuto,
      settings.dataProvider,
      { latitude: lat, longitude: lon },
      settings.calculationMethod,
    );
    const offsets = offsetsFor(provider, settings.prayerOffsets);
    void getCachedPrayerTimes({
      provider,
      latitude: lat,
      longitude: lon,
      date: dateFromKey(selected),
      calculationMethod: settings.calculationMethod,
      school: settings.school,
    })
      .then(raw => {
        if (cancelled) return;
        setPastTimes(
          raw
            ? injectNightTimes([
                applyImsakRule(applyOffsets(raw, offsets), settings.imsakRule, offsets),
              ])[0] ?? null
            : null,
        );
      })
      .catch(() => {
        if (!cancelled) setPastTimes(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    isToday,
    selected,
    lat,
    lon,
    settings.dataProviderAuto,
    settings.dataProvider,
    settings.calculationMethod,
    settings.school,
    settings.prayerOffsets,
    settings.imsakRule,
  ]);

  const dayTimes = isToday
    ? state.phase === 'ready'
      ? state.today
      : undefined
    : pastTimes ?? undefined;
  return { lat, lon, dayTimes };
}
