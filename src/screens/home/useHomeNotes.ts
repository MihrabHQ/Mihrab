import type { PrayerAppSettings } from '../../settings/types';
import type { TFunction, i18n } from 'i18next';
import type { PrayerDayState } from '../../hooks/prayerDayState';
import { useMethodCurrency } from '../../hooks/useMethodCurrency';
import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '../../storage/appStorage';
import { methodCurrencyNote } from '../../prayer/methodCurrencyNote';
import { ownTimetableNote } from '../../ownTimetable/note';
import { zoneDataNoticeKey, zoneDataNotice } from '../../prayer/zoneDataNotice';
import { useLocationFreshness, showsTravelNotice } from '../../prayer/locationFreshness';
import type { useHomeRefresh } from './useHomeRefresh';

/** The calculation note last dismissed on Today (`state:to`). */
const METHOD_NOTE_DISMISSED_KEY = 'home.methodNote.dismissed.v1';

/** The stale-zone-data note dismissed on Today (#82) — the zone and its lag. */
const ZONE_NOTE_DISMISSED_KEY = 'home.zoneNote.dismissed.v1';

/** The notes over the page: a method past its dates, a changed zone, a location grown old. */
export function useHomeNotes({
  refreshParams,
  settings,
  t,
  i18n,
  clock,
  state,
}: {
  refreshParams: ReturnType<typeof useHomeRefresh>['refreshParams'];
  settings: PrayerAppSettings;
  t: TFunction<'translation', undefined>;
  i18n: i18n;
  clock: number;
  state: PrayerDayState;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  // A computed authority's calculation that is not current (`methodCurrency.ts`):
  // said once on Today, until dismissed; a change of state says it again.
  const currency = useMethodCurrency(
    refreshParams?.provider ?? 'aladhan',
    refreshParams ? { latitude: refreshParams.latitude, longitude: refreshParams.longitude } : null,
    settings.calculationMethod,
  );
  // …and a timetable of the reader's own in its last days, or just over: said
  // in the same place, since it is the same question.
  const own = ownTimetableNote(settings, refreshParams, clock, t, i18n.language);
  const currencyKey =
    own?.key ??
    (currency && currency.state !== 'current'
      ? `${currency.state}:${currency.state === 'beyond' ? currency.to : ''}`
      : null);
  const [currencyDismissed, setCurrencyDismissed] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem(METHOD_NOTE_DISMISSED_KEY)
      .then(v => setCurrencyDismissed(v))
      .catch(() => setCurrencyDismissed(null));
  }, []);
  const methodNote =
    currencyKey && currencyDismissed !== undefined && currencyKey !== currencyDismissed
      ? own?.text ?? (currency ? methodCurrencyNote(t, currency, i18n.language) : null)
      : null;
  const dismissMethodNote = useCallback(() => {
    if (!currencyKey) return;
    setCurrencyDismissed(currencyKey);
    AsyncStorage.setItem(METHOD_NOTE_DISMISSED_KEY, currencyKey).catch(() => undefined);
  }, [currencyKey]);
  /**
   * A phone in Morocco whose zone data still runs it at GMT+1, on network
   * time (#82) — or in a zone that keeps one offset all year now, on data
   * that still moves the clock (#117): its clock, and the times here written on it, read an hour
   * ahead of the ministry's. The settings card says so too, but that is
   * not where a reader who sees 06:09 for the mosque's 05:09 looks. Said
   * once, with the one thing that puts it right on a phone that will get
   * no zone-data update — the reporter's own finding.
   */
  const zoneKey = zoneDataNoticeKey(clock);
  const [zoneDismissed, setZoneDismissed] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem(ZONE_NOTE_DISMISSED_KEY)
      .then(v => setZoneDismissed(v))
      .catch(() => setZoneDismissed(null));
  }, []);
  const zoneNote =
    zoneKey && zoneDismissed !== undefined && zoneKey !== zoneDismissed
      ? zoneDataNotice(t, 'home', clock)
      : null;
  const dismissZoneNote = useCallback(() => {
    if (!zoneKey) return;
    setZoneDismissed(zoneKey);
    AsyncStorage.setItem(ZONE_NOTE_DISMISSED_KEY, zoneKey).catch(() => undefined);
  }, [zoneKey]);
  // "My location" has not found the phone since it travelled: the times
  // are still the last place's, and the page says so (locationFreshness.ts).
  const freshness = useLocationFreshness();
  const travelNotice =
    settings.locationMode !== 'manual' &&
    state.phase === 'ready' &&
    showsTravelNotice(freshness);
  const locationNote = travelNotice
    ? t('home.locationMovedNotice', {
        defaultValue:
          'You seem to have travelled. These times are still for {{city}}; your new location has not been found yet.',
        city: (state.phase === 'ready' ? state.cityName : undefined) || settings.autoLocationLabel || '',
      })
    : null;
  return { methodNote, dismissMethodNote, zoneNote, dismissZoneNote, freshness, locationNote };
}
