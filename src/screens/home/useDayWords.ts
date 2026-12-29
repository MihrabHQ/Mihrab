import type { PrayerDayState } from '../../hooks/prayerDayState';
import type { PrayerAppSettings } from '../../settings/types';
import type { i18n, TFunction } from 'i18next';
import { useEffect, useCallback } from 'react';
import { syncBackgroundLocation } from '../../location/backgroundLocation';
import { addDays } from '../../utils/prayerTimes';
import { rememberedDayWord, rememberDayWord } from './dayWordsMemory';
import { dateLocale } from '../../i18n/dateLocale';
import { formatHijriNow, formatHijriLabel } from '../../hijri/formatHijriLabel';

/** A day's name and dates, as the card writes them. */
export function useDayWords({
  state,
  readyLat,
  settings,
  updateSettings,
  i18n,
  t,
  hijriVersion,
}: {
  state: PrayerDayState;
  readyLat: number | undefined;
  settings: PrayerAppSettings;
  updateSettings: (patch: Partial<PrayerAppSettings>) => void;
  i18n: i18n;
  t: TFunction<'translation', undefined>;
  hijriVersion: number;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  const readyLng = state.phase === 'ready' ? state.longitude : undefined;
  const readyCity = state.phase === 'ready' ? state.cityName : undefined;
  // The load's OWN source, not the live mode. On a manual->automatic switch
  // the mode flips a render before this state catches up; trusting the mode
  // there wrote the manual city into the last-GPS-fix slot for one frame.
  const readyFromAuto = state.phase === 'ready' ? state.fromAuto === true : false;
  useEffect(() => {
    // Only a GPS-resolved load. `lastFetched*` is the last place the phone
    // was, kept across a stint on a saved location so that coming back to
    // "My location" can show it at once while a fresh fix lands. Gated on
    // the LOAD's source (`readyFromAuto`), not the live mode: the mode
    // flips a render before the ready state catches up, and gating on it
    // wrote the manual city into this slot for that one frame. Writing the
    // MANUAL coordinates here — as this used to — is what forced the mode
    // switch to wipe them, and that wipe is what left "My location" on a
    // blank screen until GPS, geocoding and a fetch had all finished.
    if (!readyFromAuto) return;
    if (readyLat == null || readyLng == null) return;
    const coordsSame =
      settings.lastFetchedLatitude === readyLat &&
      settings.lastFetchedLongitude === readyLng;
    const citySame = settings.autoLocationLabel === readyCity;
    if (coordsSame && citySame) return;
    const patch: {
      lastFetchedLatitude: number;
      lastFetchedLongitude: number;
      autoLocationLabel?: string;
    } = {
      lastFetchedLatitude: readyLat,
      lastFetchedLongitude: readyLng,
    };
    if (!citySame) patch.autoLocationLabel = readyCity;
    updateSettings(patch);
  }, [
    readyLat,
    readyLng,
    readyCity,
    readyFromAuto,
    settings.lastFetchedLatitude,
    settings.lastFetchedLongitude,
    settings.autoLocationLabel,
    updateSettings,
  ]);


  // "My location" kept up while the app is closed (Android, optional): the
  // native side listens only while the reader wishes it and the app is on
  // "My location", and is told the place a later position is measured from.
  useEffect(() => {
    void syncBackgroundLocation({
      locationMode: settings.locationMode,
      lastFetchedLatitude: settings.lastFetchedLatitude,
      lastFetchedLongitude: settings.lastFetchedLongitude,
    });
  }, [
    settings.locationMode,
    settings.lastFetchedLatitude,
    settings.lastFetchedLongitude,
  ]);

  // The day bar's words, formatted once a day and a language: every
  // `toLocaleDateString` builds a formatter (Hermes, 1–2 ms each), and the
  // card asked five times a render — a tenth of the JS thread's time
  // between the ready commit and the first frame (docs/first-frame-plan.md).
  // And kept across launches (dayWordsMemory.ts): the first formatter of
  // the process is 8 ms more, and a launch on a day already seen builds
  // none before the first frame.
  const dayWord = useCallback(
    (dayOffset: number, kind: 'weekday' | 'date'): string => {
      const date = addDays(new Date(), dayOffset);
      // The digits were the phone's own before (v1).
      const key = `2|${kind}|${i18n.language}|${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      const kept = rememberedDayWord(key);
      if (kept !== undefined) return kept;
      const word = date.toLocaleDateString(
        dateLocale(i18n.language),
        kind === 'weekday' ? { weekday: 'long' } : { day: 'numeric', month: 'short' },
      );
      rememberDayWord(key, word);
      return word;
    },
    [i18n.language],
  );
  const getDayLabel = useCallback(
    (dayOffset: number): string => {
      if (dayOffset === 0) return t('home.today');
      if (dayOffset === 1) return t('home.tomorrow');
      if (dayOffset === -1) return t('home.yesterday');
      return dayWord(dayOffset, 'weekday');
    },
    [t, dayWord],
  );
  /** The weekday's name for any day, today included — the table's day line. */
  const getWeekday = useCallback(
    (dayOffset: number): string => dayWord(dayOffset, 'weekday'),
    [dayWord],
  );
  const getDayDate = useCallback(
    (dayOffset: number): string => dayWord(dayOffset, 'date'),
    [dayWord],
  );
  const getHijriDate = useCallback(
    /**
     * THE CARD'S DAY, NOT THE ISLAMIC DAY — and deliberately.
     *
     * The Islamic day begins at maghrib (`hijri/islamicDay`), so between
     * maghrib and the end of the card this label is one behind what a
     * reader would answer if asked the date. It stays anyway, because this
     * line is the TABLE's heading: the table turns to tomorrow after the
     * last time of the day (`dayRollover`, Isha or the First Third), and
     * the same `dayOffset` drives all three parts of the heading. Shifting
     * this one at maghrib made it disagree with the weekday beside it for
     * the evening, and then double-count once the table turned — the
     * heading read two days ahead of the times underneath it.
     *
     * The Islamic day governs what is COUNTED in a day (the khatmah's
     * portion) and which day an event falls on. What the table is showing
     * is a different question, and this label answers that one.
     *
     * UNLESS THE READER ASKED FOR THE DATE TO TURN AT MAGHRIB
     * (`settings.hijriDateFromMaghrib`, `hijri/hijriDayStart`). Then
     * today's page states the date NOW: tomorrow's from maghrib on. It
     * cannot double-count the way the first attempt did, because only
     * offset 0 is moved and it is moved by the clock, not by the table:
     * once the table turns (offset 1) the label is tomorrow's own date,
     * which is the same one. Every other page keeps its civil day's date.
     */
    (dayOffset: number): string =>
      dayOffset === 0
        ? formatHijriNow(new Date())
        : formatHijriLabel(addDays(new Date(), dayOffset)),
    // i18n.language drives the localised Hijri month name inside the
    // formatter; the calendar version, which calendar it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language, hijriVersion],
  );
  return { readyLng, getDayLabel, getWeekday, getDayDate, getHijriDate };
}
