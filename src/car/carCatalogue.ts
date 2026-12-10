/**
 * THE CAR'S CATALOGUE — what Android Auto lists under Mihrab.
 *
 * The car draws its own screens from a tree the app hands it, and it asks
 * for that tree from a service (`MihrabMediaBrowserService.kt`) that has to
 * answer with the app closed and no JavaScript running. So the words are
 * written here, whenever this JavaScript is alive, in the app's language,
 * and kept on the native side: the same arrangement as the widgets and the
 * Tilawah card (`widget/tilawahWidget.ts`), for the same reason.
 *
 * What is written is words and places only. Which rows exist and what their
 * ids are is the native side's (`CarCatalogue.kt`), from the same ids this
 * side plays (`carIds.ts`).
 *
 * docs/android-auto-plan.md has the whole design.
 */
import { Platform } from 'react-native';
import i18n from '../i18n';
import { SURAHS } from '../quran/quran';
import { surahName } from '../quran/surahName';
import { ayahCountForRiwayah, pagesForRiwayah } from '../quran/pages';
import { resolveRiwayah, type RiwayahId } from '../quran/riwayat';
import { juzStarts } from '../quran/juzCheck';
import { getQuranState, subscribeQuranState } from '../quran/quranState';
import { findReciter } from '../quran/audio/reciters';
import {
  getListenProgress,
  loadListenProgress,
  subscribeListenProgress,
} from '../quran/audio/listenProgress';
import { getPrayerWidgetModule } from '../native/PrayerWidget';
import { quiet } from '../utils/quiet';

/** As `CarCatalogue.kt` reads it. Add fields; never rename one. */
export type CarCatalogue = {
  v: 1;
  /** The tabs' names. */
  tabs: { listen: string; quran: string };
  /** The folders under Qur'an. */
  folders: { surahs: string; juz: string };
  /** "Carry on listening", and where: null before any listen. */
  resume: { title: string; subtitle: string } | null;
  /** What Carry on is called when there is nothing to carry on: it starts Al-Fātiḥah. */
  start: { title: string; subtitle: string };
  /** The 114, in order: name, and a second line. */
  surahs: { t: string; s: string }[];
  /** The 30, in order: "Juz 1", and the surah it opens in. */
  juz: { t: string; s: string }[];
};

/**
 * Where each juz begins, in Ḥafṣ's count: the thirty boundaries every
 * Madinah muṣḥaf marks (the same list Tanzil publishes).
 *
 * `juzStarts(pages)` is not this: it answers with the first PAGE that
 * belongs to a juz, which is what a page rail needs and is up to a page
 * late — juz 4 opens at 3:93, part-way down a page that begins in juz 3.
 * "Play juz 4" has to begin at 3:93. `__tests__/carCatalogue.test.ts` holds
 * the two to each other: never later than the page's answer, never more
 * than a page before it.
 */
export const JUZ_STARTS_HAFS: ReadonlyArray<readonly [number, number]> = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];

/** The readings numbered as Ḥafṣ is (the Kufan count): ʿĀṣim's two, and the IndoPak muṣḥaf, which is Ḥafṣ. */
const KUFAN_COUNT: ReadonlySet<RiwayahId> = new Set<RiwayahId>(['hafs', 'shubah', 'indopak']);

/**
 * The thirty starts in the reader's own count. Ḥafṣ from the list above;
 * another riwayah numbers some ayahs differently, and for it the page's
 * answer is the honest one this build has.
 */
function juzStartsFor(riwayah: RiwayahId): { surah: number; ayah: number }[] {
  if (KUFAN_COUNT.has(riwayah)) return JUZ_STARTS_HAFS.map(([surah, ayah]) => ({ surah, ayah }));
  return juzStarts(pagesForRiwayah(riwayah));
}

const t = (key: string, defaultValue: string, opts: Record<string, unknown> = {}) =>
  String(i18n.t(key, { defaultValue, ...opts }));

export function carCatalogue(): CarCatalogue {
  const prefs = getQuranState().prefs;
  const language = i18n.language;
  const riwayah = resolveRiwayah(prefs.riwayah);
  const reciter = findReciter(prefs.reciterId);
  const place = getListenProgress();

  const name = (surah: number) => surahName(SURAHS[surah - 1] ?? SURAHS[0], language);
  const ayahOf = (ayah: number, total: number) =>
    t('quran.tilawahAyahOf', 'Ayah {{done}} of {{total}}', { done: ayah, total });

  const starts = juzStartsFor(riwayah);

  return {
    v: 1,
    tabs: {
      listen: t('quran.listenTitle', 'Tilawah'),
      quran: t('nav.quran', 'Quran'),
    },
    folders: {
      surahs: t('quran.tabSurah', 'Surah'),
      juz: t('quran.tabJuz', 'Juz'),
    },
    resume: place
      ? {
          title: t('quran.tilawahContinueListening', 'Carry on listening'),
          subtitle: `${name(place.surah)} · ${ayahOf(
            place.ayah,
            ayahCountForRiwayah(place.riwayah ?? riwayah, place.surah),
          )} · ${findReciter(place.reciterId || prefs.reciterId).name}`,
        }
      : null,
    start: {
      title: name(1),
      subtitle: reciter.name,
    },
    surahs: SURAHS.map(s => ({
      t: `${s.number}. ${surahName(s, language)}`,
      s: t('quran.ayahCount', '{{count}} ayahs', {
        count: ayahCountForRiwayah(riwayah, s.number),
      }),
    })),
    juz: starts.map((at, i) => ({
      t: t('quran.juzLabel', 'Juz {{juz}}', { juz: i + 1 }),
      s: `${name(at.surah)} ${at.surah}:${at.ayah}`,
    })),
  };
}

/** Where a juz begins, in the reader's own muṣḥaf: what `j:N` plays from. */
export function carJuzStart(juz: number): { surah: number; ayah: number } | null {
  return juzStartsFor(resolveRiwayah(getQuranState().prefs.riwayah))[juz - 1] ?? null;
}

let lastWritten: string | null = null;
let queued = false;

/** Write the catalogue now, if it changed. */
export async function publishCarCatalogue(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const native = getPrayerWidgetModule();
  if (typeof native?.setAndroidCarCatalogue !== 'function') return;
  try {
    const json = JSON.stringify(carCatalogue());
    if (json === lastWritten) return;
    lastWritten = json;
    await native.setAndroidCarCatalogue(json);
  } catch (quietError) {
    lastWritten = null;
    quiet('car/carCatalogue', quietError);
  }
}

// A microtask, not a timer: with no activity in front React Native holds
// timers, and this runs in headless tasks too (tilawahWidget.ts has the story).
function schedule(): void {
  if (queued) return;
  queued = true;
  void Promise.resolve().then(() => {
    queued = false;
    return publishCarCatalogue();
  });
}

let started = false;

/** Keep the catalogue in step for as long as this JavaScript runs. Once, from index.js. */
export function startCarCatalogueSync(): void {
  if (started || Platform.OS !== 'android') return;
  started = true;
  subscribeListenProgress(schedule);
  subscribeQuranState(schedule);
  i18n.on('languageChanged', schedule);
  void loadListenProgress().then(schedule, schedule);
}

/** For tests. */
export function _resetCarCatalogueForTests(): void {
  lastWritten = null;
  queued = false;
  started = false;
}
