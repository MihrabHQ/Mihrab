/**
 * What "Find in Mihrab" can find: every feature with a page or a switch of
 * its own, every settings page and the settings on them, the surahs, the
 * duas, and the hadith topics, sets and books.
 *
 * A feature is found by its name, by its line, and by `words`: what people
 * call it who do not know our name for it (azan, ezan, memorise, dark
 * mode). Those are matched and never shown, so they are not translated.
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
import { surahMeaning, surahName } from '../../quran/surahName';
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
import { foldForSearch } from '../../utils/foldForSearch';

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

const settingsPageHere = (route: string) => SETTINGS_STACK_PAGES.some(p => p.route === route);

const ALL_FEATURES: readonly FindFeature[] = [
  { id: 'month', section: 'prayer', title: 'nav.month', blurb: 'find.month', Icon: CalendarIcon, to: { screen: 'MonthTimes' }, words: 'calendar timetable schedule monthly hijri takvim jadwal' },
  { id: 'share', section: 'prayer', title: 'helpMihrab.monthTitle', blurb: 'find.share', Icon: ShareIcon, to: { screen: 'MonthTimes', params: { share: true } }, words: 'print pdf image poster mosque timetable' },
  { id: 'qibla', section: 'prayer', title: 'nav.compass', blurb: 'find.qibla', Icon: CompassIcon, to: { screen: 'Compass' }, words: 'kaaba mecca makkah direction compass kible kiblat', here: !isDesktop },
  { id: 'sounds', section: 'prayer', title: 'settings.prayerSounds', blurb: 'settings.prayerSoundsBlurb', Icon: NotificationsIcon, to: { screen: 'SettingsPrayerSounds' }, words: 'adhan azan athan ezan alarm muezzin mute silent alert' },
  { id: 'iqamah', section: 'prayer', title: 'iqamah.title', blurb: 'find.iqamah', Icon: MosqueIcon, to: { screen: 'SettingsNotifications' }, words: 'iqama jamaah congregation mosque masjid countdown' },
  { id: 'silence', section: 'prayer', title: 'settings.silenceTitle', blurb: 'settings.silenceBlurb', Icon: NotificationsIcon, to: { screen: 'SettingsPrayerSilence' }, words: 'do not disturb dnd mute quiet' },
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
  { id: 'duas', section: 'dhikr', title: 'nav.duas', blurb: 'find.duas', Icon: BookIcon, to: { tab: 'DhikrTab', params: { view: 'duas' } }, words: 'dua supplication adhkar azkar hisn muslim' },
  { id: 'dhikrReminders', section: 'dhikr', title: 'dhikr.remindersTitle', blurb: 'dhikr.remindersBlurb', Icon: NotificationsIcon, to: { screen: 'SettingsDhikrReminders' }, words: 'notification salawat istighfar' },

  { id: 'log', section: 'log', title: 'log.title', blurb: 'find.log', Icon: PenIcon, to: { tab: 'LogTab' }, words: 'journal tracker track streak missed qadha qada kaza stats' },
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

type SettingsRoute = Extract<keyof RootStackParamList, `Settings${string}`>;

/** Settings somebody would look for by name, with the page each is on. `findIndex.test.ts` holds that both exist. */
export const FIND_SETTINGS: ReadonlyArray<{ title: TextKey; on: SettingsRoute; words?: string }> = [
  { title: 'settings.provider', on: 'SettingsPrayerTimes', words: 'source authority' },
  { title: 'settings.methodModalTitle', on: 'SettingsPrayerTimes', words: 'angle mwl isna umm al qura karachi egypt' },
  { title: 'settings.madhab', on: 'SettingsPrayerTimes', words: 'madhab madhhab hanafi maliki shafi hanbali asr' },
  { title: 'settings.prayerOffsets', on: 'SettingsPrayerTimes', words: 'adjust minutes wrong time' },
  { title: 'settings.imsakRule', on: 'SettingsPrayerTimes', words: 'suhoor fast' },
  { title: 'settings.prayerAlerts', on: 'SettingsNotifications', words: 'notification adhan on off' },
  { title: 'settings.prayerAlertFullScreen', on: 'SettingsNotifications', words: 'lock screen alarm' },
  { title: 'settings.colourTheme', on: 'SettingsAppearance', words: 'accent color' },
  { title: 'settings.pureBlack', on: 'SettingsAppearance', words: 'amoled dark' },
  { title: 'settings.clockFormat', on: 'SettingsAppearance', words: '12 hour 24 hour am pm' },
  { title: 'settings.language', on: 'SettingsAppearance', words: 'english arabic svenska deutsch francais turkce bahasa' },
  { title: 'settings.launchAnimation', on: 'SettingsAppearance' },
  { title: 'settings.tilawahOnToday', on: 'SettingsAppearance', words: 'headphones' },
  { title: 'quran.viewToggleTranslation', on: 'SettingsQuran', words: 'meaning language' },
  { title: 'quran.verseByVerse', on: 'SettingsQuran', words: 'verse by verse list' },
  { title: 'settings.liveActivity', on: 'SettingsWidgets', words: 'dynamic island pinned countdown' },
  { title: 'settings.garminTitle', on: 'SettingsDevices', words: 'watch gadgetbridge' },
  { title: 'whatsNew.title', on: 'SettingsAbout', words: 'version changelog update' },
];

export type FindHit = {
  id: string;
  kind: 'feature' | 'setting' | 'surah' | 'dua' | 'hadith';
  title: string;
  sub?: string;
  Icon?: FindFeature['Icon'];
  to: FindTarget;
};

export type FindEntry = FindHit & { hay: string; name: string };
type Translate = (key: TextKey) => string;

function entry(hit: FindHit, words = ''): FindEntry {
  return { ...hit, name: foldForSearch(hit.title), hay: foldForSearch(`${hit.title} ${hit.sub ?? ''} ${words}`) };
}

/** Everything that can be found, in the words of the language on screen. Built when the page opens. */
export function buildFindIndex(t: Translate, language: string): FindEntry[] {
  const out: FindEntry[] = [];
  for (const f of FIND_FEATURES) {
    out.push(entry({ id: `f:${f.id}`, kind: 'feature', title: t(f.title), sub: t(f.blurb), Icon: f.Icon, to: f.to }, f.words));
  }
  for (const page of SETTINGS_SUBPAGES) {
    for (const p of [page, ...nestedPagesOf(page.route)]) {
      out.push(entry({ id: `s:${p.route}`, kind: 'setting', title: t(p.titleKey), sub: t(p.blurbKey), to: { screen: p.route } as FindTarget }));
    }
  }
  for (const s of FIND_SETTINGS) {
    const on = SETTINGS_STACK_PAGES.find(p => p.route === s.on)?.titleKey;
    if (on) out.push(entry({ id: `s:${s.on}:${s.title}`, kind: 'setting', title: t(s.title), sub: t(on), to: { screen: s.on } as FindTarget }, s.words));
  }
  for (const s of SURAHS) {
    out.push(
      entry(
        {
          id: `q:${s.number}`,
          kind: 'surah',
          title: `${s.number}. ${surahName(s, language)}`,
          sub: surahMeaning(s, language) || undefined,
          to: { screen: 'QuranSurah', params: { surahNumber: s.number } },
        },
        `${s.romanized} ${s.romanized.replace(/[^A-Za-z]/g, '')} ${s.arabic} ${s.english}`,
      ),
    );
  }
  const duas = t('nav.duas');
  for (const c of DUA_CATEGORIES) {
    out.push(entry({ id: `d:${c}`, kind: 'dua', title: t(keyUnder('duas.cat', c)), sub: duas, to: { tab: 'DhikrTab', params: { view: 'duas', category: c } } }));
  }
  for (const d of DUAS) {
    out.push(entry({ id: `d:${d.id}`, kind: 'dua', title: t(keyUnder('duas', d.id, 'title')), sub: t(keyUnder('duas.cat', d.category)), to: { tab: 'DhikrTab', params: { view: 'duas', category: d.category } } }));
  }
  const hadith = t('nav.hadith');
  for (const h of HADITH_HUBS) {
    out.push(entry({ id: `h:hub:${h.id}`, kind: 'hadith', title: t(keyUnder('hadith.hub', h.id)), sub: hadith, to: { screen: 'HadithList', params: { list: `hub:${h.id}` } } }));
  }
  for (const s of HADITH_SETS) {
    out.push(entry({ id: `h:set:${s.id}`, kind: 'hadith', title: t(keyUnder('hadith.set', s.id, 'title')), sub: t(keyUnder('hadith.set', s.id, 'blurb')), to: { screen: 'HadithList', params: { list: `set:${s.id}` } } }));
  }
  for (const c of COMPILATIONS) {
    out.push(entry({ id: `h:comp:${c.id}`, kind: 'hadith', title: t(keyUnder('hadith.comp', c.id, 'title')), sub: hadith, to: { screen: 'HadithList', params: { list: `comp:${c.id}` } } }));
  }
  if (!IS_WEB_APP) {
    const own = libraryOwnLanguages(language, 'ar');
    for (const b of LIBRARY_BOOKS) {
      if (!own.includes(libraryBookLang(b))) continue;
      const by = [b.latin, b.authorLatin ?? b.author].filter(Boolean).join(' · ');
      out.push(entry({ id: `b:${b.id}`, kind: 'hadith', title: b.title, sub: by || t('hadith.library.tab'), to: { screen: 'LibraryBook', params: { id: b.id } } }, b.author));
    }
  }
  return out;
}

const KIND_ORDER: Record<FindHit['kind'], number> = { feature: 0, surah: 1, setting: 2, dua: 3, hadith: 4 };

/**
 * The finds for what was typed: every word of it has to be there. A name
 * that begins with it comes first, then a name with it inside, then the
 * rest; a feature before a setting of the same name, and one thing once.
 */
export function findIn(index: readonly FindEntry[], query: string, limit = 40): FindHit[] {
  const q = foldForSearch(query);
  if (!q) return [];
  const words = q.split(' ');
  const scored: Array<{ hit: FindEntry; score: number; at: number }> = [];
  index.forEach((hit, at) => {
    if (!words.every(w => hit.hay.includes(w))) return;
    const name = hit.name.replace(/^\d+ /, '');
    const starts = hit.name.startsWith(q) || name.startsWith(q) || name.replace(/^a[a-z]{1,2} /, '').startsWith(q);
    const inside = hit.name.includes(q);
    const atWords = words.every(w => ` ${hit.hay}`.includes(` ${w}`));
    scored.push({ hit, at, score: (starts ? 0 : inside ? 10 : atWords ? 20 : 30) + KIND_ORDER[hit.kind] });
  });
  scored.sort((a, b) => a.score - b.score || a.at - b.at);
  const seen = new Set<string>();
  const out: FindHit[] = [];
  for (const { hit } of scored) {
    // A page that is both a feature and a settings page, a dua beside its category's name.
    const same = `${hit.name}|${JSON.stringify(hit.to)}`;
    if (seen.has(same)) continue;
    seen.add(same);
    out.push(hit);
    if (out.length === limit) break;
  }
  return out;
}
