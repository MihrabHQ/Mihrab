/**
 * THE CAR'S CATALOGUE — what Android Auto lists under Mihrab.
 *
 * The car draws its own screens from a tree the app hands it, and it asks
 * for that tree from a service (`player/MihrabPlaybackService.kt`) that has to
 * answer with the app closed and no JavaScript running. So the whole tree
 * is written here, whenever this JavaScript is alive, in the app's
 * language, and kept on the native side: the arrangement the widgets and
 * the Tilawah card have (`widget/tilawahWidget.ts`), for the same reason.
 *
 * Two documents, because they change at different rates:
 *
 *   tree   every folder and its rows. Changes with the language, the
 *          reciter, what is downloaded, the hifz plan, the hour (what suits
 *          now). Tens of kilobytes; written when it differs.
 *   live   where the listen is: the Carry on row and how far through its
 *          surah it has got. Changes at every ayah; a few hundred bytes.
 *
 * The native side draws rows as it is given them and knows nothing about
 * what an id means; `carIds.ts` does, when one is played.
 *
 * docs/android-auto-plan.md has the whole design.
 */
import { Platform } from 'react-native';
import i18n from '../i18n';
import { SURAHS } from '../quran/quran';
import { surahName, usesArabicScript } from '../quran/surahName';
import { ayahCountForRiwayah, pagesForRiwayah } from '../quran/pages';
import { resolveRiwayah, type RiwayahId } from '../quran/riwayat';
import { juzStarts } from '../quran/juzCheck';
import { getQuranState, subscribeQuranState } from '../quran/quranState';
import { findReciter, sortedReciters } from '../quran/audio/reciters';
import { reciterName } from '../quran/audio/reciterName';
import { downloadedReciters } from '../quran/audio/audioStore';
import { listenSuggestions } from '../quran/audio/listenSuggestions';
import {
  getListenProgress,
  loadListenProgress,
  subscribeListenProgress,
} from '../quran/audio/listenProgress';
import { dayOf, portionSpan, todaysRevision } from '../quran/hifz';
import { todaysMaghrib } from '../hijri/islamicDay';
import { getPrayerWidgetModule } from '../native/PrayerWidget';
import { MihrabCarPlay, carPlayAvailable } from '../native/MihrabCarPlay';
import { quiet } from '../utils/quiet';
import { whenNotLaunching } from '../boot/firstPaint';
import { loadSettings } from '../settings/storage';
import { applyReaderLanguage } from '../i18n/readerLanguage';
import {
  type AyahAt,
  CAR_ID_HIFZ_TODAY,
  CAR_ID_RESUME,
  CAR_ID_SHUFFLE,
  carHifzId,
  carJuzId,
  carPassageId,
  carReciterId,
  carSurahId,
} from './carIds';
import { carSearchIndex } from './carSearch';
import { carNextPrayerRows } from './carNextPrayer';
import { getCarRecents, loadCarRecents, subscribeCarRecents } from './carRecents';

/** A row. `k`: 'play' is something to play, 'dir' a folder (its id is a key of `nodes`), 'info' a line to read. */
export type CarRow = {
  id: string;
  k: 'play' | 'dir' | 'info';
  /** Title, and a second line. */
  t: string;
  s?: string;
  /** Rows that follow one another under one heading share it. */
  g?: string;
  /** Downloaded: the audio is on the phone. */
  d?: 1;
};

/** As `CarCatalogue.kt` reads it. Add fields; never rename one. */
export type CarTree = {
  v: 2;
  /** The tabs, in order; at most four. `icon` is a drawable's name. */
  tabs: { id: string; t: string; icon: string }[];
  /** Every folder's rows, by the folder's id. */
  nodes: Record<string, CarRow[]>;
  /** Names a row can be found by, folded, and the row's id (`carSearchIndex`). */
  search: [string, string][];
  /** The headings search results are put under, by the first letter of an id. */
  kinds: Record<string, string>;
};

export type CarLive = {
  v: 2;
  /** "Carry on listening" and where; before any listen, the row that starts Al-Fātiḥah. */
  resume: { t: string; s: string };
  /** The surah the listen is in and how far through it, 0…1: its row shows it. */
  at: { id: string; p: number } | null;
};

export const TAB_LISTEN = 'tab:listen';
export const TAB_QURAN = 'tab:quran';
export const TAB_HIFZ = 'tab:hifz';
export const TAB_RECITERS = 'tab:reciters';
export const DIR_SURAHS = 'dir:surahs';
export const DIR_JUZ = 'dir:juz';
export const DIR_PASSAGES = 'dir:passages';
export const DIR_PRAYERS = 'dir:prayers';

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

/** Where a juz begins, in the reader's own muṣḥaf: what `j:N` plays from. */
export function carJuzStart(juz: number): { surah: number; ayah: number } | null {
  return juzStartsFor(resolveRiwayah(getQuranState().prefs.riwayah))[juz - 1] ?? null;
}

const t = (key: string, defaultValue: string, opts: Record<string, unknown> = {}) =>
  String(i18n.t(key, { defaultValue, ...opts }));

const nameOf = (surah: number) => surahName(SURAHS[surah - 1] ?? SURAHS[0], i18n.language);

/**
 * The tree for `now`. `downloaded`: the reciters with audio on the phone
 * (their ids), read off disk by the caller. `showNextPrayer`: the reader's
 * switch (Settings › Devices › Android Auto).
 */
export function carTree(
  now: Date = new Date(),
  downloaded: ReadonlySet<string> = new Set(),
  showNextPrayer = false,
): CarTree {
  const state = getQuranState();
  const prefs = state.prefs;
  const riwayah = resolveRiwayah(prefs.riwayah);
  const chosen = findReciter(prefs.reciterId);
  const arabic = usesArabicScript(i18n.language);
  const juzLabel = (juz: number) => t('quran.juzLabel', 'Juz {{juz}}', { juz });
  const ayahs = (surah: number) =>
    t('quran.ayahCount', '{{count}} ayahs', { count: ayahCountForRiwayah(riwayah, surah) });

  // ── Listen ────────────────────────────────────────────────────────────
  const listen: CarRow[] = [];
  const prayers = showNextPrayer ? carNextPrayerRows(now) : null;
  if (prayers) listen.push(prayers.row);
  // The Carry on row is the live document's; this is its place in the list.
  listen.push({ id: CAR_ID_RESUME, k: 'play', t: nameOf(1), s: reciterName(chosen) });
  const forNow = t('hifz.suggested', 'Suggested');
  for (const s of listenSuggestions(now, todaysMaghrib())) {
    listen.push({
      id: s.to ? carPassageId({ surah: s.surah, ayah: s.ayah }, s.to) : carSurahId(s.surah, s.ayah),
      k: 'play',
      t: s.titleKey ? t(s.titleKey, s.titleDefault ?? nameOf(s.surah)) : nameOf(s.surah),
      s: t(s.reasonKey, s.reasonDefault),
      g: forNow,
    });
  }
  listen.push({ id: CAR_ID_SHUFFLE, k: 'play', t: t('quran.tilawahShuffle', 'Shuffle surahs'), s: reciterName(chosen) });
  // Filled in below, once the rows it names exist.
  const recentAt = listen.length;

  // ── Qur'an ────────────────────────────────────────────────────────────
  const surahs: CarRow[] = SURAHS.map(s => ({
    id: carSurahId(s.number),
    k: 'play',
    t: `${s.number}. ${surahName(s, i18n.language)}`,
    s: ayahs(s.number),
    g: juzLabel(s.juz),
  }));
  const juz: CarRow[] = juzStartsFor(riwayah).map((at, i) => ({
    id: carJuzId(i + 1),
    k: 'play',
    t: juzLabel(i + 1),
    s: `${nameOf(at.surah)} ${at.surah}:${at.ayah}`,
  }));
  // Proper names, as the surahs' are: Arabic for an Arabic-script reader,
  // the usual Latin spelling otherwise.
  const passages: CarRow[] = [
    { id: carSurahId(1), k: 'play', t: nameOf(1), s: ayahs(1) },
    {
      id: carPassageId({ surah: 2, ayah: 255 }, { surah: 2, ayah: 255 }),
      k: 'play',
      t: arabic ? 'آية الكرسي' : 'Ayat al-Kursi',
      s: `${nameOf(2)} 2:255`,
    },
    {
      id: carPassageId({ surah: 2, ayah: 285 }, { surah: 2, ayah: 286 }),
      k: 'play',
      t: `${nameOf(2)} 285–286`,
      s: `2:285 – 2:286`,
    },
    {
      id: carPassageId({ surah: 112, ayah: 1 }, { surah: 114, ayah: 6 }),
      k: 'play',
      t: `${nameOf(112)} · ${nameOf(113)} · ${nameOf(114)}`,
      s: `112 – 114`,
    },
  ];

  // ── Hifz: today's revision, each portion round and round ─────────────
  const hifz: CarRow[] = [];
  if (state.hifz && state.hifz.portions.length > 0) {
    const today = todaysRevision(state.hifz, dayOf(now.getTime()));
    // More than one portion due: all of them, one after another, first.
    if (today.shown.length > 1) {
      hifz.push({
        id: CAR_ID_HIFZ_TODAY,
        k: 'play',
        t: t('car.hifzAll', "All of today's revision"),
        s: reciterName(chosen),
        g: t('hifz.today', 'Revise today'),
      });
    }
    for (const p of today.shown) {
      const span = portionSpan(p);
      const title = span.wholeSurah
        ? nameOf(span.surah)
        : span.surah === span.endSurah
          ? `${nameOf(span.surah)} ${span.from}–${span.to}`
          : `${nameOf(span.surah)} ${span.from} – ${nameOf(span.endSurah)} ${span.to}`;
      hifz.push({
        id: carHifzId({ surah: span.surah, ayah: span.from }, { surah: span.endSurah, ayah: span.to }),
        k: 'play',
        t: title,
        s: reciterName(chosen),
        g: t('hifz.today', 'Revise today'),
      });
    }
  }

  // ── Recently played from the car, under the Tilawah tab ──────────────
  // By the rows already made: a surah, a juz, a passage or a portion keeps
  // the title it has where it is listed. Something no longer listed (a
  // portion that is not due today) is left out rather than shown bare.
  const known = new Map<string, CarRow>();
  for (const r of [...surahs, ...juz, ...passages, ...hifz]) if (!known.has(r.id)) known.set(r.id, r);
  const recent = t('car.recent', 'Recently played');
  const recentRows: CarRow[] = [];
  for (const id of getCarRecents()) {
    const row = known.get(id);
    if (row) recentRows.push({ id, k: 'play', t: row.t.replace(/^\d+\. /, ''), s: row.s, g: recent });
  }
  listen.splice(recentAt, 0, ...recentRows);

  // ── Reciters: the chosen one, then what is on the phone, then the rest ─
  const rank = (id: string) => (id === chosen.id ? 0 : downloaded.has(id) ? 1 : 2);
  const reciters: CarRow[] = sortedReciters(undefined, riwayah)
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r.id) - rank(b.r.id) || a.i - b.i)
    .map(({ r }) => ({
      id: carReciterId(r.id),
      k: 'play' as const,
      t: reciterName(r),
      ...(r.id === chosen.id ? { s: t('car.reciterChosen', 'Playing now') } : {}),
      ...(downloaded.has(r.id) ? { d: 1 as const } : {}),
    }));

  const tabs: CarTree['tabs'] = [
    { id: TAB_LISTEN, t: t('quran.listenTitle', 'Tilawah'), icon: 'ic_car_listen' },
    { id: TAB_QURAN, t: t('nav.quran', 'Quran'), icon: 'ic_car_quran' },
  ];
  // Hifz has a tab of its own for someone revising today; nobody else is
  // shown an empty one.
  if (hifz.length > 0) tabs.push({ id: TAB_HIFZ, t: t('hifz.title', 'Hifz'), icon: 'ic_car_hifz' });
  tabs.push({ id: TAB_RECITERS, t: t('quran.reciter', 'Reciter'), icon: 'ic_car_reciter' });

  return {
    v: 2,
    tabs,
    nodes: {
      [TAB_LISTEN]: listen,
      [TAB_QURAN]: [
        { id: DIR_SURAHS, k: 'dir', t: t('quran.tabSurah', 'Surah') },
        { id: DIR_JUZ, k: 'dir', t: t('quran.tabJuz', 'Juz') },
        { id: DIR_PASSAGES, k: 'dir', t: t('car.passages', 'Passages') },
      ],
      [DIR_SURAHS]: surahs,
      [DIR_JUZ]: juz,
      [DIR_PASSAGES]: passages,
      [TAB_HIFZ]: hifz,
      [TAB_RECITERS]: reciters,
      ...(prayers ? { [DIR_PRAYERS]: prayers.times } : {}),
    },
    search: carSearchIndex(),
    kinds: {
      s: t('quran.tabSurah', 'Surah'),
      j: t('quran.tabJuz', 'Juz'),
      p: t('car.passages', 'Passages'),
      r: t('quran.reciter', 'Reciter'),
    },
  };
}

/** What is due for revision today, as ranges to play in order. */
export function carHifzToday(now: Date = new Date()): { from: AyahAt; to: AyahAt }[] {
  const hifz = getQuranState().hifz;
  if (!hifz || hifz.portions.length === 0) return [];
  return todaysRevision(hifz, dayOf(now.getTime())).shown.map(p => {
    const span = portionSpan(p);
    return { from: { surah: span.surah, ayah: span.from }, to: { surah: span.endSurah, ayah: span.to } };
  });
}

export function carLive(): CarLive {
  const prefs = getQuranState().prefs;
  const riwayah = resolveRiwayah(prefs.riwayah);
  const place = getListenProgress();
  if (!place) {
    return { v: 2, resume: { t: nameOf(1), s: reciterName(findReciter(prefs.reciterId)) }, at: null };
  }
  const total = ayahCountForRiwayah(place.riwayah ?? riwayah, place.surah);
  return {
    v: 2,
    resume: {
      t: t('quran.tilawahContinueListening', 'Carry on listening'),
      s: `${nameOf(place.surah)} · ${t('quran.tilawahAyahOf', 'Ayah {{done}} of {{total}}', {
        done: place.ayah,
        total,
      })} · ${reciterName(findReciter(place.reciterId || prefs.reciterId))}`,
    },
    at: { id: carSurahId(place.surah), p: total > 0 ? Math.min(1, Math.max(0, (place.ayah - 1) / total)) : 0 },
  };
}

let lastTree: string | null = null;
let lastLive: string | null = null;
let queued = false;
let showNextPrayer = false;

/** The reader's switch for the next-prayer row; the tree is written again when it moves. */
export function setCarShowsNextPrayer(on: boolean): void {
  if (showNextPrayer === on) return;
  showNextPrayer = on;
  schedule();
}

/** To whichever car this phone has: Android Auto's browser service, or CarPlay's lists. */
async function write(part: 'tree' | 'live', json: string): Promise<void> {
  const doc = `{"${part}":${json}}`;
  if (Platform.OS === 'ios') {
    await MihrabCarPlay.setCatalogue(doc);
    return;
  }
  const native = getPrayerWidgetModule();
  if (typeof native?.setAndroidCarCatalogue !== 'function') return;
  await native.setAndroidCarCatalogue(doc);
}

/** Whether this phone has a car to write for. */
function hasCar(): boolean {
  return Platform.OS === 'android' || (Platform.OS === 'ios' && carPlayAvailable);
}

/** Write whichever of the two documents changed. */
export async function publishCarCatalogue(): Promise<void> {
  if (!hasCar()) return;
  try {
    const live = JSON.stringify(carLive());
    if (live !== lastLive) {
      lastLive = live;
      await write('live', live);
    }
    const downloaded = new Set(Object.keys(await downloadedReciters().catch(() => ({}))));
    const tree = JSON.stringify(carTree(new Date(), downloaded, showNextPrayer));
    if (tree !== lastTree) {
      lastTree = tree;
      await write('tree', tree);
    }
  } catch (quietError) {
    lastTree = null;
    lastLive = null;
    quiet('car/carCatalogue', quietError);
  }
}

// A microtask, not a timer: with no activity in front React Native holds
// timers, and this runs in headless tasks too (tilawahWidget.ts has the story).
function schedule(): void {
  if (queued || !languageKnown) return;
  queued = true;
  // Not under a window's first frame: the first write of a launch was sixty
  // milliseconds of it. At once where no window is opening.
  void whenNotLaunching().then(() => {
    queued = false;
    return publishCarCatalogue();
  });
}

let started = false;
/**
 * Nothing is written before the reader's language is known. A process started
 * for the car has no screen to set it, and wrote the lists in English over the
 * reader's own (seen in CarPlay, the app in Arabic: English rows under Arabic tabs).
 */
let languageKnown = false;

async function readReader(): Promise<void> {
  try {
    const settings = await loadSettings();
    await applyReaderLanguage(settings);
    showNextPrayer = settings.carShowNextPrayer === true;
  } catch (quietError) {
    quiet('car/carCatalogue', quietError);
  }
  languageKnown = true;
}

/** Keep the catalogue in step for as long as this JavaScript runs. Once, from index.js. */
export function startCarCatalogueSync(): void {
  if (started || !hasCar()) return;
  started = true;
  subscribeListenProgress(schedule);
  subscribeQuranState(schedule);
  subscribeCarRecents(schedule);
  void loadCarRecents();
  i18n.on('languageChanged', schedule);
  void Promise.allSettled([loadListenProgress(), readReader()]).then(schedule);
}
