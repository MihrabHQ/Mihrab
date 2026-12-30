import type { CardSubject } from '../daily/types';
import type { DuaCategory } from '../duas/duas';

/** The two pages of the Dhikr tab: the counter, and the library. */
export type DhikrView = 'tasbih' | 'duas';

/**
 * The five tabs. They are the app; the stack below is everything pushed
 * on top of them.
 */
export type MainTabParamList = {
  TodayTab: undefined;
  /** `khatmah: 'start'` opens the sheet that starts one (mihrab://khatmah). */
  QuranTab: { khatmah?: 'start' } | undefined;
  /** `view` opens that page of it, whichever was left open (Find). */
  HadithTab: { view?: 'learn' | 'browse' | 'library' } | undefined;
  /**
   * Tasbih unless `view` says Duas. `category` opens that dua category
   * rather than the index — the morning and evening adhkār reminders,
   * #39 — and implies Duas.
   */
  DhikrTab: { view?: DhikrView; category?: DuaCategory } | undefined;
  LogTab: undefined;
};

export type RootStackParamList = {
  /** The tab navigator. */
  Home: undefined;
  /** `share` opens it on the printable sheet rather than the table. */
  MonthTimes: { share?: boolean } | undefined;
  ShareMonth: { year: number; month: number };
  /** Dev builds only: the daily cards' foundation spike (src/dev/cardSpike). */
  DevCardSpike: undefined;
  /** Dev builds only: CardView over the generated backgrounds, captured (src/dev/cardSpike). */
  DevCardPreview: undefined;
  DevVideoSpike: undefined;
  DevFitSweep: { pass?: string; langs?: string; riwayat?: string; formats?: string; limit?: string; tag?: string } | undefined;
  /**
   * The card editor (docs/daily-cards-plan.md §4).
   * `autoExport`: development only, from the link's query, to run an export
   * with no tap.
   */
  CardEditor: { subject: CardSubject; autoExport?: 'share' | 'save' };
  Compass: undefined;
  QuranSurah: {
    surahNumber: number;
    /** Mushaf mode: open at this exact page (Juz/Page/Bookmark deep links). */
    initialPage?: number;
    /** Translation mode: scroll to this ayah (search / bookmark deep links). */
    scrollToAyah?: number;
    /** Show which āyah that is for a few seconds, in either reader (#181: one found by searching). */
    pointOut?: boolean;
    /**
     * Open this āyah's sheet on its Tafsir tab, in whichever reader opens
     * (#154: the ayah of the day). Consumed once, then cleared from the route.
     */
    tafsirAyah?: number;
    /**
     * The following bookmark this visit was opened FROM, if any. It owns
     * the visit's page turns — see `quran/readingSession`. Sent only when
     * a bookmark that follows is tapped; every other way in leaves it
     * undefined, and the reading is the marker's as it always was.
     */
    sessionBookmarkId?: string;
    /**
     * This visit was opened from the KHATMAH — the home card's door, the
     * Qur'an tab's, or the plan's own "continue". It owns the visit the
     * same way a following bookmark does, and it is what the done-marks
     * beside the surah name are drawn for: they say which pages of the
     * plan are read, which is an answer to a question only a khatmah
     * reading asked. Every other way in leaves it undefined, and the
     * khatmah still counts the reading if it lands in today's portion —
     * crediting never depended on the door (`khatmahTracksPage`).
     */
    sessionKhatmah?: boolean;
    /**
     * Start reciting from this ayah on arrival — issue #25.
     *
     * An ayah rather than a flag, because the two params above are a
     * reader-mode fork and this is not: the muṣḥaf is opened by page and
     * the translation reader by ayah, but recitation always begins at an
     * ayah whichever of them is on screen. One param answers for both,
     * and it carries its own position rather than depending on which
     * fork happened to be taken.
     *
     * Only the widget sends it. Opening the reader from inside the app
     * leaves it undefined, and silence stays the default everywhere it
     * already was.
     */
    playFromAyah?: number;
    /**
     * Recite a hifz portion from memory (#121): the id of the portion.
     * The verse-by-verse reader opens whichever reader is the habit, with
     * the portion's ayahs hidden until each is tapped to check, and a
     * "Done" that asks how it went and records the review.
     */
    hifzReview?: string;
    /**
     * With `hifzReview`: the whole RUN to recite, in order — `hifzReview`
     * first, then the portions that follow it in the muṣḥaf. The reader
     * takes those in the surah it opens on as one sitting, and goes on to
     * the next surah's when that is graded.
     */
    hifzReviewIds?: string[];
    /**
     * With `hifzReview`: practise the portion ahead of its day rather than
     * revise it — the same hidden ayahs, and a Done that goes back without
     * asking how it went, so nothing is recorded and the schedule stands.
     */
    hifzPractice?: boolean;
    /**
     * With `hifzReview`: the whole day by ear (recitation listening, §4.1.4)
     * — each surah opens hidden and listening, and one sheet at the end
     * grades the day.
     */
    hifzDay?: boolean;
  };
  /** The tajwīd colours explained — the legend, rule by rule. */
  QuranTajweed: undefined;
  /** A root's places (word study, #147): `root` in Arabic letters, unspaced, as the index keys it. */
  QuranRoot: { root: string };
  /**
   * Tilāwah: the recitation as a player, not as part of the reader.
   *
   * On the root stack rather than inside the Quran tab for the same
   * reason the settings subpages are — the platform header, the back
   * control beside the title, and the swipe-back gesture come free there
   * and would have to be drawn by hand in a nested navigator.
   */
  QuranListen: undefined;
  /**
   * What is known by heart and its revision (#121); the row on the Qur'an
   * tab leads here. `ranges` opens the page on one surah's ranges (#157):
   * the reader's ayah sheet sends "Mark part of this surah" here.
   */
  Hifz: { ranges?: { surah: number; from?: number; to?: number; as?: 'learning' | 'weak' | 'known' } } | undefined;
  /** "Test me" (recitation listening, §4.1.5): carry on from five places in what is held. */
  HifzTest: undefined;
  Onboarding: undefined;
  Backup: undefined;
  Fasting: undefined;
  /** One hadith, read: `id` is the entry, `list` the set it was opened from. */
  /** `cited`: how the page it was opened from cites it, where our edition numbers it otherwise. */
  HadithReader: { id: string; list?: string; cited?: string };
  /** A topic, a set or a book of hadith, listed. */
  /** `all`: a topic's every hadith in one list, past its page of sub-topics. */
  HadithList: { list: string; all?: boolean };
  /** A book of the Library: its chapters, or one of them (by its place) to read. */
  LibraryBook: { id: string; chapter?: number; block?: number };
  /**
   * The Settings index. Pushed from Today's cog since it left the tab bar;
   * every section below is pushed over it.
   */
  Settings: undefined;
  /** Find in Mihrab: every feature, and a search over them, the settings, the surahs, the duas and the hadith. */
  Find: undefined;
  /**
   * The settings subpages — one destination per section, pushed from the
   * Settings index.
   *
   * Routes on the ROOT stack rather than a nested stack inside the tab,
   * because that is what gives them the platform header: a real title
   * with the system's own back control beside it, the swipe-back gesture
   * on iOS, and the predictive-back animation on Android. A nested
   * navigator would have meant drawing all of that by hand.
   */
  SettingsAppearance: undefined;
  SettingsAppIcon: undefined;
  SettingsPrayerTimes: undefined;
  /** `highlight` flashes the saved-locations card after a deep link from Home. */
  SettingsLocation:
    | {
        highlight?: 'savedLocations';
        // Set only by the home chip's "Add new location": the user came
        // here to change where the app is, so a location saved in this
        // visit is switched to immediately, even on automatic. Browsing
        // Settings→Location does not set it, and keeps add-⁠without-switch.
        activateOnAdd?: boolean;
      }
    | undefined;
  SettingsNotifications: undefined;
  SettingsQuran: undefined;
  SettingsWordReader: undefined;
  SettingsTajweed: undefined;
  /** Settings → Downloads: the download manager, and the disk it uses. */
  SettingsHadith: undefined;
  /** Settings → Hadith → Hadith language. */
  SettingsHadithLanguage: undefined;
  /** Settings → Hadith → What the grades mean; also opened from a hadith's foot. */
  SettingsHadithGrades: { fromHadith?: boolean } | undefined;
  SettingsDownloads: undefined;
  /** Settings → Widgets (Android): every widget's look, and the prayer-times widget's own options. */
  SettingsWidgets: undefined;
  SettingsDevices: undefined;
  SettingsAbout: undefined;
  /**
   * Pages nested under a section rather than under the index. They are
   * on the same stack — only the row that opens them differs — so they
   * are declared here beside their parents.
   */
  SettingsExtraTimes: undefined;
  /** Settings → Prayer times → Your mosque's timetable. */
  SettingsOwnTimetable: undefined;
  SettingsDailyReminders: undefined;
  SettingsPrayerSounds: undefined;
  SettingsDhikrReminders: undefined;
  SettingsHelpMihrab: undefined;
  SettingsAttributions: undefined;
  /** Settings → Log: how the Log counts, and its reminder. */
  SettingsLog: undefined;
  /** Settings → Prayer times → Calendar & Ramadan. */
  SettingsCalendar: undefined;
  /** Settings → Notifications → Silence the phone (Android). */
  SettingsPrayerSilence: undefined;
  /** Settings → Quran → While you read. */
  SettingsQuranReading: undefined;
  /** Settings → Quran → Khatmah & bookmarks. */
  SettingsQuranKhatmah: undefined;
};
