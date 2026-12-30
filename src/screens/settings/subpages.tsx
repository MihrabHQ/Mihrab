/**
 * The settings sections, in one list.
 *
 * The index renders it and the root navigator registers it, so a section
 * cannot exist on one and not the other — which is the failure mode of a
 * settings screen split into pages: a card that is still in the codebase
 * but no longer reachable from anywhere.
 */
import type { ComponentType } from 'react';
import { Platform, type ColorValue } from 'react-native';
import { liveActivityHere } from '../../liveActivity/liveActivityHere';
import type { RootStackParamList } from '../../navigation/types';
import {
  AboutIcon,
  AppearanceIcon,
  DevicesIcon,
  DownloadsIcon,
  HadithIcon,
  LocationIcon,
  LogIcon,
  NotificationsIcon,
  PrayerTimesIcon,
  QuranIcon,
  WidgetsIcon,
} from './SettingsSectionIcons';
import { IS_WEB_APP } from '../../config/webApp';
import { hasFolderPicker } from '../../sync/folderAccess';
import type { TextKey } from '../../i18n/textKey';

export type SettingsSubpageRoute = Extract<
  keyof RootStackParamList,
  `Settings${string}`
>;

/**
 * A page that hangs off a section rather than off the index.
 *
 * Some sections are a page and a half — Notifications was four unrelated
 * families in one scroll, and by the fourth nobody had read the second.
 * A nested page is how a family moves out without leaving the section
 * that owns it: it is registered on the same stack, it is NOT on the
 * settings index, and the only way in is the row its parent draws for
 * it. `NestedPageRows` draws those rows from this same list, so a page
 * declared here is reachable by construction.
 */
export type SettingsNestedPage = {
  route: SettingsSubpageRoute;
  titleKey: TextKey;
  blurbKey: TextKey;
  /** The page, required when first opened — see RegisteredSettingsPage. */
  getComponent: () => ComponentType<Record<string, never>>;
  /**
   * Platforms the page has anything on. Absent = all. Off the others it is
   * neither registered nor given a row — the same rule as a section's.
   */
  platforms?: ReadonlyArray<typeof Platform.OS>;
};

export type SettingsSubpage = {
  route: SettingsSubpageRoute;
  /** i18n key for the page's own header title. */
  titleKey: TextKey;
  /** i18n key for the one line under it on the index. */
  blurbKey: TextKey;
  Icon: ComponentType<{ size?: number; color: ColorValue }>;
  getComponent: () => ComponentType<Record<string, never>>;
  /**
   * Platforms this section has anything to say on. Absent = all of them.
   *
   * A section is dropped from BOTH the index and the navigator together,
   * which is the whole reason this list exists — a route registered but
   * not listed is a page you can only reach by accident, and a row listed
   * but not registered crashes on tap.
   */
  platforms?: ReadonlyArray<typeof Platform.OS>;
  /** Pages that hang off this section instead of off the index. */
  children?: readonly SettingsNestedPage[];
  /**
   * The page draws its own scroller under the native stack header instead
   * of sitting in `SettingsPage`. Devices is the pairing screen, which
   * was a page of its own long before it was a section and scrolls to the
   * code field and the pairing dialog itself.
   */
  nativeHeader?: boolean;
};

const ALL_SUBPAGES: readonly SettingsSubpage[] = [
  {
    route: 'SettingsPrayerTimes',
    titleKey: 'settings.sectionPrayerTimes',
    blurbKey: 'settings.sectionPrayerTimesBlurb',
    Icon: PrayerTimesIcon,
    getComponent: () => (require('./pages/PrayerTimesSettingsScreen') as typeof import('./pages/PrayerTimesSettingsScreen')).PrayerTimesSettingsScreen,
    children: [
      // Which times the day's table holds beside the five: a question
      // about the prayer times, asked under Notifications until now
      // because each can also be announced.
      {
        route: 'SettingsExtraTimes',
        titleKey: 'settings.additionalTimes',
        blurbKey: 'settings.additionalTimesBlurb',
        getComponent: () => (require('./pages/ExtraTimesSettingsScreen') as typeof import('./pages/ExtraTimesSettingsScreen')).ExtraTimesSettingsScreen,
      },
      // A mosque that prays by times of its own: loaded from a file.
      {
        route: 'SettingsOwnTimetable',
        titleKey: 'ownTimetable.title',
        blurbKey: 'ownTimetable.blurb',
        getComponent: () => (require('./pages/OwnTimetableSettingsScreen') as typeof import('./pages/OwnTimetableSettingsScreen')).OwnTimetableSettingsScreen,
      },
      // The date, as against the clock: the Hijri day and Ramadan's.
      {
        route: 'SettingsCalendar',
        titleKey: 'settings.calendarRamadan',
        blurbKey: 'settings.calendarRamadanBlurb',
        getComponent: () => (require('./pages/CalendarSettingsScreen') as typeof import('./pages/CalendarSettingsScreen')).CalendarSettingsScreen,
      },
    ],
  },
  {
    route: 'SettingsNotifications',
    titleKey: 'settings.sectionNotifications',
    blurbKey: 'settings.sectionNotificationsBlurb',
    Icon: NotificationsIcon,
    getComponent: () => (require('./pages/NotificationSettingsScreen') as typeof import('./pages/NotificationSettingsScreen')).NotificationSettingsScreen,
    children: [
      {
        route: 'SettingsPrayerSounds',
        titleKey: 'settings.prayerSounds',
        blurbKey: 'settings.prayerSoundsBlurb',
        getComponent: () => (require('./pages/PrayerSoundsSettingsScreen') as typeof import('./pages/PrayerSoundsSettingsScreen')).PrayerSoundsSettingsScreen,
      },
      {
        route: 'SettingsDailyReminders',
        titleKey: 'settings.dailyReminders',
        blurbKey: 'settings.dailyRemindersBlurb',
        getComponent: () => (require('./pages/DailyRemindersSettingsScreen') as typeof import('./pages/DailyRemindersSettingsScreen')).DailyRemindersSettingsScreen,
      },
      {
        route: 'SettingsDhikrReminders',
        titleKey: 'dhikr.remindersTitle',
        blurbKey: 'dhikr.remindersBlurb',
        getComponent: () => (require('./pages/DhikrRemindersSettingsScreen') as typeof import('./pages/DhikrRemindersSettingsScreen')).DhikrRemindersSettingsScreen,
      },
      {
        // Do Not Disturb around the prayers: Android only (issue #60).
        route: 'SettingsPrayerSilence',
        platforms: ['android'],
        titleKey: 'settings.silenceTitle',
        blurbKey: 'settings.silenceBlurb',
        getComponent: () => (require('./pages/PrayerSilenceSettingsScreen') as typeof import('./pages/PrayerSilenceSettingsScreen')).PrayerSilenceSettingsScreen,
      },
    ],
  },
  {
    route: 'SettingsLocation',
    titleKey: 'settings.sectionLocation',
    blurbKey: 'settings.sectionLocationBlurb',
    Icon: LocationIcon,
    getComponent: () => (require('./pages/LocationSettingsScreen') as typeof import('./pages/LocationSettingsScreen')).LocationSettingsScreen,
  },
  {
    route: 'SettingsAppearance',
    titleKey: 'settings.sectionAppearance',
    blurbKey: 'settings.sectionAppearanceBlurb',
    Icon: AppearanceIcon,
    getComponent: () => (require('./pages/AppearanceSettingsScreen') as typeof import('./pages/AppearanceSettingsScreen')).AppearanceSettingsScreen,
    children: [
      {
        // Reached from the Appearance page only where the icon can be
        // changed (Android, native/MihrabAppIcon.ts).
        route: 'SettingsAppIcon',
        titleKey: 'appIcon.title',
        blurbKey: 'appIcon.blurb',
        getComponent: () => (require('./pages/AppIconSettingsScreen') as typeof import('./pages/AppIconSettingsScreen')).AppIconSettingsScreen,
      },
    ],
  },
  {
    /**
     * Its own row because "widget" is the word someone hunting for these
     * scans the index for, and the prayer-times widget's options are a
     * page's worth. Android only until #111 gave iOS's widgets a setting
     * of their own (time since the adhan).
     */
    route: 'SettingsWidgets',
    // Phones, tablets and the Mac. Windows and Linux have no widgets.
    platforms: ['ios', 'android'],
    // The Live Activity is here too, and the name says so: under plain
    // "Widgets" it was somewhere nobody looked. A Mac before 27.3 has the widgets alone.
    titleKey: liveActivityHere ? 'settings.sectionWidgetsLive' : 'settings.sectionWidgets',
    // iOS's widgets have only the one setting: say that, not Android's list.
    blurbKey: !liveActivityHere ? 'settings.sectionWidgetsBlurbIos' : Platform.OS === 'ios' ? 'settings.sectionWidgetsLiveBlurbIos' : 'settings.sectionWidgetsLiveBlurb',
    Icon: WidgetsIcon,
    getComponent: () => (require('./pages/WidgetsSettingsScreen') as typeof import('./pages/WidgetsSettingsScreen')).WidgetsSettingsScreen,
  },
  {
    route: 'SettingsQuran',
    titleKey: 'settings.sectionQuran',
    blurbKey: 'settings.sectionQuranBlurb',
    Icon: QuranIcon,
    getComponent: () => (require('./pages/QuranSettingsScreen') as typeof import('./pages/QuranSettingsScreen')).QuranSettingsScreen,
    children: [
      {
        route: 'SettingsQuranReading',
        titleKey: 'quran.screenTitle',
        blurbKey: 'quran.whileYouReadBlurb',
        getComponent: () => (require('./pages/QuranReadingSettingsScreen') as typeof import('./pages/QuranReadingSettingsScreen')).QuranReadingSettingsScreen,
      },
      {
        route: 'SettingsQuranKhatmah',
        titleKey: 'quran.khatmahBookmarksTitle',
        blurbKey: 'quran.khatmahBookmarksBlurb',
        getComponent: () => (require('./pages/QuranKhatmahSettingsScreen') as typeof import('./pages/QuranKhatmahSettingsScreen')).QuranKhatmahSettingsScreen,
      },
      {
        route: 'SettingsWordReader',
        titleKey: 'quran.wordReaderTitle',
        blurbKey: 'quran.wordReaderBlurb',
        getComponent: () => (require('./pages/WordReaderSettingsScreen') as typeof import('./pages/WordReaderSettingsScreen')).WordReaderSettingsScreen,
      },
      {
        route: 'SettingsTajweed',
        titleKey: 'tajweed.title',
        blurbKey: 'tajweed.settingsBlurb',
        getComponent: () => (require('./pages/TajweedSettingsScreen') as typeof import('./pages/TajweedSettingsScreen')).TajweedSettingsScreen,
      },
    ],
  },
  {
    /**
     * After the Qur'an's, in the tab bar's order. Hadith had a tab and
     * nothing here: its level was changed only from the tab, and its
     * downloads were found by knowing they were under Downloads.
     */
    route: 'SettingsHadith',
    titleKey: 'nav.hadith',
    // Mihrab Web carries the hadith and has no Downloads page: "downloads" is not what this holds there.
    blurbKey: IS_WEB_APP ? 'settings.sectionHadithBlurbWeb' : 'settings.sectionHadithBlurb',
    Icon: HadithIcon,
    getComponent: () => (require('./pages/HadithSettingsScreen') as typeof import('./pages/HadithSettingsScreen')).HadithSettingsScreen,
    children: [
      {
        // The language hadith are read in, where it is not the app's.
        route: 'SettingsHadithLanguage',
        titleKey: 'hadith.language.title',
        blurbKey: 'hadith.language.blurb',
        getComponent: () => (require('./pages/HadithLanguageSettingsScreen') as typeof import('./pages/HadithLanguageSettingsScreen')).HadithLanguageSettingsScreen,
      },
      {
        // What sahih and hasan mean, and what is left out: also opened
        // from the foot of every hadith.
        route: 'SettingsHadithGrades',
        titleKey: 'hadith.grades.title',
        blurbKey: 'hadith.grades.blurb',
        getComponent: () => (require('./pages/HadithGradesSettingsScreen') as typeof import('./pages/HadithGradesSettingsScreen')).HadithGradesSettingsScreen,
      },
    ],
  },
  {
    /**
     * The Log has a tab, and had no page here: what it counts as late and
     * whether a day can be excused were a group at the foot of
     * Notifications, which neither of them is.
     */
    route: 'SettingsLog',
    titleKey: 'settings.logSection',
    blurbKey: 'settings.sectionLogBlurb',
    Icon: LogIcon,
    getComponent: () => (require('./pages/LogSettingsScreen') as typeof import('./pages/LogSettingsScreen')).LogSettingsScreen,
  },
  {
    /**
     * Its own section rather than a row under Data & privacy: the
     * download manager is something people come back to — to resume, to
     * see what is taking the space, to delete a reciter — and every door
     * in the app (the Quran screen, the reader, the riwayah picker, the
     * "download stopped" notification) opens this page.
     */
    route: 'SettingsDownloads',
    titleKey: 'settings.sectionDownloads',
    blurbKey: 'settings.sectionDownloadsBlurb',
    Icon: DownloadsIcon,
    getComponent: () => (require('./pages/DownloadsSettingsScreen') as typeof import('./pages/DownloadsSettingsScreen')).DownloadsSettingsScreen,
  },
  {
    /**
     * Everything Mihrab talks to beyond this device: the other devices it
     * syncs with, and on Android the Garmin watch. Both lived somewhere
     * nobody looked — pairing under About, the watch at the foot of
     * Notifications — and both are "my other device".
     */
    route: 'SettingsDevices',
    // "Sync & backup" where there is a backup (everywhere but Mihrab
    // Web): the backup's row is on this page, not under About.
    titleKey: IS_WEB_APP ? 'settings.sectionDevices' : 'settings.sectionSyncBackup',
    blurbKey: IS_WEB_APP
      ? 'settings.sectionDevicesBlurb'
      : Platform.OS === 'android'
        ? 'settings.sectionSyncBackupBlurbAndroid'
        : 'settings.sectionSyncBackupBlurb',
    Icon: DevicesIcon,
    nativeHeader: true,
    getComponent: () => (require('../SyncScreen') as typeof import('../SyncScreen')).SyncScreen,
  },
  {
    route: 'SettingsAbout',
    titleKey: 'settings.sectionAbout',
    blurbKey: 'settings.sectionAboutBlurb',
    Icon: AboutIcon,
    getComponent: () => (require('./pages/AboutSettingsScreen') as typeof import('./pages/AboutSettingsScreen')).AboutSettingsScreen,
    children: [
      {
        route: 'SettingsHelpMihrab',
        titleKey: 'settings.helpMihrab',
        blurbKey: 'settings.helpMihrabBlurb',
        getComponent: () => (require('./pages/HelpMihrabSettingsScreen') as typeof import('./pages/HelpMihrabSettingsScreen')).HelpMihrabSettingsScreen,
      },
      {
        route: 'SettingsAttributions',
        titleKey: 'settings.attributions',
        blurbKey: 'settings.attributionsBlurb',
        getComponent: () => (require('./pages/AttributionsSettingsScreen') as typeof import('./pages/AttributionsSettingsScreen')).AttributionsSettingsScreen,
      },
    ],
  },
] as const;

export const SETTINGS_SUBPAGES: readonly SettingsSubpage[] =
  ALL_SUBPAGES.filter(
    page =>
      (!page.platforms || page.platforms.includes(Platform.OS)) &&
      // Mihrab Web carries everything; there is nothing to manage.
      !(IS_WEB_APP && page.route === 'SettingsDownloads') &&
      // Sync needs a folder to write to and the watch needs Android; a
      // build with neither has no devices to talk to.
      !(
        page.route === 'SettingsDevices' &&
        !hasFolderPicker() &&
        Platform.OS !== 'android'
      ),
  );

/** Whether Settings has the Devices ("Sync & backup") section on this build. */
export function devicesSectionShown(): boolean {
  return SETTINGS_SUBPAGES.some(p => p.route === 'SettingsDevices');
}

const nestedHere = (child: SettingsNestedPage) =>
  !child.platforms || child.platforms.includes(Platform.OS);

/** Every section, whatever the platform — for tests that check the set. */
export const ALL_SETTINGS_SUBPAGES = ALL_SUBPAGES;

/**
 * Everything the root stack registers: the sections, then the pages that
 * hang off them.
 *
 * `backTitleKey` is what the back control says. For a section that is
 * "Settings"; for a nested page it is the section's own name, because
 * "‹ Settings" from two levels down points past where back actually
 * goes.
 */
export type RegisteredSettingsPage = {
  route: SettingsSubpageRoute;
  titleKey: TextKey;
  /**
   * The page's component, required at the first open: the stack lists
   * every page from the first render, and a `component` would have loaded
   * all eighteen pages' modules at every launch (docs/first-frame-plan.md).
   */
  getComponent: () => ComponentType<Record<string, never>>;
  backTitleKey: TextKey;
  /** See SettingsSubpage.nativeHeader. */
  nativeHeader?: boolean;
};

export const SETTINGS_STACK_PAGES: readonly RegisteredSettingsPage[] =
  SETTINGS_SUBPAGES.flatMap(page => [
    {
      route: page.route,
      titleKey: page.titleKey,
      getComponent: page.getComponent,
      backTitleKey: 'nav.settings',
      nativeHeader: page.nativeHeader,
    },
    ...(page.children ?? []).filter(nestedHere).map(child => ({
      route: child.route,
      titleKey: child.titleKey,
      getComponent: child.getComponent,
      backTitleKey: page.titleKey,
    })),
  ]);

/** The pages hanging off one section, for the rows that open them. */
export function nestedPagesOf(
  route: SettingsSubpageRoute,
): readonly SettingsNestedPage[] {
  return (SETTINGS_SUBPAGES.find(p => p.route === route)?.children ?? []).filter(nestedHere);
}
