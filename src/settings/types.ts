// tokens-ok: default accent hexes for stored settings
import type { AlertStay } from '../notifications/alertStay';
import { DEFAULT_IQAMAH_ALERT_LEAD, DEFAULT_IQAMAH_MINUTES, type IqamahMinutes } from '../prayer/iqamah';
import type { FastCheckUntil } from '../ramadan/fastCheck';
import type { AuthoritySetting } from '../hijri/authorities';
import type { SkyVariant } from '../theme/skyMoods';
import type { HijriCalendarSetting } from '../hijri/calendarSetting';
import type { UserMonthStart } from '../hijri/userMonthStarts';
import type { ImsakRule } from '../providers/imsak';
import type { Madhab } from '../prayer/madhab';
import type { HighLatitudeRuleId } from '../prayer/calculationPreferences';
import type { PrePrayerReminderMinutes } from './prePrayerReminder';
import type { NotificationSoundId } from '../notifications/notificationSounds';
import type { PrayerOffsetMinutes } from './prayerOffsets';
import type { AlertModeMap } from './alertModes';
import type { OwnTimetable } from './ownTimetable';
import { DEFAULT_PRAYER_SILENCE, type PrayerSilenceSettings } from './prayerSilence';
import { DEFAULT_GARMIN_WATCH, type GarminWatchSettings } from './garminWatch';
import type { ClockFormat } from '../utils/clockFormat';
import type { DhikrReminder } from '../dhikr/dhikrReminders';
import { DEFAULT_READING_SCALE } from '../theme/readingText';
import { DEFAULT_ISHRAQ_RULE, type IshraqRule } from '../prayer/ishraqRule';
import { DEFAULT_TODAY_TURN, type TodayTurn } from '../prayer/todayTurn';

export type LocationMode = 'automatic' | 'manual';

export const PRAYER_DATA_PROVIDER_IDS = [
  'aladhan',
  'islamiska_forbundet',
  'habous',
  'marw',
  'muis',
  'jakim',
  'kemenag',
  'london',
  'kmdb',
  'shuro',
  'dagestan',
  'bashkortostan',
  'dumrt',
  'cdum',
  'kmsh',
  'grandmufti',
  'egypt',
  'kuwait',
  'qatar',
  'jordan',
  'kazakhstan',
  'brunei',
  'banuri',
  'uae',
  'tehran',
  'wifaq',
  'tunisia',
  'saudi',
  'norway',
  'maldives',
  'srilanka',
  'mjc',
  'oman',
  'namazvakti',
  'diyanet',
  'igmg',
  'iggo',
  'local_adhan',
  // The timetable the reader loaded for their own mosque (settings/ownTimetable.ts).
  'own_timetable',
] as const;
export type PrayerDataProviderId = (typeof PRAYER_DATA_PROVIDER_IDS)[number];

/**
 * Which look the app is drawn in: the system's light or dark, one of them
 * pinned, or 'sky' — one look through light and dark, painted in the
 * colours of the hero's sky as it is now (theme/skyTheme.ts).
 */
export type AppearancePreference = 'system' | 'light' | 'dark' | 'sky';

export type AppLanguage = 'en' | 'sv' | 'ar' | 'bn' | 'ur' | 'hi' | 'fr' | 'es' | 'de' | 'tr' | 'id' | 'ru' | 'zh';

/**
 * Next-prayer row colour on the home screen widget: a preset or a custom
 * hex.
 *
 * 'dynamic' was removed on 2026-08-27. The Android widget does not follow
 * Material You any more — the app still may — and no picker on any
 * platform offered it. A stored 'dynamic' from an older build fails
 * `coerceWidgetHighlightId` and lands on the default, which is the colour
 * it was already being drawn in.
 */
export type WidgetHighlightId =
  | 'green'
  | 'teal'
  | 'blue'
  | 'amber'
  | 'custom';
/** The hero's sky band: painted, or drawn as a chart — see `heroLook`. */
export type HeroLook = 'sky' | 'track';
export const DEFAULT_HERO_LOOK: HeroLook = 'sky';
export function isHeroLook(v: unknown): v is HeroLook {
  return v === 'sky' || v === 'track';
}

/**
 * App accent color id — task #127.
 *
 * Drives the in-app accent (`palette.accent`) AND, when dynamic colors
 * are OFF, also drives the widget highlight (so the user picks a color
 * once and both follow). Dynamic colors flips both to OS Material You /
 * iOS dynamic; the picker is hidden in that mode.
 *
 * Note: 'dynamic' is intentionally absent here — the unified
 * dynamic-color toggle on AppearanceCard handles that case.
 */
export type AppAccentId =
  | 'green'
  | 'teal'
  | 'blue'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'custom';

/**
 * A user-saved location preset — task #18.
 *
 * Lets the user keep "Home", "Work", "Trip to Mecca" etc. as named snapshots
 * and switch between them with one tap. Coordinates are PII so the entire
 * preset list lives in encrypted storage (see `secureStorage.ts`).
 *
 * The active preset's coordinates are also copied into `manualLatitude` /
 * `manualLongitude` / `manualLocationLabel` so the rest of the app keeps
 * reading those fields without needing to know about presets — the preset
 * system is purely additive.
 */
export type LocationPreset = {
  /** Stable opaque id (uuid-like string). */
  id: string;
  /** User-given name, e.g. "Home", "Office". */
  name: string;
  latitude: number;
  longitude: number;
  /** Optional place-name label captured at save time, e.g. "Stockholm, Sweden". */
  label?: string;
};

export const WIDGET_BACKGROUND_MODES = ['app', 'system', 'dark', 'light', 'custom'] as const;
export type WidgetBackgroundMode = (typeof WIDGET_BACKGROUND_MODES)[number];
/** The cards 'dark' and 'light' draw (PrayerWidgetProvider BG_DARK_RGB, BG_LIGHT_RGB). */
export const WIDGET_BACKGROUND_DARK = '#1C1C1E';
export const WIDGET_BACKGROUND_LIGHT = '#FAF7F2';

export type PrayerAppSettings = {
  /** Follow OS light/dark, or force one mode. */
  appearance: AppearancePreference;
  /**
   * When theme is System, use platform semantic colors (iOS system colors,
   * Android Material / dynamic color). Ignored when appearance is not system.
   */
  useSystemDynamicTheme: boolean;
  /** When dark, use #000 background (OLED); ignored in light mode. */
  pureBlackDark: boolean;
  dataProvider: PrayerDataProviderId;
  /**
   * When true, coordinates in Sweden use Sweden (city-list) prayer times; outside Sweden, AlAdhan.
   * Choosing a provider from the list sets this to false.
   */
  dataProviderAuto: boolean;
  /** Whether the hidden data-statistics toggle has been revealed (unlocked by
   *  tapping the version 5× in Settings, like Android developer mode). */
  dataStatsUnlocked: boolean;
  /** Show the data-statistics card at the bottom of Home (source, coverage,
   *  refresh timing, last server-run status). Diagnostic; default off. */
  showDataStats: boolean;
  /**
   * Is that panel unfolded? Defaults to folded.
   *
   * It is the longest card on the Today screen by a distance — a source
   * row, the device's cache, and then five rows and a note for each of
   * the two prepared datasets — and it is a diagnostics card: read
   * closely once when something looks wrong, glanced at the rest of the
   * time. Folded it is one row, and the row still carries the server
   * status dot, which is the fact worth a glance.
   *
   * Persisted rather than screen-lifetime state, because the answer to
   * "do I want to see this" does not change between one visit to Today
   * and the next — and because the panel itself is behind a flag someone
   * had to unlock deliberately, so their choice about it is worth
   * keeping.
   */
  dataStatsExpanded: boolean;
  /**
   * Put the practice graph on Home as well as the Log tab. Off by default:
   * Home is the screen you open to find out when to pray, and a record of
   * how the last three months went is not that question.
   */
  showPracticeOnHome: boolean;
  /**
   * The heart above the countdown on Today that opens Settings → About →
   * Help Mihrab. On by default; turned off from that same page.
   */
  showHelpMihrabOnHome: boolean;
  /** The headphones on Today, which turn it to the Tilawah player (home/tilawah). */
  showTilawahOnToday: boolean;
  calculationMethod: number | 'auto';
  /**
   * The ʿaṣr shadow: 1 for the Ḥanafī 2:1, 0 for the 1:1 the rest take.
   * Still the thing the calculator is given — `madhab` sets it rather
   * than replacing it, so no stored value changed meaning in #21.
   */
  school: number;
  /**
   * Which school was chosen, or null for Custom — issue #21.
   *
   * Null on every existing install, which is what makes the upgrade cost
   * nothing: their toggles as they stand, no school claimed, not a minute
   * different. Picking one sets `school` and, under Mālikī, renames the
   * farḍ at dawn to Ṣubḥ (#22). It turns nothing on: the second times
   * add rows and fire alerts, so they keep their own toggle.
   *
   * See src/prayer/madhab.ts, including why four names map to two
   * computed answers.
   */
  madhab: Madhab | null;
  /**
   * What stands in for Fajr and Isha on the summer nights north of about
   * 48.5° when the sun never sinks far enough — AlAdhan's three rules,
   * under its names, applied the same online and on the phone.
   */
  highLatitudeRule: HighLatitudeRuleId;
  /** The Fajr and Isha twilight angles behind the Custom method (id 99). */
  customFajrAngle: number;
  customIshaAngle: number;
  locationMode: LocationMode;
  manualLatitude: number;
  manualLongitude: number;
  /** Set when the user picks a place from search (optional). */
  manualLocationLabel?: string;
  /** False until the user picks GPS or manual setup on first launch. */
  locationOnboardingComplete: boolean;
  /** UI language (English, Swedish, Arabic). */
  language: AppLanguage;
  /**
   * How clock times are drawn — issue #18.
   *
   * 'auto' follows the device's own 12/24-hour switch, which is what a
   * clock on the same screen does. '12' and '24' are the user saying
   * they want something other than that, and are honoured over both the
   * device and the app language.
   *
   * Display only. Every stored and transmitted time stays canonical
   * 24-hour `HH:mm` — the widgets parse it. See `utils/clockFormat.ts`.
   */
  clockFormat: ClockFormat;
  /**
   * True once the user has chosen a language themselves.
   *
   * The difference matters: an app that has never been told which language
   * to speak should follow the phone, and one that has been told should not
   * change its mind because the phone did. Without this flag the two cases
   * are the same stored string.
   */
  languagePicked: boolean;
  /** Last coordinates used for API/GPS (for month view when GPS). */
  lastFetchedLatitude?: number;
  lastFetchedLongitude?: number;
  /** Reverse-geocoded city name for the CURRENT automatic-mode location.
   *  Surfaced on the location chip so automatic mode names the city (not just
   *  coords). Derived from location, so stored in the encrypted slice. */
  autoLocationLabel?: string;
  notificationsEnabled: boolean;
  /**
   * Extra notification this many minutes before each prayer (0 = off).
   * Only applies when `notificationsEnabled` is true.
   */
  prePrayerReminderMinutes: PrePrayerReminderMinutes;
  /**
   * The reminder's own sound (issue #165): null for the phone's
   * notification tone, otherwise the token of the file the reader brought
   * for it (`notifications/reminderSound.ts`).
   */
  prePrayerReminderSoundToken: string | null;
  /** Notification sound profile for prayer alerts/reminders. */
  notificationSound: NotificationSoundId;
  /**
   * How each prayer and each optional time announces itself — adhan,
   * notification or silent. Keyed by row (`Fajr`, `Sunrise`, …).
   *
   * Sparse on purpose. A key that is absent means "whatever the app did
   * before this setting existed" — see `alertModeFor` — so an upgrade
   * sounds identical until somebody actually changes a row, and the
   * global sound picker keeps working for everyone who never does.
   */
  prayerAlertModes: AlertModeMap;
  /**
   * ANDROID: play the adhan through the alarm stream, so the ringer switch
   * does not silence it (issue #9).
   *
   * A notification channel's audio carries `USAGE_NOTIFICATION`, which
   * Android routes to the notification stream — the one the ringer
   * silences. That is correct behaviour and useless to someone who
   * silences their phone and still wants to be called to prayer.
   * `USAGE_ALARM` goes to the alarm stream, which the ringer does not
   * touch, for the same reason an alarm clock still goes off.
   *
   * Off by default: it is louder than what the user agreed to when they
   * turned notifications on, and a prayer alert that ignores a silenced
   * phone should be asked for rather than assumed.
   *
   * Does nothing on iOS. Notification sounds there obey the physical
   * silent switch and only the Critical Alerts entitlement overrides it,
   * which Apple grants to health and public-safety apps.
   */
  adhanUsesAlarmStream: boolean;
  /**
   * ANDROID: logging the prayer from its alert, snoozing it, or opening the
   * alert lets the adhan play on, instead of stopping it. Off by default.
   *
   * On Android the adhan is the alert's own sound, and taking the alert
   * away is what stops it: Log prayer and Snooze took it away, and so did
   * a tap that opened the app. With this on they leave the alert exactly
   * as it is (`keepAdhan.ts`: even changing it stops the sound); the alarm
   * screen's Log and Snooze close the screen and leave the sound. Swiping
   * the alert away still stops it: that is the system's own way to silence
   * it, and the one way that needs no button. Nothing changes on iOS,
   * whose notification sound the app does not hold.
   */
  adhanKeepsPlaying: boolean;
  /**
   * ANDROID: the five prayers' alerts take the whole screen when the phone is
   * locked or its screen is off, like an alarm clock — issue #63. The sound
   * is untouched (it stays each row's mode); this only decides how the alert
   * looks. Off by default: it wakes the screen, and that should be asked for.
   * See `notifications/fullScreenAlarm.ts`. Never shown on iOS, which has no
   * full-screen notifications for an app like this.
   */
  prayerAlertFullScreen: boolean;
  /**
   * ANDROID: how long that page stays over the lock screen (#180). It is lit
   * for ten minutes at most, whatever is chosen; after that the phone goes
   * dark as it does by itself, and the page is there when it is woken.
   * See `notifications/alertStay.ts`.
   */
  prayerAlertStay: AlertStay;
  /**
   * ANDROID: put the phone on Do Not Disturb around the prayers chosen,
   * for the mosque — issue #60. See `settings/prayerSilence.ts`. Never
   * shown on iOS, which lets no app touch silent mode or Focus.
   */
  prayerSilence: PrayerSilenceSettings;
  /**
   * ANDROID: the next days' prayer times to a Garmin watch through
   * Gadgetbridge, for the Mihrab watch face and data field —
   * garmin/README.md. See `settings/garminWatch.ts`.
   */
  garminWatch: GarminWatchSettings;
  /** Android: widget background opacity 0–100. */
  androidWidgetBackgroundOpacity: number;
  /**
   * Android: whose colour the widgets' card is. 'app' (the default) follows
   * the app — its Sky theme's hour, its tinted surfaces, its own light or
   * dark. 'system' is light or dark with the phone's dark mode, whatever
   * the app is set to. 'dark', 'light' and 'custom' are a colour that stays.
   */
  androidWidgetBackgroundMode: WidgetBackgroundMode;
  /** With `androidWidgetBackgroundMode` 'custom': #RRGGBB. */
  androidWidgetBackgroundCustomHex: string;
  /**
   * Android: the widgets' highlight is their own (`widgetHighlightId`), not
   * the app's accent. Off (the default) it is the app's accent on any
   * background, and follows it. Under the 'app' background it is always
   * the app's.
   */
  androidWidgetHighlightOwn: boolean;
  /**
   * Android: the widgets' text is drawn in the highlight's colour (the
   * app's accent, unless the widgets have their own), kept readable on the
   * card. Off: `androidWidgetTextColor` (Automatic, or a colour).
   */
  androidWidgetTextAccent: boolean;
  /** Highlight style for the widget next-prayer row. */
  widgetHighlightId: WidgetHighlightId;
  /** When `widgetHighlightId` is `custom`, #RRGGBB (e.g. #6BC98A). */
  widgetHighlightCustomHex: string;
  /**
   * The Hijri calendar every Hijri date is read in — `hijri/calendar.ts`:
   * Automatic (the prayer source's own authority, where it prints its month
   * starts; `hijri/calendarSetting.ts`), the arithmetic one, Indonesia's
   * government/NU (MABIMS) or Muhammadiyah (KHGT) tables, or an authority's
   * own (`hijri/authorityCalendars.ts`).
   */
  hijriCalendar: HijriCalendarSetting;
  /**
   * Marks that a stored arithmetic calendar was moved to Automatic once
   * (December 2026, when Automatic arrived): before it, the arithmetic one
   * was what every install carried without choosing it. Its presence keeps
   * a later choice of the arithmetic calendar from being moved again.
   */
  hijriCalendarFollowsSource: boolean;
  /** Days to move that calendar by, −2…+2: +1 shows tomorrow's date. */
  hijriAdjustDays: number;
  /**
   * The Hijri date moves on at maghrib instead of at midnight
   * (`hijri/hijriDayStart.ts`). Off by default: the date of the civil day,
   * as the app always showed. It changes what is printed as the date NOW —
   * Today, the widgets, the Live Activity — and nothing that is counted.
   */
  hijriDateFromMaghrib: boolean;
  /**
   * Android Auto: a row at the head of the Tilawah tab with the next prayer
   * and its time (`car/carNextPrayer.ts`). Off by default: it is the one
   * thing Mihrab lists in the car that is not something to play.
   */
  carShowNextPrayer: boolean;
  /**
   * Ramadan and Shawwal as the user confirmed them where they live
   * (`hijri/userMonthStarts.ts`), applied inside the Hijri conversion.
   * Empty until the app has asked and been answered.
   */
  hijriUserMonthStarts: UserMonthStart[];
  /**
   * Ask, the evening before Ramadan and on the evening of its 29th, whether
   * the month has been announced (`ramadan/ramadanYear.ts`). Off: the
   * calendar's dates are taken as they are.
   */
  ramadanConfirmEdges: boolean;
  /**
   * Whose Ramadan and Eid announcement the app follows when the user has
   * not answered (`hijri/authorities.ts`, docs/ramadan-excused-plan.md
   * §4.10): 'auto' (the national authority of the location's country,
   * where the app lists one), 'none', or an authority.
   */
  hijriAnnouncementAuthority: AuthoritySetting;
  /**
   * When Imsak is (`providers/imsak.ts`): the source's own (the default,
   * and what the app always showed), or minutes before the Fajr shown.
   */
  imsakRule: ImsakRule;
  /**
   * How long today's fast check stays on Today after the card has turned
   * to the next day. No longer shown in Settings or used on Today (the
   * line it timed was removed, 2026-12-16); kept so a stored value still reads.
   */
  ramadanFastCheckUntil: FastCheckUntil;
  /**
   * The two Ramadan questions as notifications (`notifications/ramadanAlerts.ts`).
   * On by default, but only sent while the app already holds notification
   * permission: these two never ask for it (plan D14).
   */
  ramadanAskNotify: boolean;
  /** After Maghrib on a Ramadan day with no fast recorded: "Fasted" / "Not fasted". */
  ramadanFastLogAlert: boolean;
  /** A notice before Imsak on each Ramadan day. */
  ramadanSuhoorAlert: boolean;
  /** How long before Imsak the Suhoor notice comes, in minutes. */
  ramadanSuhoorLeadMinutes: number;
  /** At Maghrib before each odd night of the last ten. */
  ramadanOddNightAlert: boolean;
  /** "N days to make up", on the Monday/Thursday reminder and 30 days before Ramadan. */
  fastMakeUpReminder: boolean;
  /**
   * The Fast button on Maghrib's row on days outside Ramadan too, for a
   * voluntary or make-up fast (`ramadan/fastCheck.ts`,
   * `voluntaryFastCheckShown`). Off by default: outside Ramadan most days
   * are not fasted, and a button on every one of them is noise.
   */
  fastCheckOutsideRamadan: boolean;
  /** Android prayer-times widget: the text colour, #RRGGBB. Secondary text
   *  is the same colour, faded. */
  androidWidgetTextColor: string;
  /** Android prayer-times widget: show the city. */
  androidWidgetShowLocation: boolean;
  /** Android prayer-times widget: show the countdown to the next prayer. */
  androidWidgetShowCountdown: boolean;
  /** Android prayer-times widget: show the table of the day's times. */
  androidWidgetShowTable: boolean;
  /** Android prayer-times widget: size of the prayer times, percent
   *  (`WIDGET_TIME_SCALE_MIN`–`WIDGET_TIME_SCALE_MAX`). */
  androidWidgetTimeScale: number;
  /**
   * Issue #111, both platforms: for this many minutes after one of the
   * five prayers comes in, the prayer-times widgets count up from it
   * ("12:34 since Dhuhr") instead of down to what is next. 0 is off, the
   * default — the widgets as they always were. One of
   * `WIDGET_SINCE_ADHAN_CHOICES`.
   */
  widgetSinceAdhanMinutes: number;
  /**
   * User's saved location presets — task #18. Always-present (never
   * undefined); empty array means no presets saved yet.
   */
  locationPresets: LocationPreset[];
  /**
   * Id of the preset currently in use. When set, `manualLatitude` /
   * `manualLongitude` / `manualLocationLabel` mirror the matching preset's
   * fields (the rest of the app still reads from `manual*`). When the user
   * edits coords directly or picks a new place, this is cleared.
   */
  activeLocationPresetId?: string;
  /** Mosques' own timetables the reader loaded, one to a place (`ownTimetable.ts`), kept with the coordinates. */
  ownTimetables?: OwnTimetable[];
  /**
   * Each location's own prayer-time source (`locationProviders.ts`), keyed
   * by `locationKeyOf`: "My location", each saved location, an unsaved
   * picked place. `dataProvider` / `dataProviderAuto` mirror the active
   * one's.
   */
  locationProviders?: Record<string, { auto: boolean; provider: PrayerDataProviderId }>;
  /**
   * Per-prayer offsets in minutes — task #22. Allows the user to nudge
   * each prayer ±N minutes to match a local mosque schedule. Empty object
   * (default) means no offsets are applied. See `applyOffsets()` in
   * `src/settings/prayerOffsets.ts` for the math; the values are applied
   * AFTER provider validation but BEFORE caching/widget push so a buggy
   * offset never poisons the cache.
   */
  prayerOffsets: PrayerOffsetMinutes;
  /**
   * Onboarding flow completion flag — task #30 + follow-up #60.
   *
   * False on first launch; flipped true when the user completes (or
   * skips) the OnboardingScreen flow. Distinct from
   * `locationOnboardingComplete` which gates only the location step —
   * this gates the wider welcome / notifications / exact-alarms flow.
   */
  onboardingComplete: boolean;
  /**
   * Active Quran translation edition — task #96.
   *
   * Empty string means "follow app language" (the default). When set,
   * the QuranSurahScreen reads that edition regardless of locale. The
   * text ships as an app asset at `assets/quran/translations/{id}.json`
   * rather than inside the JS bundle; see `src/quran/translations.ts`
   * for the registry and the loader.
   */
  quranTranslationEdition: string;
  /**
   * Reading mode for the QuranSurahScreen — task #97.
   *
   * `mushaf` (default since v2.7.27) is the interactive Arabic page
   * reader — opening a surah lands on the raw mushaf. `withTranslation`
   * shows ayah-by-ayah cards with Arabic + translation. The header
   * toggle persists the user's last choice.
   *
   * Only consulted while `quranVerseByVerseEnabled` below is on. With it
   * off there is one reader, and this is a memory of the last time there
   * were two.
   */
  quranReadingMode: 'withTranslation' | 'mushaf';
  /**
   * Migration marker (v2.7.27): set once the mushaf-as-default reading
   * mode has been applied to this install. Never removed — additive
   * schema. See `storage.ts`.
   */
  quranModeMushafDefault: boolean;
  /**
   * Is the verse-by-verse reader offered at all?
   *
   * The muṣḥaf is what this app opens a surah as. The other reader — the
   * ayah-by-ayah list with the translation under each one — used to be
   * one tap away in every reader header, which put a second answer to
   * "what does the Qur'an look like" in front of everybody whether or not
   * they wanted one. Off, it is not there: no toggle in the header, and
   * `quranReadingMode` below is not consulted.
   *
   * On, nothing about the old behaviour changes — the header toggle is
   * back and `quranReadingMode` remembers which reader you were last in.
   * That pref is deliberately left alone while this is off rather than
   * rewritten to 'mushaf', so someone who turns the reader back on lands
   * in the view they left.
   *
   * Grandfathered rather than reset: an install that was sitting in the
   * verse-by-verse reader AFTER the muṣḥaf became the default had chosen
   * it, so `storage.ts` turns this on for them once and the update is
   * invisible. An install that predates that default was merely sitting
   * in the old one, which is not a choice — see the migration there.
   */
  quranVerseByVerseEnabled: boolean;
  /**
   * How big the reader's own long-form text is drawn: the Qur'an's
   * translation and tafsir, and a dua: its Arabic, translation and pronunciation.
   * A MULTIPLIER on the shipped sizes, on top of the system font scale
   * rather than instead of it — see `theme/readingText.ts` for the ladder
   * and for what is deliberately left out of it (the Quran's Arabic, the compact
   * cards, the shared image).
   *
   * Here and not in the Qur'an's own prefs blob because it covers the
   * duas too, and one pair of eyes should not have to set it twice.
   */
  readingTextScale: number;
  /** Every dua's card shows how it is pronounced, what it means, and its hadith, without being asked. */
  duaShowPronunciation: boolean;
  duaShowTranslation: boolean;
  duaShowHadith: boolean;
  /** What is not shown on every dua has no button on the card either. */
  duaHideButtons: boolean;
  /** A group of duas opens one dua at a time, not as a list. */
  duaOneAtATime: boolean;
  /** There, the tap that reaches a dua's number goes on to the next by itself. */
  duaAutoNext: boolean;
  /**
   * Day-before fasting reminder — task #98.
   *
   * When true, schedules a notifee notification the evening before
   * each Monday, Thursday, and curated special day (Ashura, Arafah,
   * White Days, 6 of Shawwal, 1 Ramadan).
   */
  fastingRemindersEnabled: boolean;
  /** Hour of the day (0-23) the day-before fasting reminder fires. */
  fastingReminderHour: number;
  /**
   * Journal log-from-notification — task #99.
   *
   * When true, the prayer-time notification gets a "Log prayer" action
   * that opens the journal pre-targeted to today's row for that prayer.
   */
  journalNotificationActionsEnabled: boolean;
  /**
   * End-of-day "log all as complete" reminder — v2.8.5.
   *
   * Fires ten minutes after Isha and offers a single action that marks
   * the whole day's five prayers on-time. It exists because the day's
   * logging is otherwise five separate acts of bookkeeping performed
   * while you are trying to pray, and most days the honest answer is
   * "all five, yes".
   *
   * The notification carries the DATE IT WAS FOR in its payload, so a
   * reminder answered the next morning still logs the night it belongs
   * to — a 10pm prompt is one people sleep through.
   */
  endOfDayLogReminderEnabled: boolean;
  /**
   * Mark late logs as late — issue #74, off by default.
   *
   * A prayer logged from the notification, the full-screen alarm or a Log
   * Today widget is recorded `on-time`. With this on, one logged in the
   * second half of its window, or after it, is recorded `late` instead.
   * Logs made in the app are not affected. See `journal/logTiming`.
   */
  logLateByClock: boolean;
  /**
   * Stop a prayer's alerts once it is logged — on by default.
   *
   * A prayer logged as prayed takes with it what was still waiting for it:
   * a snoozed reminder, the iqamah's alert, the reminder before it, and the
   * quiet the phone is in for it. See `notifications/prayedLeftovers`.
   */
  clearAlertsWhenPrayed: boolean;
  /** A dua, or the reward its hadith names, in a small notice when a prayer, a sunnah or a fast is logged (`moments/`). */
  duaWhenLogged: boolean;
  /**
   * The launch run — on by default. A launch opens on a picture of the
   * Today screen (native/LaunchSnapshot.ts); with this on, the picture's
   * hero is posed at the current prayer and runs from there to now once
   * the live screen is under it (boot/launchWarp.ts). Off, the picture
   * is of the screen as it was left, nothing is posed or run, and it
   * simply fades into the live screen: the quickest way to it.
   */
  launchAnimation: boolean;
  /**
   * Minimal — one thing per screen. Today is the sky, the countdown, the
   * next prayer's name and time, the rail and a line of where and when;
   * the day's times are a tap away in a sheet. The other tabs keep the
   * one thing each is for and stand down their chrome. Off by default:
   * the full page is the page people know.
   */
  minimalUi: boolean;
  /**
   * Under Minimal, the tab bar's small icons stay up instead of the dots
   * (MinimalTabBar) — for a reader who finds a page by its icon rather
   * than its place in the row. On by default: six small icons say which
   * page is which at a glance, where six dots only say how many.
   */
  minimalTabIcons: boolean;
  /**
   * App accent color id — task #127. Drives the in-app accent and (when
   * `useSystemDynamicTheme` is off) also the widget highlight via the
   * sync logic in `syncWidgetUiHints.ts`. When `useSystemDynamicTheme`
   * is on, this is ignored and both app + widget use Material You.
   */
  appAccentId: AppAccentId;
  /** When `appAccentId` is 'custom', the user-picked #RRGGBB hex. */
  appAccentCustomHex: string;
  /**
   * Colour theme (storage key kept as `tintedSurfaces` for additive
   * migration). Curated theme: dark-mode surfaces take a profile built
   * from the chosen preset accent; light stays classic. Custom hex is
   * barred from surfaces; the six presets remain.
   *
   * Off by default: Classic, the app's own paper and ink, is what a reader
   * who leaves the Sky theme finds until they pick a colour. A value already
   * kept is left as it is. Mutually exclusive
   * with `useSystemDynamicTheme`: turning system colours on clears this;
   * the Appearance card also disables the system-colours toggle while a
   * colour theme is on.
   *
   * The drawn time-of-day hero is exempt: it is a clock, not a theme.
   *
   * Reaches native (widget / Live Activity / notifications) because those
   * render outside React — see `syncWidgetUiHints.ts`, the Live Activity
   * payload, and the prayer-notification builder.
   */
  /**
   * Which colours the Sky theme wears (theme/skyMoods.ts): 'vibrant', the
   * representative palette it first shipped with, or 'realistic', the sky
   * as it looks over a nearly neutral page — the default. Picked under
   * Appearance and in the walkthrough when Sky is the theme; kept when it
   * is not, for the next time it is.
   */
  skyVariant: SkyVariant;
  /**
   * How the hero's sky band is drawn (screens/home/trackModel.ts):
   * 'sky', the painted sky with the sun and the moon on their arc, or
   * 'track', the same band as a chart — the horizon as a hairline,
   * today's track of the sun (the moon's by night) to scale from the
   * reader's coordinates, the body on it and the next prayer's ring.
   * Under every theme; the text, the rail and the page do not move.
   */
  heroLook: HeroLook;
  tintedSurfaces: boolean;
  /**
   * Custom colours the user has kept, newest first — see
   * `src/settings/accentColors.ts` for the shape and the cap.
   *
   * The ACTIVE custom colour is still `appAccentCustomHex`; this is the
   * shelf it can be got back from. Before it existed, choosing a preset
   * and returning to custom lost whatever had been typed, so every trip
   * back meant retyping six hex digits from memory.
   */
  savedAccentColors: string[];
  /**
   * Live Activity / persistent prayer-countdown notification — task #128.
   *
   * When ON, the app pins an ongoing notification (Android) or starts an
   * ActivityKit Live Activity (iOS 16.1+) showing the countdown to the
   * next prayer plus the rest of the day's times. Off by default so
   * notifications don't surprise upgraders.
   */
  liveActivityEnabled: boolean;
  // ── Retained-but-unused (since v2.1.0-beta.5) ──────────────────────────
  // These Live Activity display knobs were removed from the UI: Sunrise is
  // always shown and the Hijri/location captions are always omitted. The
  // fields are kept because the settings schema is additive-only (removing a
  // field breaks upgraders, see CLAUDE.md §12). Nothing reads them anymore.
  liveActivityCompactMode: boolean;
  liveActivityShowSunrise: boolean;
  liveActivityShowHijri: boolean;
  liveActivityShowLocation: boolean;
  /**
   * Visual style for the Android Live Activity. Both preserve the Android 16
   * status-bar chip + the always-on ongoing notification.
   *   'timeline'  — the full prayer-day ProgressStyle timeline with a marker at
   *                 each prayer and an inline countdown in the title.
   *   'countdown' — countdown-focused: the live countdown is the prominent title,
   *                 with the next prayer's name + clock time beneath it (default).
   * Android only; ignored on iOS.
   */
  liveActivityDesign: 'timeline' | 'countdown' | 'markers';
  /*
   * `liveActivitySecondMetric` used to live here: a picker on the countdown
   * design offering 'off', 'time' (the next prayer's clock time beside the
   * countdown) and, before that, a stopwatch counting up since the previous
   * prayer.
   *
   * The stopwatch went first — on a card whose whole point is one number
   * falling to zero, a second clock climbing away from it reads as a
   * contradiction rather than as more information. That left two choices,
   * and then the answer to "should the card also say what time the prayer
   * is" turned out to be yes, always: it is the one fact the countdown does
   * not carry, it costs a line the card already has room for, and nobody
   * chooses to know less. A picker with one sensible answer is a question
   * that should not have been asked, so the setting is gone and the clock
   * time is simply always there. Anything an old install stored is ignored.
   */
  /**
   * Whether the Live Activity card carries its lock-screen toggle button.
   *
   * Android only, and OFF by default (it was on, the behaviour it had before
   * the toggle existed). The card has room for two actions and the other
   * one — muting the next adhan — is the one people reach for; someone who
   * never hides the card from their lock screen is carrying a button they
   * will never press, on a surface where space is the scarce thing. Absent
   * means off, everywhere it is read.
   */
  liveActivityLockButton: boolean;
  /**
   * Keep the Live Activity — on Android the notification, the status-bar
   * chip, the lock screen and the always-on display — out of sight until
   * this many minutes before the next prayer. 0 shows it all day. On Apple's
   * devices from iOS 26 and macOS 27.3 (`liveActivityCanWait`).
   */
  liveActivityShowBeforeMinutes: number;
  /**
   * iPhone, iPad and Mac: whether the night times that are switched on
   * (Islamic midnight, the thirds) are in the Live Activity too. Sunrise
   * always is.
   */
  liveActivityShowNightTimes: boolean;
  /**
   * Non-prayer time toggles. Each gates one optional entry across the prayer
   * table, notifications, home-screen widget, and Live Activity. All three use
   * the default notification sound (never the adhan).
   *
   *  - `sunriseEnabled` — kill-switch for Sunrise (defaults ON: existing
   *    behaviour). When off, Sunrise disappears everywhere.
   *  - `islamicMidnightEnabled` — Islamic Midnight, the midpoint of the night
   *    (Maghrib → Fajr). Defaults OFF.
   *  - `lastThirdEnabled` — start of the last third of the night (Qiyām
   *    al-Layl). Defaults OFF.
   *  - `firstThirdEnabled` — the END of the first third of the night, which
   *    in the Mālikī reckoning is where Ishāʾ leaves its preferred window
   *    for its late one (issue #14). Unlike the other two it belongs to the
   *    night that BEGINS today, so it sits after Ishāʾ. Defaults OFF.
   */
  sunriseEnabled: boolean;
  islamicMidnightEnabled: boolean;
  lastThirdEnabled: boolean;
  firstThirdEnabled: boolean;
  /**
   * Ishrāq — when the prayer after sunrise may begin (issue #157). Defaults
   * OFF. It sits after Sunrise, and `ishraqRule` says whose reading of "a
   * spear's length" the time follows (`prayer/ishraqTime.ts`).
   */
  ishraqEnabled: boolean;
  ishraqRule: IshraqRule;
  /**
   * COUNT A DAY FROM MAGHRIB, NOT FROM MIDNIGHT. Defaults OFF.
   *
   * The Islamic day begins at sunset, which is how a khatmah read in
   * Ramadan is counted: tarawih at 21:00 belongs to the day beginning, and
   * a sitting that runs past midnight is one night's reading rather than
   * two days'. Off, everything answers by the local calendar day exactly
   * as it always did.
   *
   * It is opt-in because it moves a boundary people have a habit around,
   * and because the first evening after switching it on shows "today's
   * reading" starting over — the stored snapshot was taken under the other
   * rule. Nothing is lost, and nothing is recomputed behind the reader.
   *
   * What it governs is what gets COUNTED in a day: the khatmah's portion,
   * and which day an Islamic event falls on. It deliberately does not move
   * the prayer table, which turns after the last time of the day
   * (`dayRollover`), nor the Log, whose records are keyed to events rather
   * than to a boundary — see `hijri/islamicDay`.
   */
  islamicDayFromMaghrib: boolean;
  /**
   * Mālikī second times — issue #19. Defaults OFF.
   *
   * In the Mālikī reckoning each prayer has a preferred window
   * (*ikhtiyārī*) and a late one (*ḍarūrī*) that is still valid but
   * entered without excuse only at a cost. When this is on, each prayer
   * on the Today card says when its preferred window closes.
   *
   * Not a row and not a notification: five more rows would double the
   * card, and the useful fact is an annotation on a prayer, not an event
   * of its own. See `src/prayer/daruriTimes.ts` for the boundaries, which
   * of them are geometry and which are a model of a colour, and why the
   * shadow is always 1:1 whatever `school` says.
   */
  malikiSecondTimesEnabled: boolean;
  /**
   * When the Today page moves on to tomorrow's times (`prayer/todayTurn.ts`,
   * `dayRollover.ts`). By default once ʿIshāʾ is logged or its chosen time
   * is over — not the moment it begins, which took its row and its check off
   * the screen just as it became the prayer to pray.
   */
  todayTurn: TodayTurn;
  /**
   * Which of the five second-time boundaries send a notification —
   * issue #19. A subset of `DARURI_KEYS`; empty by default, and empty is
   * the whole point.
   *
   * Five more alerts a day, on top of the five prayers, the advance
   * reminders and whichever of Sunrise and the night marks are on, is
   * how an app teaches people to swipe its notifications away — which
   * costs more than these are worth, including for the prayer alerts
   * that were already working. So showing the times and announcing them
   * are separate decisions, and the second one is made a prayer at a
   * time.
   */
  malikiSecondTimeAlerts: string[];
  /**
   * Whether the boundaries are DRAWN in the day's times — issue #19.
   *
   * Separate from the feature switch above, because the reporter asked
   * for the alerts and specifically not the rows: *"Having an additional
   * time in the rows will just make the UI compact and bad looking."*
   * Until this existed the only way to get the notifications was to turn
   * on the thing he had asked not to have, since both the card and the
   * alert schedule hung off one switch.
   *
   * Defaults to true, so turning the feature on gives what it always
   * gave and nobody who already had the rows loses them.
   */
  malikiSecondTimeRows: boolean;
  /**
   * Leave a second time off the card where it is the next prayer's own
   * time. Ẓuhr's first time runs to ʿAṣr and Maghrib's to ʿIshāʾ
   * (`daruriTimes.ts`), so the line under each only repeats the row
   * below it: Maghrib 15:09, "1st to 17:19", ʿIshāʾ 17:19. Off by
   * default — the line was always there — and only ever about the
   * drawing: the alerts read the boundaries from the undrawn week.
   */
  malikiSecondTimeHideMatching: boolean;
  /**
   * Languages whose Library books the reader asked to be shown, beyond
   * the ones shown anyway (Arabic, the app's language, the hadith
   * language, the phone's). A reader may keep the app in Arabic or
   * English and still want the books in Indonesian: the shelf says which
   * languages there are books in, and this is what was switched on.
   */
  libraryLanguages: string[];
  /**
   * The second times' notifications arrive without sound or vibration
   * (Android: a low-importance channel; iOS: a passive notification).
   */
  malikiSecondTimeAlertsSilent: boolean;
  /**
   * Also announce the far end of each chosen window — the instant the
   * prayer becomes qaḍāʾ (issue #19).
   *
   * The start alert says the preferred time is over and the second
   * window has opened; this one says the window has shut. *"I would also
   * love to add the end of it as a QOL improvement so I can know when the
   * prayer is considered missed and I should pray qadhaa'."* One switch
   * over the boundaries already chosen rather than a second list to keep
   * in step with the first.
   */
  malikiSecondTimeEndAlerts: boolean;
  /**
   * How long before a boundary its alert fires. 0 means at the boundary.
   *
   * The default is 15: the row on the card is the reference, and the
   * alert is the thing a person acts on — by the moment a window closes
   * there is nothing left to act on.
   */
  malikiSecondTimeAlertMinutes: PrePrayerReminderMinutes;
  /**
   * Iqamah — issue #149. Off by default.
   *
   * On, Today counts down from each adhan to the iqamah: the prayer's time
   * plus the reader's own minutes for the mosque they pray at
   * (`src/prayer/iqamah.ts`). Nothing is computed and nothing is fetched;
   * a prayer set to 0 has no iqamah, and Friday's Dhuhr never has one.
   */
  iqamahEnabled: boolean;
  /** Minutes from each adhan to its iqamah, 0–90. */
  iqamahMinutes: IqamahMinutes;
  /** A notification for each iqamah. Its own switch: a countdown and an interruption are separate asks. */
  iqamahAlertsEnabled: boolean;
  /** How long before the iqamah that notification comes; 0 is at the iqamah. */
  iqamahAlertLeadMinutes: number;
  /**
   * The user's own dhikr reminders — issue #29. Empty by default.
   *
   * The first notifications in this app that are not derived from
   * anything: a time somebody chose, for words somebody chose,
   * independent of the prayer times, working with no connection. See
   * `src/dhikr/dhikrReminders.ts` for the model and why the list lives
   * here rather than in a store of its own.
   */
  dhikrReminders: DhikrReminder[];
  /**
   * Ayah of the day notification — v2.7.27.
   *
   * When on, a daily notification fires at the chosen time with a
   * randomly drawn ayah (uniform over all 6,236) plus its translation in
   * the user's active edition ("default tafsir" — the same resolution
   * the reader uses). Scheduled 14 days ahead, each day's ayah drawn at
   * scheduling time; re-synced on app foreground and settings change.
   */
  /**
   * Morning adhkār reminder — a notification inside the window the duas
   * themselves name: after Fajr and before sunrise.
   *
   * No hour to pick, deliberately. The window moves with the sun by
   * hours over a year, so a fixed clock time is right for a fortnight
   * and wrong after that; the time is derived from the day's own prayer
   * times instead. See notifications/duaReminders.ts.
   */
  morningDuaReminderEnabled: boolean;
  /** Evening adhkār reminder: after ʿAṣr and before sunset. */
  eveningDuaReminderEnabled: boolean;
  ayahOfDayEnabled: boolean;
  /** Hour (0–23) the ayah-of-the-day notification fires. */
  ayahOfDayHour: number;
  /** Minute (0–59) the ayah-of-the-day notification fires. */
  ayahOfDayMinute: number;
  /**
   * Khatmah daily reminder — v2.7.28. A gentle daily notification with
   * today's portion while a khatmah plan is active. Same scheduling
   * pattern as the ayah of the day (rolling window, foreground resync).
   */
  khatmahReminderEnabled: boolean;
  khatmahReminderHour: number;
  khatmahReminderMinute: number;
  /**
   * Hifz daily reminder (#121): how many portions are due today, at the
   * chosen time, on the days something is due. Off by default.
   */
  hifzReminderEnabled: boolean;
  hifzReminderHour: number;
  hifzReminderMinute: number;
  /**
   * The hadith of the day as a notification, and the hadith reading plan's
   * reminder (`notifications/hadithReminders.ts`). Both off by default.
   */
  hadithOfDayEnabled: boolean;
  hadithOfDayHour: number;
  hadithOfDayMinute: number;
  hadithPlanReminderEnabled: boolean;
  hadithPlanReminderHour: number;
  hadithPlanReminderMinute: number;
  /**
   * The language hadith are read in: `'auto'` (the app's, the default) or
   * one of HadeethEnc's language codes (`hadith/hadithLang.ts`).
   */
  hadithLanguage: string;
  /**
   * The Qur'an tab and its pages in Arabic, right to left, over an app in
   * another language (`i18n/ArabicUiScope.tsx`). No effect when the app is
   * Arabic already. The Hadith tab follows `hadithLanguage` instead.
   */
  quranInArabic: boolean;
  /** The same for the Dhikr tab: tasbīḥ and the adhkār. */
  dhikrInArabic: boolean;
  /**
   * The two surahs with a time of their own — issue #36.
   *
   * Al-Kahf on Friday and Al-Mulk before sleeping are the two most
   * commonly kept reading habits that are not a khatmah, and neither is
   * served by a reminder about a portion. Both off by default: a habit
   * nobody asked for, announced, is an interruption.
   *
   * A CLOCK TIME FOR BOTH, and for Al-Mulk that is a compromise worth
   * naming. "Before sleeping" is not a time the app knows; the honest
   * options were to ask, or to guess from ʿIshāʾ and be wrong for anyone
   * who sleeps early or late. It asks. The default sits late enough to
   * be after ʿIshāʾ across most of the year at most latitudes.
   */
  kahfReminderEnabled: boolean;
  kahfReminderHour: number;
  kahfReminderMinute: number;
  mulkReminderEnabled: boolean;
  mulkReminderHour: number;
  mulkReminderMinute: number;
};

export const DEFAULT_SETTINGS: PrayerAppSettings = {
  // Sky for a new install (2.31): the app's own look, the one the
  // walkthrough opens on. An install from before keeps what it had —
  // settings saved without an appearance are read as 'system' in
  // storage.ts — and is offered Sky once instead (SkyThemeOffer).
  appearance: 'sky',
  useSystemDynamicTheme: false,
  pureBlackDark: false,
  dataProvider: 'aladhan',
  dataProviderAuto: true,
  dataStatsUnlocked: false,
  showDataStats: false,
  // Folded. Unfolding it is one tap, and it stays unfolded after that.
  dataStatsExpanded: false,
  showPracticeOnHome: false,
  showHelpMihrabOnHome: true,
  showTilawahOnToday: true,
  calculationMethod: 'auto',
  school: 0,
  madhab: null,
  highLatitudeRule: 'angle_based',
  customFajrAngle: 18,
  customIshaAngle: 17,
  // Default to GPS so first-run users in Sweden (or anywhere) don't get
  // stuck on a hardcoded "manual" placeholder if they skip onboarding.
  // Onboarding's manual-entry path explicitly switches this to 'manual'
  // when the user picks a city / coordinates.
  locationMode: 'automatic',
  // 0/0 is intentionally an "unset" sentinel — every consumer gates on
  // `locationOnboardingComplete` and falls back to GPS in automatic mode,
  // so these values are only ever read after the user has explicitly
  // chosen a manual location.
  manualLatitude: 0,
  manualLongitude: 0,
  locationOnboardingComplete: false,
  language: 'en',
  languagePicked: false,
  clockFormat: 'auto',
  notificationsEnabled: false,
  prePrayerReminderMinutes: 0,
  prePrayerReminderSoundToken: null,
  notificationSound: 'default',
  adhanUsesAlarmStream: false,
  adhanKeepsPlaying: false,
  prayerAlertFullScreen: false,
  prayerAlertStay: 'end',
  prayerSilence: { ...DEFAULT_PRAYER_SILENCE },
  garminWatch: { ...DEFAULT_GARMIN_WATCH },
  prayerAlertModes: {},
  androidWidgetBackgroundOpacity: 88,
  androidWidgetBackgroundMode: 'app',
  androidWidgetBackgroundCustomHex: '#1C1C1E',
  androidWidgetHighlightOwn: false,
  androidWidgetTextAccent: false,
  widgetHighlightId: 'green',
  widgetHighlightCustomHex: '#6BC98A',
  hijriCalendar: 'auto',
  hijriCalendarFollowsSource: true,
  hijriAdjustDays: 0,
  hijriDateFromMaghrib: false,
  carShowNextPrayer: false,
  hijriUserMonthStarts: [],
  ramadanConfirmEdges: true,
  hijriAnnouncementAuthority: 'auto',
  imsakRule: 'source',
  ramadanFastCheckUntil: 'civil',
  ramadanAskNotify: true,
  ramadanFastLogAlert: false,
  ramadanSuhoorAlert: false,
  ramadanSuhoorLeadMinutes: 45,
  ramadanOddNightAlert: false,
  fastMakeUpReminder: false,
  fastCheckOutsideRamadan: false,
  androidWidgetTextColor: '#E8EAED',
  androidWidgetShowLocation: true,
  androidWidgetShowCountdown: true,
  androidWidgetShowTable: true,
  androidWidgetTimeScale: 100,
  widgetSinceAdhanMinutes: 0,
  locationPresets: [],
  prayerOffsets: {},
  onboardingComplete: false,
  // Empty string = follow app language (resolved at read time via
  // `defaultEditionForLocale`).
  quranTranslationEdition: '',
  // Raw Arabic mushaf is the default reading experience (v2.7.27);
  // toggling to translation view persists per user.
  quranReadingMode: 'mushaf',
  quranModeMushafDefault: true,
  // One reader out of the box. Settings → Quran offers the other one.
  quranVerseByVerseEnabled: false,
  // 1 = the sizes the app has always drawn. See theme/readingText.ts.
  readingTextScale: DEFAULT_READING_SCALE,
  duaShowPronunciation: false,
  duaShowTranslation: false,
  duaShowHadith: false,
  duaHideButtons: false,
  duaOneAtATime: false,
  duaAutoNext: true,
  fastingRemindersEnabled: false,
  // 8 PM by default — late enough to land after isha, early enough that
  // the user notices before sleeping.
  fastingReminderHour: 20,
  journalNotificationActionsEnabled: false,
  // Off until asked for: an unsolicited nightly notification is the kind
  // of thing people uninstall an app over.
  endOfDayLogReminderEnabled: false,
  logLateByClock: false,
  clearAlertsWhenPrayed: true,
  duaWhenLogged: true,
  launchAnimation: true,
  minimalUi: false,
  minimalTabIcons: true,
  // App accent defaults to brand green (matches the historical hardcoded
  // accent so users on existing installs see no visual diff after the
  // upgrade).
  appAccentId: 'green',
  appAccentCustomHex: '#22c55e',
  // Classic, under every theme but Sky, until a colour is picked.
  tintedSurfaces: false,
  skyVariant: 'realistic',
  // The painted sky until someone picks the chart under Appearance.
  heroLook: DEFAULT_HERO_LOOK,
  // Nobody starts with a colour they did not pick.
  savedAccentColors: [],
  // Live Activity defaults: OFF; when enabled, the detail-rich layout
  // (full list + hijri + location) is the default — it's the more
  // useful version on the lock screen / shade. Sunrise included because
  // it's the most-requested data point not in the headline countdown.
  liveActivityEnabled: false,
  liveActivityCompactMode: false,
  liveActivityShowSunrise: true,
  liveActivityShowHijri: true,
  liveActivityShowLocation: true,
  // The countdown is the design a new install starts on, and the lock-
  // screen button starts off: both are a tap away under Live Activity.
  liveActivityDesign: 'countdown',
  liveActivityLockButton: false,
  liveActivityShowBeforeMinutes: 0,
  liveActivityShowNightTimes: true,
  // Sunrise on by default (unchanged behaviour); the two night times off by
  // default so existing users see no new rows/notifications until they opt in.
  sunriseEnabled: true,
  islamicMidnightEnabled: false,
  lastThirdEnabled: false,
  firstThirdEnabled: false,
  ishraqEnabled: false,
  ishraqRule: DEFAULT_ISHRAQ_RULE,
  todayTurn: DEFAULT_TODAY_TURN,
  // Off: the calendar day, which is what every version before this did.
  islamicDayFromMaghrib: false,
  malikiSecondTimesEnabled: false,
  malikiSecondTimeAlerts: [],
  malikiSecondTimeAlertMinutes: 15,
  // #29. Nobody starts with a reminder they did not ask for.
  dhikrReminders: [],
  // The rows are what this feature always drew, so they stay on by
  // default; the end-of-window alert is new and opts in like every other
  // notification the user did not ask for.
  malikiSecondTimeRows: true,
  malikiSecondTimeHideMatching: false,
  libraryLanguages: [],
  malikiSecondTimeAlertsSilent: false,
  malikiSecondTimeEndAlerts: false,
  // #149. Off, and the minutes are the request's own defaults for when it is turned on.
  iqamahEnabled: false,
  iqamahMinutes: { ...DEFAULT_IQAMAH_MINUTES },
  iqamahAlertsEnabled: false,
  iqamahAlertLeadMinutes: DEFAULT_IQAMAH_ALERT_LEAD,
  // Ayah of the day: off by default (no surprise notifications); 9:00 AM
  // when enabled — a quiet mid-morning moment.
  // Adhkār reminders: off by default, like every other notification the
  // user did not ask for. No time to default — it comes from the sun.
  morningDuaReminderEnabled: false,
  eveningDuaReminderEnabled: false,
  ayahOfDayEnabled: false,
  ayahOfDayHour: 9,
  ayahOfDayMinute: 0,
  // Khatmah reminder: off by default; 6 PM when enabled — early evening,
  // with time left to read before the day ends.
  khatmahReminderEnabled: false,
  khatmahReminderHour: 18,
  khatmahReminderMinute: 0,
  hifzReminderEnabled: false,
  hifzReminderHour: 20,
  hifzReminderMinute: 0,
  hadithOfDayEnabled: false,
  hadithOfDayHour: 9,
  hadithOfDayMinute: 0,
  hadithPlanReminderEnabled: false,
  hadithPlanReminderHour: 20,
  hadithPlanReminderMinute: 0,
  hadithLanguage: 'auto',
  quranInArabic: false,
  dhikrInArabic: false,
  kahfReminderEnabled: false,
  kahfReminderHour: 9,
  kahfReminderMinute: 0,
  mulkReminderEnabled: false,
  mulkReminderHour: 22,
  mulkReminderMinute: 0,
};

/** The widget's prayer-time size, in percent: within reason, in 10% steps. */
/** Settings → Widgets, issue #111: off, or minutes after the adhan. */
export const WIDGET_SINCE_ADHAN_CHOICES = [0, 10, 20, 30] as const;

export const WIDGET_TIME_SCALE_MIN = 80;
export const WIDGET_TIME_SCALE_MAX = 150;
export const WIDGET_TIME_SCALE_STEP = 10;
