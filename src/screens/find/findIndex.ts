/**
 * What "Find in Mihrab" can find: every feature with a page or a switch of
 * its own, every settings page and the settings on them, the surahs, the
 * duas, and the hadith topics, sets and books.
 *
 * Each is found by its name and by what is said of it, in any of the app's
 * languages whatever it is set to, by `words` (what people call it who do
 * not know our name for it: matched, never shown), by words of the same
 * meaning, and misspelt: `search/match.ts`.
 *
 * The features are also the page itself while nothing is typed
 * (`FindScreen`): the one place that lists what the app can do.
 */
import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import { CalendarIcon, CompassIcon } from '../../components/HeaderToolbarIcons';
import { DAILY_CARDS } from '../../config/features';
import { IS_WEB_APP } from '../../config/webApp';
import { DUAS, DUA_CATEGORIES } from '../../duas/duas';
import { COMPILATIONS, HADITH_HUBS, HADITH_SETS } from '../../hadith/catalog';
import { LIBRARY_BOOKS, libraryBookLang, libraryOwnLanguages } from '../../hadith/libraryShelf';
import { keyUnder, type TextKey } from '../../i18n/textKey';
import type { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { MihrabRecite } from '../../native/mihrabRecite';
import { MicIcon, RiwayahIcon, TilawahIcon } from '../../quran/audio/PlaybackIcons';
import { SURAHS } from '../../quran/quran';
import { allSurahMeanings, surahMeaning, surahName } from '../../quran/surahName';
import { surahNames } from '../../quran/surahSearch';
import { isDesktop } from '../../responsive/breakpoints';
import {
  AppearanceIcon,
  DevicesIcon,
  DownloadsIcon,
  NotificationsIcon,
  WidgetsIcon,
} from '../settings/SettingsSectionIcons';
import { SETTINGS_STACK_PAGES, SETTINGS_SUBPAGES, nestedPagesOf } from '../settings/subpages';
import {
  BookIcon,
  CheckIcon,
  CrescentIcon,
  EyeIcon,
  HadithBooksIcon,
  HifzIcon,
  ListIcon,
  MapPinIcon,
  MihrabLogoIcon,
  MosqueIcon,
  PenIcon,
  QuranBookIcon,
  ShareIcon,
  TasbihIcon,
  TranslationIcon,
} from '../../theme/icons';
import { toOrdinarySpelling } from '../../quran/ordinarySpelling';
import { RECITERS } from '../../quran/audio/reciters';
import { buildFindSearch, buildSoon, searchThings, wordsOf, type FindSearch, type FindText } from '../../search/match';
import { STOP_WORDS } from '../../search/sameMeaning';
import { foldForFind } from '../../utils/foldForSearch';

/** Where a find leads: a page of the stack, or a tab with what it should open on; or a card of the day's ayah, which is known at the tap. */
export type FindTarget =
  | { card: 'today' }
  | { [K in keyof RootStackParamList]: { screen: K; params?: RootStackParamList[K] } }[keyof RootStackParamList]
  | { [K in keyof MainTabParamList]: { tab: K; params?: MainTabParamList[K] } }[keyof MainTabParamList];

export type FindSection = 'prayer' | 'quran' | 'hadith' | 'dhikr' | 'log' | 'app';

export type FindFeature = {
  id: string;
  section: FindSection;
  title: TextKey;
  blurb: TextKey;
  Icon: ComponentType<{ size?: number; color: string }>;
  to: FindTarget;
  /** Other names for it, matched and never shown. */
  words: string;
  /** False where this device has no such page. */
  here?: boolean;
};


export const FIND_SECTIONS: ReadonlyArray<{ id: FindSection; title: TextKey }> = [
  { id: 'prayer', title: 'settings.sectionPrayerTimes' },
  { id: 'quran', title: 'nav.quran' },
  { id: 'hadith', title: 'nav.hadith' },
  { id: 'dhikr', title: 'nav.dhikr' },
  { id: 'log', title: 'log.title' },
  { id: 'app', title: 'nav.settings' },
];

const phone = Platform.OS === 'ios' || Platform.OS === 'android';
const android = Platform.OS === 'android';

const settingsPageHere = (route: string) => SETTINGS_STACK_PAGES.some(p => p.route === route);

const ALL_FEATURES: readonly FindFeature[] = [
  { id: 'month', section: 'prayer', title: 'nav.month', blurb: 'find.month', Icon: CalendarIcon, to: { screen: 'MonthTimes' }, words: 'calendar timetable schedule monthly hijri takvim jadwal' },
  { id: 'share', section: 'prayer', title: 'helpMihrab.monthTitle', blurb: 'find.share', Icon: ShareIcon, to: { screen: 'MonthTimes', params: { share: true } }, words: 'print pdf image poster mosque timetable' },
  { id: 'qibla', section: 'prayer', title: 'nav.compass', blurb: 'find.qibla', Icon: CompassIcon, to: { screen: 'Compass' }, words: 'kaaba mecca makkah direction compass kible kiblat', here: !isDesktop },
  { id: 'sounds', section: 'prayer', title: 'settings.prayerSounds', blurb: 'settings.prayerSoundsBlurb', Icon: NotificationsIcon, to: { screen: 'SettingsPrayerSounds' }, words: 'adhan azan athan ezan alarm muezzin mute silent alert not working' },
  { id: 'iqamah', section: 'prayer', title: 'iqamah.title', blurb: 'find.iqamah', Icon: MosqueIcon, to: { screen: 'SettingsNotifications' }, words: 'iqama jamaah congregation mosque masjid countdown' },
  { id: 'silence', section: 'prayer', title: 'settings.silenceTitle', blurb: 'settings.silenceBlurb', Icon: NotificationsIcon, to: { screen: 'SettingsPrayerSilence' }, words: 'do not disturb dnd mute quiet silent mode mosque' },
  { id: 'places', section: 'prayer', title: 'settings.sectionLocation', blurb: 'settings.sectionLocationBlurb', Icon: MapPinIcon, to: { screen: 'SettingsLocation' }, words: 'city gps travel saved place town' },

  { id: 'tilawah', section: 'quran', title: 'quran.listenTitle', blurb: 'find.tilawah', Icon: TilawahIcon, to: { screen: 'QuranListen' }, words: 'listen audio player reciter qari recitation sleep timer shuffle mp3' },
  { id: 'recite', section: 'quran', title: 'recite.firstTitle', blurb: 'find.recite', Icon: MicIcon, to: { screen: 'QuranSurah', params: { surahNumber: 1 } }, words: 'microphone listen follow voice mistakes', here: MihrabRecite != null },
  { id: 'hifz', section: 'quran', title: 'hifz.title', blurb: 'find.hifz', Icon: HifzIcon, to: { screen: 'Hifz' }, words: 'memorise memorize memorisation revision review by heart hafiz ezber' },
  { id: 'khatmah', section: 'quran', title: 'quran.khatmah', blurb: 'home.startKhatmahHint', Icon: QuranBookIcon, to: { tab: 'QuranTab', params: { khatmah: 'start' } }, words: 'plan finish whole quran 30 days hatim khatam' },
  { id: 'words', section: 'quran', title: 'downloads.wordStudy', blurb: 'find.words', Icon: TranslationIcon, to: { screen: 'QuranSurah', params: { surahNumber: 1 } }, words: 'root irab arabic word by word corpus tafsir translation' },
  { id: 'tajweed', section: 'quran', title: 'tajweed.title', blurb: 'tajweed.settingsBlurb', Icon: AppearanceIcon, to: { screen: 'QuranTajweed' }, words: 'tajwid colours colors rules' },
  { id: 'card', section: 'quran', title: 'dailyCard.makeCard', blurb: 'find.card', Icon: ShareIcon, to: { card: 'today' }, words: 'image picture photo video story instagram whatsapp status wallpaper share ayah verse hadith', here: DAILY_CARDS },
  { id: 'riwayat', section: 'quran', title: 'downloads.riwayat', blurb: 'find.riwayat', Icon: RiwayahIcon, to: { screen: 'SettingsQuran' }, words: 'riwayah qiraat qira warsh qalun shubah duri susi bazzi qunbul hafs indopak' },

  { id: 'learnHadith', section: 'hadith', title: 'hadith.learn', blurb: 'find.learnHadith', Icon: HadithBooksIcon, to: { tab: 'HadithTab', params: { view: 'learn' } }, words: 'nawawi forty sets beginner course' },
  { id: 'topics', section: 'hadith', title: 'hadith.browse', blurb: 'find.topics', Icon: ListIcon, to: { tab: 'HadithTab', params: { view: 'browse' } }, words: 'topics bukhari muslim sunan search' },
  { id: 'library', section: 'hadith', title: 'hadith.library.tab', blurb: 'find.library', Icon: BookIcon, to: { tab: 'HadithTab', params: { view: 'library' } }, words: 'books fiqh pdf kitab read', here: !IS_WEB_APP },

  { id: 'tasbih', section: 'dhikr', title: 'nav.tasbih', blurb: 'find.tasbih', Icon: TasbihIcon, to: { tab: 'DhikrTab', params: { view: 'tasbih' } }, words: 'counter beads tesbih zikir dhikr count 33' },
  { id: 'duas', section: 'dhikr', title: 'nav.duas', blurb: 'find.duas', Icon: BookIcon, to: { tab: 'DhikrTab', params: { view: 'duas' } }, words: 'dua supplication adhkar azkar hisn muslim one at a time reorder order reward virtue' },
  { id: 'dhikrReminders', section: 'dhikr', title: 'dhikr.remindersTitle', blurb: 'dhikr.remindersBlurb', Icon: NotificationsIcon, to: { screen: 'SettingsDhikrReminders' }, words: 'notification salawat istighfar' },

  { id: 'log', section: 'log', title: 'log.title', blurb: 'find.log', Icon: PenIcon, to: { tab: 'LogTab' }, words: 'journal tracker track streak missed qadha qada kaza stats sunnah rawatib witr duha qiyam tahajjud congregation jamaah' },
  { id: 'fasting', section: 'log', title: 'nav.fasting', blurb: 'find.fasting', Icon: CrescentIcon, to: { screen: 'Fasting' }, words: 'ramadan sawm fast suhoor iftar make up oruc puasa' },
  { id: 'excused', section: 'log', title: 'excused.optIn', blurb: 'excused.optInHelp', Icon: CheckIcon, to: { screen: 'SettingsLog' }, words: 'period menstruation hayd pause' },

  { id: 'look', section: 'app', title: 'settings.sectionAppearance', blurb: 'settings.sectionAppearanceBlurb', Icon: AppearanceIcon, to: { screen: 'SettingsAppearance' }, words: 'dark mode night theme sky minimal black oled colour color font' },
  { id: 'widgets', section: 'app', title: 'settings.sectionWidgets', blurb: 'find.widgets', Icon: WidgetsIcon, to: { screen: 'SettingsWidgets' }, words: 'home screen lock screen live activity dynamic island' },
  { id: 'daily', section: 'app', title: 'settings.dailyReminders', blurb: 'settings.dailyRemindersBlurb', Icon: NotificationsIcon, to: { screen: 'SettingsDailyReminders' }, words: 'notification kahf mulk ayah hadith of the day' },
  { id: 'downloads', section: 'app', title: 'settings.sectionDownloads', blurb: 'settings.sectionDownloadsBlurb', Icon: DownloadsIcon, to: { screen: 'SettingsDownloads' }, words: 'offline storage space delete' },
  { id: 'icon', section: 'app', title: 'appIcon.title', blurb: 'appIcon.blurb', Icon: MihrabLogoIcon, to: { screen: 'SettingsAppIcon' }, words: 'logo launcher', here: phone },
  { id: 'sync', section: 'app', title: 'settings.sectionSyncBackup', blurb: 'settings.sectionSyncBackupBlurb', Icon: DevicesIcon, to: { screen: 'SettingsDevices' }, words: 'export import restore syncthing nextcloud garmin transfer' },
  { id: 'reading', section: 'app', title: 'quran.screenTitle', blurb: 'quran.whileYouReadBlurb', Icon: EyeIcon, to: { screen: 'SettingsQuranReading' }, words: 'keep awake volume buttons lock page' },
];

export const FIND_FEATURES: readonly FindFeature[] = ALL_FEATURES.filter(
  f => f.here !== false && !('screen' in f.to && f.to.screen.startsWith('Settings') && !settingsPageHere(f.to.screen)),
);

/** The tabs, and Settings: found by name, and not in the list, which is of what is in them. */
export const FIND_PAGES: ReadonlyArray<Omit<FindFeature, 'section' | 'blurb'> & { blurb?: TextKey; /** Another name for it, in every language. */ called?: TextKey }> = [
  { id: 'today', title: 'nav.today', blurb: 'settings.sectionPrayerTimes', Icon: MihrabLogoIcon, to: { tab: 'TodayTab' }, called: 'settings.sectionPrayerTimes', words: 'home next prayer countdown times today salah' },
  { id: 'quran', title: 'nav.quran', Icon: QuranBookIcon, to: { tab: 'QuranTab' }, words: 'quran read surah juz mushaf' },
  { id: 'hadith', title: 'nav.hadith', Icon: HadithBooksIcon, to: { tab: 'HadithTab' }, words: 'hadith' },
  { id: 'dhikr', title: 'nav.dhikr', Icon: TasbihIcon, to: { tab: 'DhikrTab' }, words: 'dhikr' },
  { id: 'settings', title: 'nav.settings', Icon: DevicesIcon, to: { screen: 'Settings' }, words: 'options preferences' },
];

type SettingsRoute = Extract<keyof RootStackParamList, `Settings${string}`>;

/** Settings somebody would look for, with the page each is on, what it does, and which devices have it. `findIndex.test.ts` holds that all of it exists. */
export const FIND_SETTINGS: ReadonlyArray<{ title: TextKey; on: SettingsRoute; help?: TextKey; words?: string; here?: boolean }> = [
  { title: 'settings.provider', on: 'SettingsPrayerTimes', words: 'source authority' },
  { title: 'settings.methodModalTitle', on: 'SettingsPrayerTimes', words: 'angle mwl isna umm al qura karachi egypt' },
  { title: 'settings.madhab', on: 'SettingsPrayerTimes', help: 'settings.madhabHelp', words: 'madhab madhhab hanafi maliki shafi hanbali asr' },
  { title: 'settings.hanafiAsr', on: 'SettingsPrayerTimes', help: 'settings.hanafiAsrHelp', words: 'later asr' },
  { title: 'settings.highLatitudeRule', on: 'SettingsPrayerTimes', help: 'settings.highLatitudeRuleHelp', words: 'high latitude' },
  { title: 'settings.prayerOffsets', on: 'SettingsPrayerTimes', help: 'settings.prayerOffsetsHelp', words: 'adjust minutes wrong time' },
  { title: 'ownTimetable.title', on: 'SettingsOwnTimetable', help: 'ownTimetable.blurb', words: 'csv import load file mosque masjid local timetable custom times' },
  { title: 'settings.imsakRule', on: 'SettingsPrayerTimes', help: 'settings.imsakRuleHelp', words: 'suhoor fast' },
  { title: 'settings.malikiSecondTimes', on: 'SettingsPrayerTimes', help: 'settings.malikiSecondTimesHelp', words: 'daruri necessity' },
  { title: 'settings.sunriseTime', on: 'SettingsExtraTimes', help: 'settings.sunriseTimeHelp', words: 'shuruq' },
  { title: 'settings.ishraq', on: 'SettingsExtraTimes', help: 'settings.ishraqHelp', words: 'duha' },
  { title: 'settings.islamicMidnight', on: 'SettingsExtraTimes', help: 'settings.islamicMidnightHelp' },
  { title: 'settings.lastThird', on: 'SettingsExtraTimes', help: 'settings.lastThirdHelp', words: 'tahajjud qiyam' },
  { title: 'settings.hijriFromMaghrib', on: 'SettingsCalendar', help: 'settings.hijriFromMaghribHelp', words: 'hijri day sunset' },
  { title: 'settings.announcementAuthority', on: 'SettingsCalendar', help: 'settings.announcementAuthorityHelp', words: 'ramadan eid moon sighting country' },
  { title: 'settings.prayerAlerts', on: 'SettingsNotifications', help: 'settings.prayerAlertsHelp', words: 'notification adhan on off not working' },
  { title: 'settings.prePrayerReminder', on: 'SettingsNotifications', help: 'settings.prePrayerReminderHelp', words: 'before prayer minutes early' },
  { title: 'settings.prayerAlertFullScreen', on: 'SettingsNotifications', help: 'settings.prayerAlertFullScreenHelp', words: 'lock screen alarm', here: phone },
  { title: 'settings.adhanAlarmStream', on: 'SettingsNotifications', help: 'settings.adhanAlarmStreamHelp', words: 'volume loud silent mode', here: android },
  { title: 'settings.adhanKeepsPlaying', on: 'SettingsNotifications', help: 'settings.adhanKeepsPlayingHelp', words: 'adhan stops', here: android },
  { title: 'settings.ramadanSuhoorAlert', on: 'SettingsNotifications', help: 'settings.ramadanSuhoorAlertHelp', words: 'wake up sehri ramadan' },
  { title: 'settings.fastMakeUpReminder', on: 'SettingsNotifications', help: 'settings.fastMakeUpReminderHelp', words: 'missed fasts reminder' },
  { title: 'settings.ayahOfDay', on: 'SettingsDailyReminders', help: 'settings.ayahOfDayHelp', words: 'daily verse notification' },
  { title: 'settings.hadithOfDay', on: 'SettingsDailyReminders', help: 'settings.hadithOfDayHelp', words: 'daily hadith notification' },
  { title: 'duaReminders.groupTitle', on: 'SettingsDailyReminders', help: 'duaReminders.morningHelp', words: 'adhkar reminder' },
  { title: 'surahReminders.kahf', on: 'SettingsDailyReminders', help: 'surahReminders.kahfHelp', words: 'friday reminder' },
  { title: 'surahReminders.mulk', on: 'SettingsDailyReminders', help: 'surahReminders.mulkHelp', words: 'night reminder' },
  { title: 'settings.khatmahReminder', on: 'SettingsDailyReminders', help: 'settings.khatmahReminderHelp' },
  { title: 'hifz.reminder', on: 'SettingsDailyReminders', help: 'hifz.reminderHelp' },
  { title: 'settings.colourTheme', on: 'SettingsAppearance', words: 'accent color' },
  { title: 'settings.pureBlack', on: 'SettingsAppearance', help: 'settings.pureBlackHelp', words: 'amoled dark' },
  { title: 'settings.clockFormat', on: 'SettingsAppearance', words: '12 hour 24 hour am pm' },
  { title: 'settings.language', on: 'SettingsAppearance', help: 'settings.languageHelp', words: 'english swedish arabic german french spanish turkish indonesian russian urdu hindi bengali chinese svenska العربية deutsch francais espanol turkce bahasa indonesia русский اردو हिन्दी বাংলা 中文' },
  { title: 'settings.arabicPagesTitle', on: 'SettingsAppearance', words: 'arabic interface' },
  { title: 'settings.launchAnimation', on: 'SettingsAppearance', help: 'settings.launchAnimationHelp', words: 'splash start', here: phone },
  { title: 'settings.tilawahOnToday', on: 'SettingsAppearance', help: 'settings.tilawahOnTodayHelp', words: 'headphones' },
  { title: 'quran.viewToggleTranslation', on: 'SettingsQuran', words: 'meaning language' },
  { title: 'quran.verseByVerse', on: 'SettingsQuran', help: 'quran.verseByVerseHelp', words: 'verse by verse list' },
  { title: 'wordStudy.wordByWord', on: 'SettingsQuran', help: 'wordStudy.offerBody', words: 'under each word' },
  { title: 'quran.keepAwake', on: 'SettingsQuranReading', help: 'quran.keepAwakeHelp', words: 'screen turns off sleep' },
  { title: 'quran.volumeKeys', on: 'SettingsQuranReading', help: 'quran.volumeKeysHelp', words: 'turn page' },
  { title: 'quran.touchLock', on: 'SettingsQuranReading', help: 'quran.touchLockHelp', words: 'accidental touch' },
  { title: 'quran.bookmarksSettingsTitle', on: 'SettingsQuranKhatmah' },
  { title: 'quran.wordReader', on: 'SettingsWordReader', help: 'quran.wordReaderBlurb', words: 'hear one word' },
  { title: 'settings.logLateByClock', on: 'SettingsLog', help: 'settings.logLateByClockHelp', words: 'on time late' },
  { title: 'settings.duaWhenLogged', on: 'SettingsLog', help: 'settings.duaWhenLoggedHelp', words: 'reward notice sunnah fast hadith animation' },
  { title: 'settings.endOfDayLog', on: 'SettingsLog', help: 'settings.endOfDayLogHelp', words: 'evening reminder' },
  { title: 'settings.liveActivity', on: 'SettingsWidgets', help: 'settings.liveActivityHelp', words: 'dynamic island pinned countdown', here: !IS_WEB_APP },
  { title: 'settings.garminTitle', on: 'SettingsDevices', help: 'settings.garminHelp', words: 'watch gadgetbridge', here: android },
  { title: 'settings.androidAutoTitle', on: 'SettingsDevices', help: 'settings.androidAutoNextPrayerHelp', words: 'car driving', here: android },
  { title: 'whatsNew.title', on: 'SettingsAbout', help: 'whatsNew.settingsHelp', words: 'version changelog update' },
  { title: 'settings.contact', on: 'SettingsAbout', help: 'settings.contactHelp', words: 'support help bug feedback' },
  { title: 'settings.privacyPolicy', on: 'SettingsAbout', help: 'settings.privacyPolicyHelp', words: 'data' },
  { title: 'settings.replayOnboarding', on: 'SettingsAbout', help: 'settings.replayOnboardingHelp', words: 'first run tour' },
  { title: 'settings.resetApp', on: 'SettingsAbout', help: 'settings.resetAppHelp', words: 'erase delete' },
];

export type FindHit = {
  id: string;
  kind: 'feature' | 'setting' | 'surah' | 'dua' | 'hadith';
  title: string;
  sub?: string;
  Icon?: FindFeature['Icon'];
  to: FindTarget;
};

type Translate = (key: TextKey) => string;

/** One thing, and all that is known to say it: `texts` for `search/match.ts`. */
export type FindEntry = FindHit & { name: string; texts: FindText[] };

/** The app's own words for these things in every language: `scripts/build-find-words.ts`. */
export type FindWords = { keys: readonly string[]; said: Readonly<Record<string, readonly string[]>> };

/** What a text is worth: the name on screen, other names, the same name in another language, what it does. */
const NAME = 1;
const OTHER_NAME = 0.9;
const FOREIGN_NAME = 0.85;
const ABOUT = 0.55;
const FOREIGN_ABOUT = 0.4;
const SOMEBODY = 0.6;
const INSIDE = 0.35;

/**
 * Everything that can be found, shown in the language on screen and found in
 * any: `others` is every language's words (`loadFindWords`). Without them it
 * is the short index of the language on screen, quick enough to make at a
 * keypress, for until the whole one is ready (`searchSoon`).
 */
export function buildFindIndex(t: Translate, language: string, others?: FindWords): FindEntry[] {
  const out: FindEntry[] = [];
  const here = language.split('-')[0] ?? '';
  const foreign = Object.entries(others?.said ?? {}).filter(([lang]) => lang !== here).map(([, said]) => said);
  const at = new Map(others?.keys.map((key, i) => [key, i]));
  const add = (hit: FindHit, say: { name?: TextKey; about?: TextKey | undefined; words?: string | undefined; more?: FindText[] }) => {
    const texts: FindText[] = [{ text: hit.title, weight: NAME }];
    if (say.words) texts.push({ text: say.words, weight: OTHER_NAME });
    if (say.about) texts.push({ text: t(say.about), weight: ABOUT });
    if (hit.sub) texts.push({ text: hit.sub, weight: ABOUT });
    const nameAt = at.get(say.name ?? '') ?? -1;
    const aboutAt = at.get(say.about ?? '') ?? -1;
    for (const said of foreign) {
      const name = said[nameAt];
      const about = said[aboutAt];
      if (name) texts.push({ text: name, weight: FOREIGN_NAME, folded: true });
      if (about) texts.push({ text: about, weight: FOREIGN_ABOUT, folded: true });
    }
    out.push({ ...hit, name: foldForFind(hit.title), texts: say.more ? texts.concat(say.more) : texts });
  };

  for (const p of FIND_PAGES) {
    add({ id: `t:${p.id}`, kind: 'feature', title: t(p.title), ...(p.blurb ? { sub: t(p.blurb) } : {}), Icon: p.Icon, to: p.to }, { name: p.called ?? p.title, words: p.words, ...(p.called ? { more: [{ text: t(p.called), weight: NAME }] } : {}) });
  }
  const reciters = [...new Set(RECITERS.map(r => r.name.replace(/\(.*\)/, '').trim()))].join(' ');
  for (const f of FIND_FEATURES) {
    add(
      { id: `f:${f.id}`, kind: 'feature', title: t(f.title), sub: t(f.blurb), Icon: f.Icon, to: f.to },
      // A reciter's name leads to where he is listened to.
      { name: f.title, about: f.blurb, words: f.words, ...(f.id === 'tilawah' ? { more: [{ text: reciters, weight: SOMEBODY }] } : {}) },
    );
  }
  for (const page of SETTINGS_SUBPAGES) {
    for (const p of [page, ...nestedPagesOf(page.route)]) {
      add({ id: `s:${p.route}`, kind: 'setting', title: t(p.titleKey), sub: t(p.blurbKey), to: { screen: p.route } as FindTarget }, { name: p.titleKey, about: p.blurbKey });
    }
  }
  for (const s of FIND_SETTINGS) {
    const on = s.here === false ? undefined : SETTINGS_STACK_PAGES.find(p => p.route === s.on)?.titleKey;
    if (on) add({ id: `s:${s.on}:${s.title}`, kind: 'setting', title: t(s.title), sub: t(on), to: { screen: s.on } as FindTarget }, { name: s.title, about: s.help, words: s.words });
  }
  for (const s of SURAHS) {
    add(
      {
        id: `q:${s.number}`,
        kind: 'surah',
        title: `${s.number}. ${surahName(s, language)}`,
        sub: surahMeaning(s, language) || undefined,
        to: { screen: 'QuranSurah', params: { surahNumber: s.number } },
      },
      {
        words: surahNames(s),
        more: foreign.length ? allSurahMeanings(s.number).map(text => ({ text, weight: FOREIGN_NAME })) : [],
      },
    );
  }
  for (const c of DUA_CATEGORIES) {
    const key = keyUnder('duas.cat', c);
    add({ id: `d:${c}`, kind: 'dua', title: t(key), sub: t('nav.duas'), to: { tab: 'DhikrTab', params: { view: 'duas', category: c } } }, { name: key, about: 'nav.duas', words: 'dua' });
  }
  for (const d of DUAS) {
    const key = keyUnder('duas', d.id, 'title');
    const group = keyUnder('duas.cat', d.category);
    add(
      { id: `d:${d.id}`, kind: 'dua', title: t(key), sub: t(group), to: { tab: 'DhikrTab', params: { view: 'duas', category: d.category } } },
      // By what it says too: in Arabic, as it sounds, and what it means.
      { name: key, about: group, words: 'dua', more: foreign.length ? [{ text: () => `${toOrdinarySpelling(d.arabic)} ${d.transliteration} ${d.translation}`, weight: INSIDE }] : [] },
    );
  }
  for (const h of HADITH_HUBS) {
    const key = keyUnder('hadith.hub', h.id);
    add({ id: `h:hub:${h.id}`, kind: 'hadith', title: t(key), sub: t('nav.hadith'), to: { screen: 'HadithList', params: { list: `hub:${h.id}` } } }, { name: key, about: 'nav.hadith' });
  }
  for (const s of HADITH_SETS) {
    const key = keyUnder('hadith.set', s.id, 'title');
    const about = keyUnder('hadith.set', s.id, 'blurb');
    add({ id: `h:set:${s.id}`, kind: 'hadith', title: t(key), sub: t(about), to: { screen: 'HadithList', params: { list: `set:${s.id}` } } }, { name: key, about });
  }
  for (const c of COMPILATIONS) {
    const key = keyUnder('hadith.comp', c.id, 'title');
    add({ id: `h:comp:${c.id}`, kind: 'hadith', title: t(key), sub: t('nav.hadith'), to: { screen: 'HadithList', params: { list: `comp:${c.id}` } } }, { name: key, about: 'nav.hadith' });
  }
  if (!IS_WEB_APP) {
    const own = libraryOwnLanguages(language, 'ar');
    for (const b of LIBRARY_BOOKS) {
      if (!own.includes(libraryBookLang(b))) continue;
      const by = [b.latin, b.authorLatin ?? b.author].filter(Boolean).join(' · ');
      add({ id: `b:${b.id}`, kind: 'hadith', title: b.title, sub: by || t('hadith.library.tab'), to: { screen: 'LibraryBook', params: { id: b.id } } }, { words: [b.latin, b.author, b.authorLatin].filter(Boolean).join(' ') });
    }
  }
  return out;
}

const KIND_ORDER: Record<FindHit['kind'], number> = { feature: 0, surah: 1, setting: 2, dua: 3, hadith: 4 };

const searches = new WeakMap<readonly FindEntry[], FindSearch>();
/** The search over an index, made once for it. */
export function searchOf(index: readonly FindEntry[]): FindSearch {
  let s = searches.get(index);
  if (!s) searches.set(index, (s = buildFindSearch(index.map(e => e.texts))));
  return s;
}

/** The same, made in the background: `done` when a query of this index costs nothing to begin. */
export const searchSoon = (index: readonly FindEntry[], done: () => void) =>
  buildSoon(index.map(e => e.texts), s => {
    searches.set(index, s);
    done();
  });

/**
 * The finds for what was typed, best first (`search/match.ts`): a name that is
 * or begins with it before one that holds it, then the rest by how much of
 * it they answer; far weaker ones are left out where there is a good one. A
 * feature before a setting of the same name, and one thing once.
 */
export function findIn(index: readonly FindEntry[], query: string, limit = 40): FindHit[] {
  const q = foldForFind(query);
  if (!q) return [];
  const asked = wordsOf(q).filter(w => !STOP_WORDS.has(w));
  const scored: Array<{ hit: FindEntry; score: number; at: number }> = [];
  for (const [at, answered] of searchThings(searchOf(index), query)) {
    const hit = index[at];
    if (!hit) continue;
    const name = hit.name.replace(/^\d+ /, '');
    const bare = name.replace(/^a[a-z]{1,2} /, '');
    const own =
      hit.name === q || name === q || bare === q || hit.name.startsWith(`${q} `) ? 0.6
      : name.startsWith(q) || bare.startsWith(q) ? 0.45
      : ` ${name}`.includes(` ${q}`) ? 0.3
      : 0;
    // And how much of its name was asked for: "For parents" before a longer one that has parents in it.
    const called = name.split(' ').filter(w => !STOP_WORDS.has(w));
    const share = called.filter(w => asked.some(a => w === a || (a.length > 2 && w.startsWith(a)))).length / (called.length || 1);
    scored.push({ hit, at, score: answered + own + share * 0.2 - KIND_ORDER[hit.kind] * 0.05 });
  }
  scored.sort((a, b) => b.score - a.score || a.at - b.at);
  const enough = Math.min(1, scored[0]?.score ?? 0) * 0.45;
  const seen = new Set<string>();
  const out: FindHit[] = [];
  for (const { hit, score } of scored) {
    if (score < enough) break;
    // A page that is both a feature and a settings page, a dua beside its category's name.
    const same = `${hit.name}|${JSON.stringify(hit.to)}`;
    if (seen.has(same)) continue;
    seen.add(same);
    out.push(hit);
    if (out.length === limit) break;
  }
  return out;
}

/** Every language's words for these things: a file beside the code (`native/tables.txt`), read when Find is opened. */
export function loadFindWords(): FindWords | undefined {
  try {
    return require('./findWords.json') as FindWords;
  } catch {
    // Not to be read: Find still answers in the language on screen.
    return undefined;
  }
}
