/**
 * A month of prayer times as the table wants it: which month is on show,
 * its rows with the night's marks worked out, where they came from, and
 * the way to fetch them again. The month's own screen and the month under
 * Today (MonthOnToday) are both this, so they cannot say different times.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAllPrayerSettings } from '../../context/PrayerSettingsContext';
import { useMethodCurrency } from '../../hooks/useMethodCurrency';
import { useTableFallback } from '../../hooks/useTableFallback';
import { hijriMonthSpan } from '../../hijri/formatHijriLabel';
import { useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { injectDaruriTimes } from '../../prayer/daruriTimes';
import { loadMonthPrayerTimes, type MonthDayEntry } from '../../prayer/loadMonthPrayerTimes';
import { methodCurrencyNote } from '../../prayer/methodCurrencyNote';
import { getCacheStatus } from '../../prayer/prayerStorage';
import { refreshStoredPrayerData } from '../../prayer/refreshStoredData';
import { getEffectiveDataProvider } from '../../settings/effectiveProvider';
import { injectNightTimes } from '../../utils/nightTimes';
import { monthRowHeight } from './MonthTable';
import { sure } from '../../utils/sure';

/** `stamp`: read the month again when this changes (Today passes its own times). */
export function useMonthTable(stamp?: string) {
  const { t, i18n } = useTranslation();
  const { settings, hydrated } = useAllPrayerSettings();

  const today = useMemo(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
  }, []);

  const [viewYear, setViewYear] = useState(today.year);
  const [viewMonth, setViewMonth] = useState(today.month);
  const [rows, setRows] = useState<MonthDayEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cacheStatus, setCacheStatus] = useState<{ monthsStored: number; isExpired: boolean } | null>(null);
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [refreshProgress, setRefreshProgress] = useState<{ current: number; total: number } | null>(null);
  const needsGpsPrime =
    settings.locationMode === 'automatic' &&
    (settings.lastFetchedLatitude == null || settings.lastFetchedLongitude == null);

  const lat = settings.locationMode === 'automatic'
    ? (settings.lastFetchedLatitude ?? settings.manualLatitude) : settings.manualLatitude;
  const lng = settings.locationMode === 'automatic'
    ? (settings.lastFetchedLongitude ?? settings.manualLongitude) : settings.manualLongitude;

  const coordsForProvider = useMemo(() => {
    if (needsGpsPrime) return null;
    return { latitude: lat, longitude: lng };
  }, [needsGpsPrime, lat, lng]);

  const effectiveProvider = useMemo(
    () => getEffectiveDataProvider(settings.dataProviderAuto, settings.dataProvider, coordsForProvider, settings.calculationMethod),
    [settings.dataProviderAuto, settings.dataProvider, coordsForProvider, settings.calculationMethod],
  );
  const tableFallback = useTableFallback(effectiveProvider, coordsForProvider, settings.calculationMethod, settings.school);
  // The month's last day: a month that runs past the correction list says so.
  const currency = useMethodCurrency(effectiveProvider, coordsForProvider, settings.calculationMethod, new Date(viewYear, viewMonth + 1, 0));
  const methodNote = currency ? methodCurrencyNote(t, currency, i18n.language, true) : null;

  const monthTitle = useMemo(() => {
    const d = new Date(viewYear, viewMonth, 1);
    return d.toLocaleString(i18n.language, { month: 'long', year: 'numeric' });
  }, [viewYear, viewMonth, i18n.language]);

  const isCurrentMonth = viewYear === today.year && viewMonth === today.month;

  const goPrevMonth = useCallback(() => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else { setViewMonth(m => m - 1); }
  }, [viewMonth]);

  const goNextMonth = useCallback(() => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else { setViewMonth(m => m + 1); }
  }, [viewMonth]);

  const goThisMonth = useCallback(() => {
    setViewYear(today.year);
    setViewMonth(today.month);
  }, [today]);

  const updateCacheStatus = useCallback(() => {
    if (!hydrated || needsGpsPrime) return;
    getCacheStatus({
      provider: effectiveProvider, latitude: lat, longitude: lng,
      calculationMethod: settings.calculationMethod, school: settings.school,
    }).then(setCacheStatus).catch(e => console.warn('getCacheStatus:', e));
  }, [hydrated, needsGpsPrime, effectiveProvider, lat, lng, settings.calculationMethod, settings.school]);

  useEffect(() => { updateCacheStatus(); }, [updateCacheStatus]);

  const handleRefreshCache = useCallback(async () => {
    if (!hydrated || needsGpsPrime) return;
    setRefreshingCache(true);
    setRefreshProgress({ current: 0, total: 1 });
    try {
      /**
       * THE MONTH IN VIEW IS RE-FETCHED, NOT TOPPED UP — issue #56.
       *
       * `refreshPrayerDataCache` fills gaps: every day already stored is
       * skipped. That is right for a pre-fill and useless for a repair,
       * and repair is what somebody presses this for — Morocco left GMT+1
       * on 2026-09-20 and the stored rows were not missing, they were an
       * hour wrong. So the visible month is dropped first, and the
       * dataset file it would be rebuilt from is re-downloaded ahead of
       * it; the twelve-month top-up below then runs as it always has.
       *
       * Bounded to the month on screen because this is a button, not a
       * background fill: on a provider with no dataset behind it, a clean
       * rebuild of a year is some three hundred and sixty requests.
       */
      const cacheParams = {
        provider: effectiveProvider,
        latitude: lat,
        longitude: lng,
        calculationMethod: settings.calculationMethod,
        school: settings.school,
      };
      await refreshStoredPrayerData(cacheParams, {
        month: new Date(viewYear, viewMonth, 1),
        onProgress: (current, total) => setRefreshProgress({ current, total }),
      });
      updateCacheStatus();
      setRows(null);
      setLoading(true);
      const data = await loadMonthPrayerTimes(viewYear, viewMonth, {
        provider: effectiveProvider, latitude: lat, longitude: lng,
        calculationMethod: settings.calculationMethod, school: settings.school,
      });
      setRows(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('month.loadError'));
    } finally {
      setRefreshingCache(false);
      setRefreshProgress(null);
      setLoading(false);
    }
  }, [hydrated, needsGpsPrime, effectiveProvider, lat, lng, settings.calculationMethod, settings.school, viewYear, viewMonth, updateCacheStatus, t]);

  useEffect(() => {
    if (!hydrated || needsGpsPrime) {
      setRows(null); setLoading(false); setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true); setError(null);
    loadMonthPrayerTimes(viewYear, viewMonth, {
      provider: effectiveProvider, latitude: lat, longitude: lng,
      calculationMethod: settings.calculationMethod, school: settings.school,
    }).then(data => { if (!cancelled) setRows(data); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : t('month.loadError')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [hydrated, needsGpsPrime, viewYear, viewMonth, effectiveProvider,
      settings.calculationMethod, settings.school, lat, lng, t, stamp]);

  const showDaruri = settings.malikiSecondTimesEnabled;
  const rowHeight = monthRowHeight(showDaruri);

  /**
   * The night marks, derived here rather than taken from the provider.
   *
   * AlAdhan ships its own `Midnight`, `Firstthird` and `Lastthird`, and it
   * cuts the night from sunSET to sunRISE. Mihrab cuts it from Maghrib to
   * Fajr — the classical basis, and the one every other screen uses
   * (`nightTimes.ts`). Left alone, this table quietly answered a different
   * question from the day card beside it: 00:20 here against 23:41 there
   * for the same Islamic Midnight, and forty minutes is not a rounding.
   *
   * The month is a consecutive run of days, which is exactly what
   * `injectNightTimes` wants, so one pass over the rows makes the two
   * agree. Whatever the provider sent is overwritten.
   */
  const nightRows = useMemo(() => {
    if (!rows) return rows;
    let times = injectNightTimes(
      rows.map(r => r.timings),
      rows[0]?.date,
    );
    // The Mālikī second times, over the same consecutive run — issue #19.
    // A month IS the window `injectDaruriTimes` wants, and the table is
    // where a reader browses a week and can see what the boundaries do
    // across it; the Today card only ever shows one day of them.
    if (showDaruri && rows.length > 0) {
      times = injectDaruriTimes(
        times,
        sure(rows[0], 'a day of the month').date,
        lat,
        lng,
        settings.school === 1 ? 2 : 1,
      );
    }
    return rows.map((r, i) => ({ ...r, timings: times[i] ?? r.timings }));
  }, [rows, showDaruri, lat, lng, settings.school]);

  // The Hijri months it runs through; the calendar's version is what they
  // change with.
  const hijriVersion = useHijriCalendarVersion();
  const hijriSpan = useMemo(
    () => hijriMonthSpan(new Date(viewYear, viewMonth, 1), new Date(viewYear, viewMonth + 1, 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewYear, viewMonth, hijriVersion, i18n.language],
  );

  return {
    settings,
    hydrated,
    needsGpsPrime,
    today,
    viewYear,
    viewMonth,
    monthTitle,
    isCurrentMonth,
    goPrevMonth,
    goNextMonth,
    goThisMonth,
    effectiveProvider,
    tableFallback,
    methodNote,
    cacheStatus,
    refreshingCache,
    refreshProgress,
    handleRefreshCache,
    loading,
    error,
    rows: nightRows,
    showDaruri,
    rowHeight,
    hijriSpan,
  };
}
