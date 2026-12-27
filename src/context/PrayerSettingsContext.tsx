import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { applyMadhabNaming } from '../prayer/madhab';
import i18n from '../i18n';
import { setActiveClockFormat } from '../utils/activeClock';
import { setCrashContext } from '../crash/crashRecorder';
import { crashSettingsSummary } from '../crash/settingsSummary';
import { setHadithLanguage } from '../hadith/hadithLang';
import { setArabicPages } from '../i18n/arabicPages';
import { setWidgetSinceAdhanMinutes } from '../widget/sinceAdhanSetting';
import { setFullScreenAlarmSkyTheme } from '../notifications/fullScreenAlarm';
import { restoreSkyTheme, setSkyVariant } from '../theme/skyTheme';
import { AppPaletteProvider } from '../theme/appPaletteContext';
import { primeTimezoneShift } from '../prayer/timezoneShift';
import { primeLaunchReads } from '../boot/launchReads';
import { primeTodayLayout } from '../screens/home/todayLayoutMemory';
import { primeDayWords } from '../screens/home/dayWordsMemory';
import { loadSettings, saveSettings } from '../settings/storage';
import { applyLocationProviders } from '../settings/locationProviders';
import { enteringMinimal, minimalLook } from '../settings/minimalLook';
import { resolveCoordsFromSettings } from '../settings/effectiveProvider';
import { bootMark } from '../boot/bootTimeline';
import { setHijriUserMonthStarts } from '../hijri/calendar';
import { applyHijriCalendarSettings } from '../hijri/calendarSetting';
import { setHijriDateFromMaghrib } from '../hijri/hijriDayStart';
import { setCarShowsNextPrayer } from '../car/carCatalogue';
import { applyAnnouncementSettings } from '../hijri/announcements';
import { setRamadanConfirmEdges } from '../ramadan/ramadanSettings';
import {
  DEFAULT_SETTINGS,
  type PrayerAppSettings,
} from '../settings/types';

/**
 * PrayerSettingsContext + domain-slice contexts — task #11.
 *
 * The persistence layer (`src/settings/storage.ts`) stores one merged blob
 * under `prayerapp.settings.v1`. That doesn't change. What changes is the
 * React surface: instead of a single fat context that re-renders every
 * subscriber when ANY field changes, we expose five domain-narrow contexts
 * stacked under the original. Each one's value object only changes identity
 * when its specific slice fields change, so consumers that subscribe via the
 * narrow hooks re-render only on the slice they care about.
 *
 * Two ways to read narrowly: a domain's hook below, or
 * `usePrayerSettings('language', 'school')`, which names the settings it
 * reads. `useAllPrayerSettings()` reads the whole, for the few that need it.
 *
 * Storage shape is UNCHANGED. Existing user data loads via
 * `loadSettings()` exactly as before — the regression test
 * `__tests__/settingsContext.slices.test.ts` confirms this.
 */

// ── Slice types ───────────────────────────────────────────────────────────

export type AppearanceSlice = Pick<
  PrayerAppSettings,
  | 'appearance'
  | 'useSystemDynamicTheme'
  | 'pureBlackDark'
  | 'language'
  | 'appAccentId'
  | 'appAccentCustomHex'
  // Promotes the accent to the app's main colour; rendered by
  // AppearanceCard right under the accent picker, so it rides this slice.
  | 'tintedSurfaces'
  // Vibrant or Realistic, under the Sky theme (theme/skyMoods.ts).
  | 'skyVariant'
  // The hero's band: painted, or the chart (screens/home/trackModel.ts).
  | 'heroLook'
  // The shelf of kept custom colours, drawn by the same swatch row as
  // the presets — so the card that renders one renders the other.
  | 'savedAccentColors'
  // Where a clock time is drawn 12- or 24-hour. It rides with `language`
  // for the same reason: it decides how a rendered string reads, and the
  // screens that care about one care about the other.
  | 'clockFormat'
  // The language hadith are read in rides here too: it decides how a page reads.
  | 'hadithLanguage'
  // …and so do the two switches that put a tab in Arabic (`i18n/ArabicUiScope.tsx`).
  | 'quranInArabic'
  | 'dhikrInArabic'
  // Not a colour, but it is the "what Home looks like" switch and it is
  // rendered by AppearanceCard, so it rides in this slice rather than
  // making the card subscribe to a second one.
  | 'showPracticeOnHome'
  // The launch run, rendered by AppearanceCard too.
  | 'launchAnimation'
  | 'showTilawahOnToday'
  // Minimal — one thing per screen; AppearanceCard's switch.
  | 'minimalUi'
  | 'minimalTabIcons'
>;

export type LocationSlice = Pick<
  PrayerAppSettings,
  | 'locationMode'
  | 'manualLatitude'
  | 'manualLongitude'
  | 'manualLocationLabel'
  | 'lastFetchedLatitude'
  | 'lastFetchedLongitude'
  | 'autoLocationLabel'
  | 'locationOnboardingComplete'
  | 'locationPresets'
  | 'activeLocationPresetId'
  // Each location's own source, shown in the location lists.
  | 'locationProviders'
  | 'dataProvider'
  | 'dataProviderAuto'
  // Automatic's source near a place Diyanet lists depends on it (`effectiveProvider.ts`).
  | 'calculationMethod'
>;

export type NotificationsSlice = Pick<
  PrayerAppSettings,
  | 'notificationsEnabled'
  | 'prePrayerReminderMinutes'
  | 'prePrayerReminderSoundToken'
  | 'notificationSound'
  | 'adhanUsesAlarmStream'
  | 'adhanKeepsPlaying'
  | 'prayerAlertFullScreen'
  | 'sunriseEnabled'
  | 'islamicMidnightEnabled'
  | 'lastThirdEnabled'
  | 'firstThirdEnabled'
  | 'ishraqEnabled'
  | 'ishraqRule'
  | 'malikiSecondTimesEnabled'
  | 'endOfDayLogReminderEnabled'
  | 'ramadanAskNotify'
  | 'ramadanFastLogAlert'
  | 'ramadanSuhoorAlert'
  | 'ramadanSuhoorLeadMinutes'
  | 'ramadanOddNightAlert'
  | 'fastMakeUpReminder'
  | 'logLateByClock'
  | 'clearAlertsWhenPrayed'
  | 'morningDuaReminderEnabled'
  | 'eveningDuaReminderEnabled'
  | 'ayahOfDayEnabled'
  | 'ayahOfDayHour'
  | 'ayahOfDayMinute'
  | 'khatmahReminderEnabled'
  | 'khatmahReminderHour'
  | 'khatmahReminderMinute'
  | 'hifzReminderEnabled'
  | 'hifzReminderHour'
  | 'hifzReminderMinute'
  | 'hadithOfDayEnabled'
  | 'hadithOfDayHour'
  | 'hadithOfDayMinute'
  | 'hadithPlanReminderEnabled'
  | 'hadithPlanReminderHour'
  | 'hadithPlanReminderMinute'
  | 'kahfReminderEnabled'
  | 'kahfReminderHour'
  | 'kahfReminderMinute'
  | 'dhikrReminders'
  | 'mulkReminderEnabled'
  | 'mulkReminderHour'
  | 'mulkReminderMinute'
>;

export type DataSourceSlice = Pick<
  PrayerAppSettings,
  'dataProvider' | 'dataProviderAuto' | 'calculationMethod' | 'school' | 'madhab'
>;

export type WidgetSlice = Pick<
  PrayerAppSettings,
  | 'androidWidgetBackgroundOpacity'
  | 'androidWidgetBackgroundMode'
  | 'androidWidgetBackgroundCustomHex'
  | 'androidWidgetHighlightOwn'
  | 'androidWidgetTextAccent'
  | 'widgetHighlightId'
  | 'widgetHighlightCustomHex'
  | 'androidWidgetTextColor'
  | 'androidWidgetShowLocation'
  | 'androidWidgetShowCountdown'
  | 'androidWidgetShowTable'
  | 'androidWidgetTimeScale'
  | 'widgetSinceAdhanMinutes'
>;

export type LiveActivitySlice = Pick<
  PrayerAppSettings,
  | 'liveActivityEnabled'
  | 'liveActivityCompactMode'
  | 'liveActivityShowSunrise'
  | 'liveActivityShowHijri'
  | 'liveActivityShowLocation'
  | 'liveActivityDesign'
  | 'liveActivityLockButton'
  | 'liveActivityShowBeforeMinutes'
>;

type SliceCtxValue<S> = {
  slice: S;
  /** Partial update against this slice only. */
  update: (patch: Partial<S>) => void;
  hydrated: boolean;
};

// ── Contexts ──────────────────────────────────────────────────────────────

type Ctx = {
  settings: PrayerAppSettings;
  hydrated: boolean;
  updateSettings: (patch: Partial<PrayerAppSettings>) => void;
};

const PrayerSettingsContext = createContext<Ctx | null>(null);
/** The same value for the readers that name their settings; the object never changes, so it draws nothing by itself. */
type SettingsStore = { now: () => Ctx; subscribe: (l: () => void) => () => void };
const SettingsStoreContext = createContext<SettingsStore | null>(null);
const AppearanceContext = createContext<SliceCtxValue<AppearanceSlice> | null>(null);
const LocationContext = createContext<SliceCtxValue<LocationSlice> | null>(null);
const NotificationsContext = createContext<SliceCtxValue<NotificationsSlice> | null>(null);
const DataSourceContext = createContext<SliceCtxValue<DataSourceSlice> | null>(null);
const WidgetContext = createContext<SliceCtxValue<WidgetSlice> | null>(null);
const LiveActivityContext = createContext<SliceCtxValue<LiveActivitySlice> | null>(null);

// ── Provider ──────────────────────────────────────────────────────────────

export function PrayerSettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] =
    useState<PrayerAppSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    // The Sky theme's remembered sky alongside: the first hydrated render
    // is then painted in the hour's colours, not the night's and then the
    // hour's — one render of every screen, not two (theme/skyTheme.ts).
    // And the clocks' record (prayer/timezoneShift.ts): asked for now, so
    // the first load's check does not queue behind the cache's reads.
    // The launch's five small records, from the fast store (boot/launchReads.ts).
    primeLaunchReads();
    primeTimezoneShift();
    // And Today's settled sizes (screens/home/todayLayoutMemory.ts), so the
    // first frame is laid out as the last launch's last was.
    Promise.all([loadSettings(), restoreSkyTheme(), primeTodayLayout(), primeDayWords()])
      .then(([loaded]) => {
        // The Sky theme's colours before the first painted render.
        setSkyVariant(loaded.skyVariant);
        setSettings(loaded);
      })
      .finally(() => {
        bootMark('settings');
        setHydrated(true);
      });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void i18n.changeLanguage(settings.language).then(() => {
      // AFTER the language, and on every change of either.
      //
      // The farḍ at dawn is Ṣubḥ under the Mālikī reckoning (#22), and
      // that is applied as an override on the string `prayer.Fajr`
      // resolves to rather than as a second key threaded through the
      // twenty-nine places that ask for it — see prayer/madhab.ts. The
      // override lives in one language's bundle, so a language change
      // loads an untouched one and it has to be re-applied.
      applyMadhabNaming(i18n, settings.madhab, settings.language);
    });
  }, [hydrated, settings.language, settings.madhab]);

  // The widget and Live Activity payloads are built outside React and
  // cannot subscribe to this context, so the clock preference is mirrored
  // into a module singleton beside `i18n` — see `utils/activeClock.ts`.
  // Set before hydration too: the default is what the first payload of a
  // cold start would be built with anyway.
  useEffect(() => {
    setActiveClockFormat(settings.clockFormat);
  }, [settings.clockFormat]);

  // And the few settings a crash report names (`crash/settingsSummary.ts`),
  // kept where the exception handler can reach them without React.
  useEffect(() => {
    setCrashContext('settings', crashSettingsSummary(settings));
  }, [settings]);

  // The same for the language hadith are read in (`hadith/hadithLang.ts`).
  useEffect(() => {
    setHadithLanguage(settings.hadithLanguage);
  }, [settings.hadithLanguage]);

  // …and for the tabs asked to be in Arabic (`i18n/arabicPages.ts`).
  useEffect(() => {
    setArabicPages({ quran: settings.quranInArabic, dhikr: settings.dhikrInArabic });
  }, [settings.quranInArabic, settings.dhikrInArabic]);

  // Issue #111: the widgets' "time since the adhan" travels in their
  // payload, so a change has to reach them now, not at the next prayer.
  // Mirrored for the payload builder like the clock above; the first
  // hydrated value is the launch republish's, so only a change republishes.
  const sinceAdhanSeen = useRef<number | null>(null);
  useEffect(() => {
    setWidgetSinceAdhanMinutes(settings.widgetSinceAdhanMinutes);
    if (!hydrated) return;
    const before = sinceAdhanSeen.current;
    sinceAdhanSeen.current = settings.widgetSinceAdhanMinutes;
    if (before != null && before !== settings.widgetSinceAdhanMinutes) {
      // Required here, not imported: the provider is on the launch path and
      // the payload builder need not be.
      const { republishWidgetPayload } = require('../widget/republishWidgetPayload') as typeof import('../widget/republishWidgetPayload');
      void republishWidgetPayload('settings');
    }
  }, [hydrated, settings.widgetSinceAdhanMinutes]);

  // The full-screen alert paints itself in the Sky theme's mood when the
  // app wears it; the scheduler runs outside React, so the answer is
  // mirrored for it the same way the clock format is.
  const alarmWhere = resolveCoordsFromSettings(settings);
  const alarmLat = alarmWhere?.latitude;
  const alarmLon = alarmWhere?.longitude;
  useEffect(() => {
    setSkyVariant(settings.skyVariant);
    setFullScreenAlarmSkyTheme(
      settings.appearance === 'sky',
      settings.skyVariant,
      alarmLat != null && alarmLon != null ? { latitude: alarmLat, longitude: alarmLon } : null,
    );
  }, [settings.appearance, settings.skyVariant, alarmLat, alarmLon]);

  const updateSettings = useCallback((patch: Partial<PrayerAppSettings>) => {
    setSettings(prev => {
      // Each location keeps its own prayer-time source (`locationProviders.ts`):
      // a change of location brings its choice in, a change of source stays
      // with the location it was made for.
      // Minimal comes on in the Vibrant sky, and never wears a colour
      // theme or the system's colours (settings/minimalLook.ts).
      const next = minimalLook(enteringMinimal(prev, applyLocationProviders(prev, patch)));
      // The last GPS fix (`lastFetched*`, `autoLocationLabel`) survives a
      // mode switch on purpose. It used to be wiped here so automatic
      // never briefly showed a saved city's times — but the only reason it
      // could have was that Home wrote the MANUAL coordinates into these
      // fields; it no longer does (see the persist effect in HomeScreen).
      // Now they are always the last place the phone was, and keeping them
      // is what lets "My location" show that place at once, while a fresh
      // fix lands, instead of a blank screen for the whole GPS round trip —
      // the same last-known-first behaviour a cold start has always had.
      saveSettings(next).catch(e => console.error('Failed to save settings', e));
      return next;
    });
  }, []);

  // ── Slice memoisation. Each slice's value object only gets a new identity
  //    when one of ITS fields changes. The consumer subscribed via the narrow
  //    hook below sees a stable value when other slices change → no re-render.

  const appearance = useMemo<AppearanceSlice>(
    () => ({
      appearance: settings.appearance,
      useSystemDynamicTheme: settings.useSystemDynamicTheme,
      pureBlackDark: settings.pureBlackDark,
      language: settings.language,
      clockFormat: settings.clockFormat,
      hadithLanguage: settings.hadithLanguage,
      quranInArabic: settings.quranInArabic,
      dhikrInArabic: settings.dhikrInArabic,
      appAccentId: settings.appAccentId,
      appAccentCustomHex: settings.appAccentCustomHex,
      tintedSurfaces: settings.tintedSurfaces,
      skyVariant: settings.skyVariant,
      heroLook: settings.heroLook,
      savedAccentColors: settings.savedAccentColors,
      showPracticeOnHome: settings.showPracticeOnHome,
      launchAnimation: settings.launchAnimation,
      showTilawahOnToday: settings.showTilawahOnToday,
      minimalUi: settings.minimalUi,
      minimalTabIcons: settings.minimalTabIcons,
    }),
    [
      settings.appearance,
      settings.useSystemDynamicTheme,
      settings.pureBlackDark,
      settings.language,
      settings.clockFormat,
      settings.hadithLanguage,
      settings.quranInArabic,
      settings.dhikrInArabic,
      settings.appAccentId,
      settings.appAccentCustomHex,
      settings.tintedSurfaces,
      settings.skyVariant,
      settings.heroLook,
      settings.savedAccentColors,
      settings.showPracticeOnHome,
      settings.launchAnimation,
      settings.showTilawahOnToday,
      settings.minimalUi,
      settings.minimalTabIcons,
    ],
  );

  const location = useMemo<LocationSlice>(
    () => ({
      locationMode: settings.locationMode,
      manualLatitude: settings.manualLatitude,
      manualLongitude: settings.manualLongitude,
      manualLocationLabel: settings.manualLocationLabel,
      lastFetchedLatitude: settings.lastFetchedLatitude,
      lastFetchedLongitude: settings.lastFetchedLongitude,
      autoLocationLabel: settings.autoLocationLabel,
      locationOnboardingComplete: settings.locationOnboardingComplete,
      locationPresets: settings.locationPresets,
      activeLocationPresetId: settings.activeLocationPresetId,
      locationProviders: settings.locationProviders,
      dataProvider: settings.dataProvider,
      dataProviderAuto: settings.dataProviderAuto,
      calculationMethod: settings.calculationMethod,
    }),
    [
      settings.locationMode,
      settings.manualLatitude,
      settings.manualLongitude,
      settings.manualLocationLabel,
      settings.lastFetchedLatitude,
      settings.lastFetchedLongitude,
      settings.autoLocationLabel,
      settings.locationOnboardingComplete,
      settings.locationPresets,
      settings.activeLocationPresetId,
      settings.calculationMethod,
      settings.locationProviders,
      settings.dataProvider,
      settings.dataProviderAuto,
    ],
  );

  const notifications = useMemo<NotificationsSlice>(
    () => ({
      notificationsEnabled: settings.notificationsEnabled,
      prePrayerReminderMinutes: settings.prePrayerReminderMinutes,
      prePrayerReminderSoundToken: settings.prePrayerReminderSoundToken,
      notificationSound: settings.notificationSound,
      adhanUsesAlarmStream: settings.adhanUsesAlarmStream,
      adhanKeepsPlaying: settings.adhanKeepsPlaying,
      prayerAlertFullScreen: settings.prayerAlertFullScreen,
      sunriseEnabled: settings.sunriseEnabled,
      islamicMidnightEnabled: settings.islamicMidnightEnabled,
      lastThirdEnabled: settings.lastThirdEnabled,
      firstThirdEnabled: settings.firstThirdEnabled,
      ishraqEnabled: settings.ishraqEnabled,
      ishraqRule: settings.ishraqRule,
      malikiSecondTimesEnabled: settings.malikiSecondTimesEnabled,
      endOfDayLogReminderEnabled: settings.endOfDayLogReminderEnabled,
      ramadanAskNotify: settings.ramadanAskNotify,
      ramadanFastLogAlert: settings.ramadanFastLogAlert,
      ramadanSuhoorAlert: settings.ramadanSuhoorAlert,
      ramadanSuhoorLeadMinutes: settings.ramadanSuhoorLeadMinutes,
      ramadanOddNightAlert: settings.ramadanOddNightAlert,
      fastMakeUpReminder: settings.fastMakeUpReminder,
      logLateByClock: settings.logLateByClock,
      clearAlertsWhenPrayed: settings.clearAlertsWhenPrayed,
      morningDuaReminderEnabled: settings.morningDuaReminderEnabled,
      eveningDuaReminderEnabled: settings.eveningDuaReminderEnabled,
      ayahOfDayEnabled: settings.ayahOfDayEnabled,
      ayahOfDayHour: settings.ayahOfDayHour,
      ayahOfDayMinute: settings.ayahOfDayMinute,
      khatmahReminderEnabled: settings.khatmahReminderEnabled,
      khatmahReminderHour: settings.khatmahReminderHour,
      khatmahReminderMinute: settings.khatmahReminderMinute,
      hifzReminderEnabled: settings.hifzReminderEnabled,
      hifzReminderHour: settings.hifzReminderHour,
      hifzReminderMinute: settings.hifzReminderMinute,
      hadithOfDayEnabled: settings.hadithOfDayEnabled,
      hadithOfDayHour: settings.hadithOfDayHour,
      hadithOfDayMinute: settings.hadithOfDayMinute,
      hadithPlanReminderEnabled: settings.hadithPlanReminderEnabled,
      hadithPlanReminderHour: settings.hadithPlanReminderHour,
      hadithPlanReminderMinute: settings.hadithPlanReminderMinute,
      kahfReminderEnabled: settings.kahfReminderEnabled,
      kahfReminderHour: settings.kahfReminderHour,
      kahfReminderMinute: settings.kahfReminderMinute,
      dhikrReminders: settings.dhikrReminders,
      mulkReminderEnabled: settings.mulkReminderEnabled,
      mulkReminderHour: settings.mulkReminderHour,
      mulkReminderMinute: settings.mulkReminderMinute,
    }),
    [
      settings.notificationsEnabled,
      settings.prePrayerReminderMinutes,
      settings.prePrayerReminderSoundToken,
      settings.notificationSound,
      settings.adhanUsesAlarmStream,
      settings.adhanKeepsPlaying,
      settings.prayerAlertFullScreen,
      settings.sunriseEnabled,
      settings.islamicMidnightEnabled,
      settings.lastThirdEnabled,
      settings.firstThirdEnabled,
      settings.ishraqEnabled,
      settings.ishraqRule,
      settings.malikiSecondTimesEnabled,
      settings.endOfDayLogReminderEnabled,
      settings.ramadanAskNotify,
      settings.ramadanFastLogAlert,
      settings.ramadanSuhoorAlert,
      settings.ramadanSuhoorLeadMinutes,
      settings.ramadanOddNightAlert,
      settings.fastMakeUpReminder,
      settings.logLateByClock,
      settings.clearAlertsWhenPrayed,
      settings.morningDuaReminderEnabled,
      settings.eveningDuaReminderEnabled,
      settings.ayahOfDayEnabled,
      settings.ayahOfDayHour,
      settings.ayahOfDayMinute,
      settings.khatmahReminderEnabled,
      settings.khatmahReminderHour,
      settings.khatmahReminderMinute,
      settings.hifzReminderEnabled,
      settings.hifzReminderHour,
      settings.hifzReminderMinute,
      settings.hadithOfDayEnabled,
      settings.hadithOfDayHour,
      settings.hadithOfDayMinute,
      settings.hadithPlanReminderEnabled,
      settings.hadithPlanReminderHour,
      settings.hadithPlanReminderMinute,
      settings.kahfReminderEnabled,
      settings.kahfReminderHour,
      settings.kahfReminderMinute,
      settings.mulkReminderEnabled,
      settings.mulkReminderHour,
      settings.mulkReminderMinute,
      settings.dhikrReminders,
    ],
  );

  const dataSource = useMemo<DataSourceSlice>(
    () => ({
      dataProvider: settings.dataProvider,
      dataProviderAuto: settings.dataProviderAuto,
      calculationMethod: settings.calculationMethod,
      school: settings.school,
      madhab: settings.madhab,
    }),
    [
      settings.dataProvider,
      settings.dataProviderAuto,
      settings.calculationMethod,
      settings.school,
      settings.madhab,
    ],
  );

  const widget = useMemo<WidgetSlice>(
    () => ({
      androidWidgetBackgroundOpacity: settings.androidWidgetBackgroundOpacity,
      androidWidgetBackgroundMode: settings.androidWidgetBackgroundMode,
      androidWidgetBackgroundCustomHex: settings.androidWidgetBackgroundCustomHex,
      androidWidgetHighlightOwn: settings.androidWidgetHighlightOwn,
      androidWidgetTextAccent: settings.androidWidgetTextAccent,
      widgetHighlightId: settings.widgetHighlightId,
      widgetHighlightCustomHex: settings.widgetHighlightCustomHex,
      androidWidgetTextColor: settings.androidWidgetTextColor,
      androidWidgetShowLocation: settings.androidWidgetShowLocation,
      androidWidgetShowCountdown: settings.androidWidgetShowCountdown,
      androidWidgetShowTable: settings.androidWidgetShowTable,
      androidWidgetTimeScale: settings.androidWidgetTimeScale,
      widgetSinceAdhanMinutes: settings.widgetSinceAdhanMinutes,
    }),
    [
      settings.androidWidgetBackgroundOpacity,
      settings.androidWidgetBackgroundMode,
      settings.androidWidgetBackgroundCustomHex,
      settings.androidWidgetHighlightOwn,
      settings.androidWidgetTextAccent,
      settings.widgetHighlightId,
      settings.widgetHighlightCustomHex,
      settings.androidWidgetTextColor,
      settings.androidWidgetShowLocation,
      settings.androidWidgetShowCountdown,
      settings.androidWidgetShowTable,
      settings.androidWidgetTimeScale,
      settings.widgetSinceAdhanMinutes,
    ],
  );

  const liveActivity = useMemo<LiveActivitySlice>(
    () => ({
      liveActivityEnabled: settings.liveActivityEnabled,
      liveActivityCompactMode: settings.liveActivityCompactMode,
      liveActivityShowSunrise: settings.liveActivityShowSunrise,
      liveActivityShowHijri: settings.liveActivityShowHijri,
      liveActivityShowLocation: settings.liveActivityShowLocation,
      liveActivityDesign: settings.liveActivityDesign,
      liveActivityLockButton: settings.liveActivityLockButton,
      liveActivityShowBeforeMinutes: settings.liveActivityShowBeforeMinutes,
    }),
    [
      settings.liveActivityEnabled,
      settings.liveActivityCompactMode,
      settings.liveActivityShowSunrise,
      settings.liveActivityShowHijri,
      settings.liveActivityShowLocation,
      settings.liveActivityDesign,
      settings.liveActivityLockButton,
      settings.liveActivityShowBeforeMinutes,
    ],
  );

  // The narrow `update` callbacks are stable because `updateSettings` is
  // stable. They simply forward to the root updater.
  const appearanceCtx = useMemo<SliceCtxValue<AppearanceSlice>>(
    () => ({ slice: appearance, update: updateSettings, hydrated }),
    [appearance, updateSettings, hydrated],
  );
  const locationCtx = useMemo<SliceCtxValue<LocationSlice>>(
    () => ({ slice: location, update: updateSettings, hydrated }),
    [location, updateSettings, hydrated],
  );
  const notificationsCtx = useMemo<SliceCtxValue<NotificationsSlice>>(
    () => ({ slice: notifications, update: updateSettings, hydrated }),
    [notifications, updateSettings, hydrated],
  );
  const dataSourceCtx = useMemo<SliceCtxValue<DataSourceSlice>>(
    () => ({ slice: dataSource, update: updateSettings, hydrated }),
    [dataSource, updateSettings, hydrated],
  );
  const widgetCtx = useMemo<SliceCtxValue<WidgetSlice>>(
    () => ({ slice: widget, update: updateSettings, hydrated }),
    [widget, updateSettings, hydrated],
  );
  const liveActivityCtx = useMemo<SliceCtxValue<LiveActivitySlice>>(
    () => ({ slice: liveActivity, update: updateSettings, hydrated }),
    [liveActivity, updateSettings, hydrated],
  );

  // The Hijri calendar is module state (`hijri/calendar.ts`) so that code
  // with no React around it reads the same one. Set after the render that
  // changed it; screens printing a Hijri date re-render through
  // `useHijriCalendarVersion`.
  useEffect(() => {
    // Automatic follows the source, which follows the place.
    applyHijriCalendarSettings(settings);
    setHijriDateFromMaghrib(settings.hijriDateFromMaghrib);
    setHijriUserMonthStarts(settings.hijriUserMonthStarts);
    setRamadanConfirmEdges(settings.ramadanConfirmEdges);
    setCarShowsNextPrayer(settings.carShowNextPrayer);
    // The fields Automatic reads (the source and the place), not the whole settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settings.carShowNextPrayer,
    settings.hijriCalendar,
    settings.hijriAdjustDays,
    settings.dataProviderAuto,
    settings.dataProvider,
    settings.calculationMethod,
    settings.locationMode,
    settings.manualLatitude,
    settings.manualLongitude,
    settings.lastFetchedLatitude,
    settings.lastFetchedLongitude,
    settings.hijriDateFromMaghrib,
    settings.hijriUserMonthStarts,
    settings.ramadanConfirmEdges,
  ]);

  // Whose announcement is followed: the setting, and — on Automatic —
  // the country of the location in use (`hijri/authorities.ts`).
  useEffect(() => {
    applyAnnouncementSettings(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settings.hijriAnnouncementAuthority,
    settings.locationMode,
    settings.manualLatitude,
    settings.manualLongitude,
    settings.lastFetchedLatitude,
    settings.lastFetchedLongitude,
  ]);

  const fullValue = useMemo<Ctx>(
    () => ({ settings, hydrated, updateSettings }),
    [settings, hydrated, updateSettings],
  );

  const [{ store, publish }] = useState(() => {
    let value = fullValue;
    const listeners = new Set<() => void>();
    return {
      store: {
        now: () => value,
        subscribe: (l: () => void) => {
          listeners.add(l);
          return () => void listeners.delete(l);
        },
      } satisfies SettingsStore,
      publish: (next: Ctx) => {
        if (next === value) return;
        value = next;
        listeners.forEach(l => l());
      },
    };
  });
  // Before the frame is painted: whoever reads by name draws in the same one.
  useLayoutEffect(() => publish(fullValue), [publish, fullValue]);

  return (
    <SettingsStoreContext.Provider value={store}>
    <PrayerSettingsContext.Provider value={fullValue}>
      <AppearanceContext.Provider value={appearanceCtx}>
        <LocationContext.Provider value={locationCtx}>
          <NotificationsContext.Provider value={notificationsCtx}>
            <DataSourceContext.Provider value={dataSourceCtx}>
              <WidgetContext.Provider value={widgetCtx}>
                <LiveActivityContext.Provider value={liveActivityCtx}>
                  {/* The palette, resolved once for every consumer below
                      (theme/appPaletteContext.tsx). */}
                  <AppPaletteProvider settings={settings}>{children}</AppPaletteProvider>
                </LiveActivityContext.Provider>
              </WidgetContext.Provider>
            </DataSourceContext.Provider>
          </NotificationsContext.Provider>
        </LocationContext.Provider>
      </AppearanceContext.Provider>
    </PrayerSettingsContext.Provider>
    </SettingsStoreContext.Provider>
  );
}

// ── Hooks ─────────────────────────────────────────────────────────────────

/**
 * The settings named, and only those: what calls this draws again when one
 * of them changes, or when the settings are first read from the phone, and
 * not for any other. With none named, for a caller that only writes.
 *
 * The names are the type: a setting read and not named does not compile.
 */
export function usePrayerSettings<K extends keyof PrayerAppSettings = never>(
  ...keys: readonly K[]
): { settings: Pick<PrayerAppSettings, K>; hydrated: boolean; updateSettings: Ctx['updateSettings'] } {
  const store = useContext(SettingsStoreContext);
  if (!store) {
    throw new Error('usePrayerSettings must be used within PrayerSettingsProvider');
  }
  const [read] = useState(() => {
    let last: { from: Ctx; picked: { settings: Pick<PrayerAppSettings, K>; hydrated: boolean; updateSettings: Ctx['updateSettings'] } } | null = null;
    return (now: Ctx) => {
      if (last?.from === now) return last.picked;
      const was = last?.picked;
      if (
        was &&
        was.hydrated === now.hydrated &&
        was.updateSettings === now.updateSettings &&
        keys.every(k => Object.is(was.settings[k], now.settings[k]))
      ) {
        last = { from: now, picked: was };
        return was;
      }
      const settings = {} as Pick<PrayerAppSettings, K>;
      for (const k of keys) settings[k] = now.settings[k];
      last = { from: now, picked: { settings, hydrated: now.hydrated, updateSettings: now.updateSettings } };
      return last.picked;
    };
  });
  return useSyncExternalStore(store.subscribe, () => read(store.now()));
}

/** Reads the settings as they are when it is called: for a press that needs all of them, without drawing for any. */
export function usePrayerSettingsNow(): () => PrayerAppSettings {
  const store = useContext(SettingsStoreContext);
  if (!store) {
    throw new Error('usePrayerSettingsNow must be used within PrayerSettingsProvider');
  }
  const [now] = useState(() => () => store.now().settings);
  return now;
}

/**
 * All of them: draws again on ANY change. For the few whose subject is the
 * whole — the day's times, the alerts, a switch that writes them all and
 * starts the app again. `__tests__/settingsReadNarrowly.test.ts` has the
 * list, which only grows shorter.
 */
export function useAllPrayerSettings(): Ctx {
  const ctx = useContext(PrayerSettingsContext);
  if (!ctx) {
    throw new Error('useAllPrayerSettings must be used within PrayerSettingsProvider');
  }
  return ctx;
}

/**
 * The settings, or the defaults if there is no provider above.
 *
 * For a reader that is a DETAIL of a screen rather than its subject — how
 * big to draw a paragraph, say. `usePrayerSettings` throws, correctly: a
 * screen whose whole job is a setting should not silently show a default
 * and let somebody save over their own answer. But a component that only
 * reads one number should not be able to take a screen down over it, and
 * the honest answer without a provider is the shipped value.
 *
 * `updateSettings` is then a no-op rather than a crash — there is nowhere
 * to write to, which the caller cannot do anything about either.
 */
export function usePrayerSettingsOrDefaults(): Ctx {
  const ctx = useContext(PrayerSettingsContext);
  return ctx ?? FALLBACK_CTX;
}

const FALLBACK_CTX: Ctx = {
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
  hydrated: false,
};

function useSliceCtx<S>(
  ctx: React.Context<SliceCtxValue<S> | null>,
  name: string,
): SliceCtxValue<S> {
  const value = useContext(ctx);
  if (!value) {
    throw new Error(`${name} must be used within PrayerSettingsProvider`);
  }
  return value;
}

/** Subscribe only to appearance fields (theme, dynamic colors, OLED, language). */
export function useAppearanceSettings() {
  return useSliceCtx(AppearanceContext, 'useAppearanceSettings');
}

/**
 * The appearance slice, or null outside the provider — for chrome that
 * reads one switch and should not take a screen down without one (the
 * tab bar, drawn in tests on its own); see `usePrayerSettingsOrDefaults`.
 */
export function useAppearanceSliceOrNull(): AppearanceSlice | null {
  return useContext(AppearanceContext)?.slice ?? null;
}

/** Subscribe only to location fields (mode, manual coords, last-fetched, onboarding). */
export function useLocationSettings() {
  return useSliceCtx(LocationContext, 'useLocationSettings');
}

/** Subscribe only to notifications fields (enabled, sound, pre-prayer minutes). */
export function useNotificationsSettings() {
  return useSliceCtx(NotificationsContext, 'useNotificationsSettings');
}

/** Subscribe only to data-source fields (provider, method, madhab). */
export function useDataSourceSettings() {
  return useSliceCtx(DataSourceContext, 'useDataSourceSettings');
}

/** Subscribe only to widget fields (opacity, highlight color). */
export function useWidgetSettings() {
  return useSliceCtx(WidgetContext, 'useWidgetSettings');
}

/** Subscribe only to live-activity fields (enabled flag + display options). */
export function useLiveActivitySettings() {
  return useSliceCtx(LiveActivityContext, 'useLiveActivitySettings');
}
