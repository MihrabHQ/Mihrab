/**
 * Rebuild and push the widget payload FROM THE STORES, with no screen mounted.
 *
 * The payload used to have exactly one writer, and it lived inside
 * `HomeScreen` — two calls to `syncPrayerWidget`, one on focus and one on an
 * effect. Nothing else in the app ever wrote it. That is a structural bug, not
 * a missing feature, and it had teeth:
 *
 *   - The bottom tabs are lazy, so `HomeScreen` only mounts once Today has
 *     been focused. Every deep link the widgets themselves fire —
 *     `mihrab://log`, `mihrab://tasbih`, `mihrab://quran`, `mihrab://read/:id`
 *     — opens the app WITHOUT mounting it. Tap a widget, do the thing it asked
 *     you to do, and the widget kept its old numbers for the whole session.
 *   - `notifyPracticeChanged()` from the notification actions and the
 *     end-of-day prompt fired into an empty listener set whenever the app was
 *     closed, because the only subscriber was a hook inside that screen.
 *   - The widget tap queues drain at app root, usually finishing AFTER
 *     HomeScreen's first push, so those taps landed in the journal with
 *     nothing scheduled to republish them.
 *
 * So the payload is built here instead, from the same places the app reads
 * everything else: settings, the on-disk prayer cache, and the practice /
 * quran / tasbih stores. `HomeScreen` still pushes — it has a live GPS fix and
 * a freshly reverse-geocoded city name before either has been written back to
 * settings, so its copy is the better one when it exists. This is what makes
 * sure there IS a copy the rest of the time.
 *
 * CACHE-ONLY, then on-device. This never fetches: a republish is triggered by
 * a bead being counted, and a burst of network requests behind a bead is not a
 * trade anyone would make. When the cache has nothing for today — a fresh
 * install, a city the user has just moved to — it falls back to computing the
 * window with adhan.js locally, which is the same safety net the hook uses and
 * is exact enough for a home screen.
 */
import { AppState } from 'react-native';
import { setActiveClockFormat } from '../utils/activeClock';
import { setWidgetSinceAdhanMinutes } from './sinceAdhanSetting';
import { setFullScreenAlarmSkyTheme } from '../notifications/fullScreenAlarm';
import { refreshSystemIs24Hour } from '../native/SystemClock';
import i18n from '../i18n';
import { applyReaderLanguage } from '../i18n/readerLanguage';
import { subscribePractice } from '../practice/practiceStore';
import { subscribeQuranState } from '../quran/quranState';
import { subscribeTasbihState } from '../tasbih/tasbihStore';
import {
  WIDGET_WINDOW_DAYS,
  cachedPrayerDaysBefore,
  cachedPrayerDaysFrom,
  type DayWindowParams,
} from '../prayer/widgetDayWindow';
import { computeLocalAdhanTimes } from '../providers/localAdhan';
import { fetchPrayerTimesUnified } from '../providers/fetchPrayerTimes';
import { computeSeasonalTreatment } from '../seasonal/treatments';
import {
  getEffectiveDataProvider,
  resolveCoordsFromSettings,
} from '../settings/effectiveProvider';
import { findPreset } from '../settings/locationPresets';
import { applyOffsets, offsetsFor } from '../settings/prayerOffsets';
import { applyImsakRule } from '../providers/imsak';
import { loadSettings } from '../settings/storage';
import type { PrayerAppSettings } from '../settings/types';
import type { TimingsMap } from '../types/prayer';
import {
  addDays,
  eventAt,
  phoneDaysOf,
  type ClockedTimings,
} from '../utils/prayerTimes';
import { setSunsetToday, setTodaysMaghrib } from '../hijri/islamicDay';
import { setCarPrayerDays } from '../car/carNextPrayer';
import { setCarShowsNextPrayer } from '../car/carCatalogue';
import { setHijriUserMonthStarts } from '../hijri/calendar';
import { applyHijriCalendarSettings } from '../hijri/calendarSetting';
import { setHijriDateFromMaghrib, setHijriMaghrib } from '../hijri/hijriDayStart';
import { applyAnnouncementSettings } from '../hijri/announcements';
import { setRamadanConfirmEdges } from '../ramadan/ramadanSettings';
import { filterOptionalTimes, injectNightTimes } from '../utils/nightTimes';
import { injectIshraq } from '../prayer/ishraqTime';
import { collectWidgetExtras } from './collectWidgetExtras';
import { syncPrayerWidget } from './syncPrayerWidget';
import { afterRun } from '../boot/launchWarp';
import { quiet } from '../utils/quiet';
import { sure } from '../utils/sure';

/** Why a republish was asked for. Kept for the warn line and for tests. */
export type RepublishReason =
  | 'launch'
  | 'foreground'
  | 'practice'
  | 'reading'
  | 'tasbih'
  | 'language'
  /** A setting the payload carries changed — Settings → Widgets (#111). */
  | 'settings'
  | 'queue-drain'
  /** The refresh glyph on a home-screen widget — see `widgetRefreshTask`. */
  | 'widget-refresh';

/**
 * Long enough to swallow a tasbih round's tail, short enough to feel live.
 *
 * Thirty-three taps is thirty-three reads of the encrypted journal and
 * thirty-three writes to an App Group plist for a number that is only
 * interesting once the user stops tapping.
 */
export const REPUBLISH_COALESCE_MS = 1500;

/**
 * The coordinates to build for, or null when there are none worth building
 * from.
 *
 * `(0, 0)` is the app's "no location set yet" sentinel, not a place in the
 * Gulf of Guinea, and `buildWidgetPayload` throws on it rather than send
 * anyone prayer times for the coast of Ghana. Bail here instead, so a payload
 * that cannot be built leaves the last good one in place rather than
 * propagating a rejection through the caller.
 */
function coordsFor(
  settings: PrayerAppSettings,
): { latitude: number; longitude: number } | null {
  const c = resolveCoordsFromSettings(settings);
  if (c == null) return null;
  if (!Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return null;
  if (c.latitude === 0 && c.longitude === 0) return null;
  return c;
}

/**
 * The location line, from settings alone.
 *
 * Two decimals rather than the four Home shows: a widget states where its
 * times are for, and a home screen is read over shoulders. `shortPlaceLabel`
 * inside `buildWidgetPayload` does the trimming, so the full label goes in.
 */
function labelFor(settings: PrayerAppSettings): string {
  if (settings.locationMode !== 'manual') {
    if (settings.autoLocationLabel) return settings.autoLocationLabel;
    if (
      settings.lastFetchedLatitude != null &&
      settings.lastFetchedLongitude != null
    ) {
      return `${settings.lastFetchedLatitude.toFixed(2)}°, ${settings.lastFetchedLongitude.toFixed(2)}°`;
    }
    return '';
  }
  const preset = findPreset(
    settings.locationPresets ?? [],
    settings.activeLocationPresetId,
  );
  if (preset) return preset.name;
  if (settings.manualLocationLabel) return settings.manualLocationLabel;
  return `${settings.manualLatitude.toFixed(2)}°, ${settings.manualLongitude.toFixed(2)}°`;
}

/**
 * The window, raw — cache first, adhan.js second, nothing third.
 *
 * Gapless: both readers stop at the first day they cannot produce, because
 * every consumer of these arrays indexes them as `today + i`.
 *
 * On the PHONE's days and clock: the widgets read every time on it
 * (WallClock.kt, WallClock.swift), and a saved place in another zone whose
 * source writes it on its own clock would otherwise count down to the
 * wrong instants — and, far enough away, list a Fajr from the phone's
 * evening before as this day's (`phoneDaysOf`).
 */
export async function rawWindow(
  params: DayWindowParams,
  now: Date,
): Promise<TimingsMap[]> {
  return phoneDaysOf(await placeWindow(params, now), now);
}

/**
 * `rawWindow`, and the phone's day before it where the device holds it:
 * last night's ʿIshāʾ past midnight is still ahead in today's small hours
 * (`rowDateShift`), and a window from today on had nothing to say about it.
 */
export async function rawWindowWithYesterday(
  params: DayWindowParams,
  now: Date,
): Promise<{ yesterday?: TimingsMap; days: TimingsMap[]; clock?: string | null }> {
  const place = await placeWindow(params, now);
  // The clock the place's days are written on: how the widgets write them.
  const clock = place[0]?.clock;
  const before = place.length
    ? await cachedPrayerDaysBefore(params, now).catch(() => [])
    : [];
  const [dayBefore] = before;
  if (!dayBefore) return { days: phoneDaysOf(place, now), clock };
  const all = phoneDaysOf([dayBefore, ...place], addDays(now, -1));
  return { yesterday: all[0], days: all.slice(1), clock };
}

/** The window on the place's own days, each with its clock. */
async function placeWindow(
  params: DayWindowParams,
  now: Date,
): Promise<ClockedTimings[]> {
  const cached = await cachedPrayerDaysFrom(0, params, now);
  if (cached.length > 0) return cached;

  // The provider's own answer from the phone (its listed place, its clock,
  // its corrections), never the network: a headless refresh must not fetch.
  const local: ClockedTimings[] = [];
  for (let i = 0; i < WIDGET_WINDOW_DAYS; i++) {
    try {
      const date = addDays(now, i);
      const day = await fetchPrayerTimesUnified({
        provider: params.provider,
        latitude: params.latitude,
        longitude: params.longitude,
        date,
        calculationMethod: params.calculationMethod,
        school: params.school,
        offline: true,
      }).catch(() =>
        computeLocalAdhanTimes({
          latitude: params.latitude,
          longitude: params.longitude,
          date,
          calculationMethod: params.calculationMethod,
          school: params.school,
        }),
      );
      local.push({ timings: day.timings, clock: day.clock });
    } catch (quietError) {
      quiet('widget/republishWidgetPayload', quietError);
      break;
    }
  }
  return local;
}

/**
 * Rebuild the payload and push it.
 *
 * Resolves `false` when there was nothing honest to build — no location yet,
 * no schedule on disk and no way to compute one. It never throws: a republish
 * is a background courtesy, and the worst outcome it may cause is leaving the
 * previous payload in place.
 *
 * `dayOnly` stops once the day has been told — today's Maghrib and the car's
 * two days, which the first screens read — and leaves the payload to the next
 * republish: at a launch that is the one after the widgets' queues have drained
 * (AppNavigationRoot), once the first frame is up. Built here too, it was
 * thirty-five milliseconds in front of that frame for a payload written again
 * a second later.
 */
export async function republishWidgetPayload(
  reason: RepublishReason,
  now: Date = new Date(),
  { dayOnly = false }: { dayOnly?: boolean } = {},
): Promise<boolean> {
  try {
    const settings = await loadSettings();
    const coords = coordsFor(settings);
    if (coords == null) return false;

    // The clock preference lives in a module singleton that only the
    // settings PROVIDER sets, and this can run from a headless task, from
    // a notification's background handler, or at launch before the
    // provider's effect has fired. Left alone, the singleton says 'auto'
    // with no device answer, which resolves to 24-hour — and a 12-hour
    // user who tapped the widget's refresh glyph with the app killed
    // watched it flip to "17:31" until the app was next opened. Same
    // situation, and same fix, as `language` further down.
    setActiveClockFormat(settings.clockFormat);
    setWidgetSinceAdhanMinutes(settings.widgetSinceAdhanMinutes);
    setFullScreenAlarmSkyTheme(settings.appearance === 'sky', settings.skyVariant, resolveCoordsFromSettings(settings));
    await refreshSystemIs24Hour();
    // And the language, for the same reason: every string in the payload —
    // the prayer names, the day labels, the clock's AM/PM words, the
    // `language` the widgets localise by — comes from the app's i18n, which
    // only the settings provider sets. From a headless task it is still the
    // default, and a Swedish widget refreshed with the app killed came back
    // in English. In the running app this is a no-op: the provider has
    // already set both. The madhab's name for dawn rides on the language
    // (see prayer/madhab.ts), silently and idempotently.
    await applyReaderLanguage(settings);

    const params: DayWindowParams = {
      provider: getEffectiveDataProvider(
        settings.dataProviderAuto,
        settings.dataProvider,
        coords,
        settings.calculationMethod,
      ),
      latitude: coords.latitude,
      longitude: coords.longitude,
      calculationMethod: settings.calculationMethod,
      school: settings.school,
    };

    const { yesterday: rawYesterday, days: raw, clock: placeClock } = await rawWindowWithYesterday(
      params,
      now,
    );
    if (raw.length === 0) return false;

    // Offsets are applied at read time and the night times are derived from
    // the PREVIOUS day's Maghrib, so this has to run over the whole window at
    // once, in this order, before anything is sliced off it.
    const window = injectNightTimes(
      raw.map(day =>
        applyImsakRule(applyOffsets(day, offsetsFor(params.provider, settings.prayerOffsets)), settings.imsakRule, offsetsFor(params.provider, settings.prayerOffsets)),
      ),
      now,
    );
    const optional = {
      // Sunrise is not optional on a widget: a table with a gap where it
      // should be reads as missing data rather than as a preference.
      Sunrise: true,
      Midnight: settings.islamicMidnightEnabled,
      Lastthird: settings.lastThirdEnabled,
      Firstthird: settings.firstThirdEnabled,
    };
    // Ishrāq, where it is on: before the filter, from the day's own
    // Sunrise (`prayer/ishraqTime.ts`).
    const withIshraq = (days: TimingsMap[], start: Date) =>
      settings.ishraqEnabled
        ? injectIshraq(days, start, settings.ishraqRule, {
            latitude: coords.latitude,
            longitude: coords.longitude,
          })
        : days;
    const week = withIshraq(window, now).map(day => filterOptionalTimes(day, optional));
    // Yesterday, the same way, for an ʿIshāʾ of last night still ahead.
    const yesterday = rawYesterday
      ? withIshraq(
          injectNightTimes(
            [rawYesterday, ...raw.slice(0, 1)].map(day =>
              applyImsakRule(applyOffsets(day, offsetsFor(params.provider, settings.prayerOffsets)), settings.imsakRule, offsetsFor(params.provider, settings.prayerOffsets)),
            ),
            addDays(now, -1),
          ).slice(0, 1),
          addDays(now, -1),
        ).map(day => filterOptionalTimes(day, optional))[0]
      : undefined;

    /**
     * TODAY'S MAGHRIB, FOR EVERYTHING THAT ASKS WHAT DAY IT IS.
     *
     * Published from here because this already runs at app root with the
     * timings in hand — the Qur'an tab and the Hijri label need the
     * boundary and have no business loading prayer times for it, and the
     * bottom tabs are lazy, so hanging it off a screen would leave it
     * unset until Today had been opened. See `hijri/islamicDay`.
     *
     * ONE GATE FOR THE WHOLE FEATURE. Every consumer already treats an
     * absent maghrib as "use the calendar day", because that was the
     * fallback for a device with no prayer times — so the setting needs no
     * second reading anywhere else. Off is not a code path; it is the
     * absence of one.
     */
    try {
      const maghrib = window[0]?.Maghrib ? eventAt('Maghrib', window[0], now) : null;
      setSunsetToday(maghrib);
      setTodaysMaghrib(settings.islamicDayFromMaghrib ? maghrib : null);
    } catch (quietError) {
      quiet('widget/republishWidgetPayload', quietError);
      // `extractClock` THROWS on a clock it cannot read, and this call sits
      // on the path that keeps every widget current. A day boundary is
      // worth having and not worth taking the widget down for: unknown
      // means the civil day, which is what every caller did before this
      // existed, so failing here costs nothing that was working.
      setSunsetToday(null);
      setTodaysMaghrib(null);
    }

    // The car's next-prayer row reads the same two days (car/carNextPrayer.ts).
    setCarPrayerDays(window[0] ?? null, window[1] ?? null, now);
    setCarShowsNextPrayer(settings.carShowNextPrayer === true);

    // The same instant for the Hijri date, which has a setting of its own
    // (`hijri/hijriDayStart`): published whether or not that is on, so
    // switching it on in Settings moves the date at once. A day with no
    // Maghrib, or a clock that cannot be read, is the civil date.
    setHijriDateFromMaghrib(settings.hijriDateFromMaghrib);
    try {
      setHijriMaghrib(window[0]?.Maghrib ? eventAt('Maghrib', window[0], now) : null);
    } catch (quietError) {
      quiet('widget/republishWidgetPayload', quietError);
      setHijriMaghrib(null);
    }

    // The calendar and the Ramadan answers from the settings in hand, as
    // `loadSettings` would set them: this runs headless, from a widget tap
    // or a background task, and the Ramadan flag below must be the user's
    // month and not the calendar's guess. Each setter ignores an equal value.
    applyHijriCalendarSettings(settings);
    setHijriUserMonthStarts(settings.hijriUserMonthStarts ?? []);
    applyAnnouncementSettings(settings);
    setRamadanConfirmEdges(settings.ramadanConfirmEdges);
    if (dayOnly) return true;
    const seasonal = computeSeasonalTreatment(sure(window[0], 'today’s times'), window[1], now);
    const extras = await collectWidgetExtras({
      timings: sure(week[0], 'today’s times'),
      now,
      // Explicit rather than i18n's current value, although that is now
      // set above: a widget quietly stuck in English is the failure that
      // hides.
      language: settings.language ?? i18n.language,
    });

    await syncPrayerWidget(
      sure(week[0], 'today’s times'),
      week[1],
      now,
      labelFor(settings),
      { lat: coords.latitude, lng: coords.longitude },
      { jumuah: seasonal.jumuah, ramadan: seasonal.ramadan, eid: seasonal.eid },
      week,
      extras,
      yesterday,
      placeClock,
    );
    return true;
  } catch (e) {
    console.warn(`republishWidgetPayload (${reason}):`, e);
    return false;
  }
}

/**
 * Watch everything the widget shows, and republish when any of it moves.
 *
 * Started once from the app root rather than from a screen — that is the whole
 * point. Returns the teardown.
 */
export function startWidgetPayloadSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const schedule = (reason: RepublishReason) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void republishWidgetPayload(reason);
    }, REPUBLISH_COALESCE_MS);
  };

  const unsubscribe = [
    subscribePractice(() => schedule('practice')),
    subscribeQuranState(() => schedule('reading')),
    subscribeTasbihState(() => schedule('tasbih')),
  ];

  // Localized names travel in the payload — surah titles, dhikr, the prayer
  // names themselves. The Live Activity already rebuilt on a language change
  // and the widget did not, so it sat in the old language until something
  // unrelated moved.
  const onLanguage = () => schedule('language');
  i18n.on('languageChanged', onLanguage);

  // Coming back to the app is the moment the queues drain and the day may
  // have rolled. Immediate rather than coalesced: nothing is bursting here.
  const appState = AppState.addEventListener('change', state => {
    // After the hero's return run (src/boot/launchWarp.ts, `afterRun`).
    if (state === 'active') void afterRun().then(() => republishWidgetPayload('foreground'));
  });

  // The day at once; the payload follows the queues' drain (`dayOnly`).
  void republishWidgetPayload('launch', new Date(), { dayOnly: true });

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
    unsubscribe.forEach(fn => fn());
    i18n.off('languageChanged', onLanguage);
    appState.remove();
  };
}
