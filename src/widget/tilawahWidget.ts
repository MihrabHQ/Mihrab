/**
 * THE TILAWAH WIDGET'S CARD — what the home-screen player draws, on Android
 * and on the iPhone and iPad.
 *
 * The widget is Tilawah's, not the reader's. It shows the listen's own place
 * (`listenProgress`: the last ayah a continuous listen reached, or where the
 * last one was queued from) and plays only Tilawah's way: play picks the
 * listen up there, the arrows move by surah and by ayah exactly as the
 * transport on the Tilawah page does. A recitation started from the muṣḥaf
 * is not a listen, so it does not move the card, and the card does not say
 * "playing" over it.
 *
 * ── WHEN IT IS WRITTEN ────────────────────────────────────────────────
 *
 * Whenever the JavaScript is alive: on every change of the listen's place,
 * the player's state, the shuffle preference and the language — once per
 * burst, and only when the card would be drawn differently. That covers the app in
 * front, the app behind the home screen with a listen playing, and the
 * headless task a tap on the widget starts with the app closed
 * (tilawahWidgetTask.ts; on iOS by way of car/carPlay.ts), which writes the
 * card it leaves behind.
 *
 * What is stored outlives the process: the card keeps the last place and
 * reciter after the app is gone, and play resumes from it. Whether it is
 * PLAYING does not outlive it — a process that died mid-listen took the
 * player with it — so the native side stamps the writer's process and draws
 * "paused" for a stamp that is not its own (TilawahWidgetStore.kt). On iOS
 * the widget is another process: there the app says so as it closes, and
 * "playing" is not believed for ever (TilawahCard.swift).
 *
 * The words are written here, in the app's language, from the app's own
 * translations: the surah's name, the reciter, "Ayah 5 of 286" and the
 * buttons' spoken labels. The native card has only its fallbacks.
 */
import { Platform } from 'react-native';
import i18n from '../i18n';
import { SURAHS } from '../quran/quran';
import { surahName } from '../quran/surahName';
import { ayahCountForRiwayah } from '../quran/pages';
import { resolveRiwayah } from '../quran/riwayat';
import { getQuranState, subscribeQuranState } from '../quran/quranState';
import { findReciter } from '../quran/audio/reciters';
import { reciterName } from '../quran/audio/reciterName';
import {
  getPlaybackStatus,
  isListening,
  subscribePlayback,
} from '../quran/audio/playback';
import {
  getListenProgress,
  loadListenProgress,
  subscribeListenProgress,
} from '../quran/audio/listenProgress';
import { getPrayerWidgetModule } from '../native/PrayerWidget';
import { whenNotLaunching } from '../boot/firstPaint';
import { quiet } from '../utils/quiet';

/** The card, as `TilawahWidgetStore.kt` and `TilawahCard.swift` read it. Add fields; never rename one. */
export type TilawahWidgetState = {
  v: 1;
  surah: number;
  ayah: number;
  ayahCount: number;
  /** The surah's name in the app's language. */
  title: string;
  /** The reciter. */
  reciter: string;
  /** "Ayah 5 of 286". */
  position: string;
  /** A listen is playing (or loading) right now. */
  playing: boolean;
  shuffle: boolean;
  /** Spoken labels for the controls, in the app's language. */
  labels: {
    play: string;
    pause: string;
    prevSurah: string;
    nextSurah: string;
    prevAyah: string;
    nextAyah: string;
    shuffle: string;
    open: string;
  };
};

/**
 * The card for now. A listen that has never run is drawn at Al-Fātiḥah's
 * first ayah, which is where Tilawah's play starts it.
 */
export function tilawahWidgetState(): TilawahWidgetState {
  const prefs = getQuranState().prefs;
  const status = getPlaybackStatus();
  const listening = isListening();
  const place = getListenProgress();
  // While a listen plays, where it is; otherwise the place kept for it.
  const live = listening && status.active ? status.active : null;
  const surah = live?.surah ?? place?.surah ?? 1;
  const ayah = live?.ayah ?? place?.ayah ?? 1;
  const meta = SURAHS[surah - 1] ?? SURAHS[0];
  const riwayah = place?.riwayah ?? resolveRiwayah(prefs.riwayah);
  const ayahCount = ayahCountForRiwayah(riwayah, surah);
  const reciter = findReciter(place?.reciterId || prefs.reciterId);
  const t = (key: string, defaultValue: string, opts: Record<string, unknown> = {}) =>
    String(i18n.t(key, { defaultValue, ...opts }));
  return {
    v: 1,
    surah,
    ayah,
    ayahCount,
    title: surahName(meta, i18n.language),
    reciter: reciterName(reciter),
    position: t('quran.tilawahAyahOf', 'Ayah {{done}} of {{total}}', {
      done: ayah,
      total: ayahCount,
    }),
    playing: listening && (status.playing || status.loading),
    shuffle: prefs.shuffleSurahs,
    labels: {
      play: t('common.play', 'Play'),
      pause: t('common.pause', 'Pause'),
      prevSurah: t('quran.tilawahPrevSurah', 'Previous surah'),
      nextSurah: t('quran.tilawahNextSurah', 'Next surah'),
      prevAyah: t('quran.listenPrevious', 'Previous ayah'),
      nextAyah: t('quran.listenNext', 'Next ayah'),
      shuffle: t('quran.tilawahShuffle', 'Shuffle surahs'),
      open: t('quran.listenTitle', 'Tilawah'),
    },
  };
}

let lastWritten: string | null = null;
let queued = false;

/** Whoever draws the card here; undefined where there is no such widget. */
function writer(): ((json: string) => Promise<void>) | undefined {
  const native = getPrayerWidgetModule();
  const write = Platform.OS === 'android' ? native?.setAndroidTilawahWidget : Platform.OS === 'ios' ? native?.setIosTilawahWidget : undefined;
  return typeof write === 'function' ? json => write.call(native, json) : undefined;
}

/**
 * Write the card now, if it changed. Resolves once it is written. `always`
 * writes it though this side sees no change: after a tap, the native card
 * holds a guess this side knows nothing of.
 */
export async function publishTilawahWidget({ always = false } = {}): Promise<void> {
  const write = writer();
  if (!write) return;
  try {
    const json = JSON.stringify(tilawahWidgetState());
    if (json === lastWritten && !always) return;
    lastWritten = json;
    await write(json);
  } catch (quietError) {
    lastWritten = null;
    quiet('widget/tilawahWidget', quietError);
  }
}

/**
 * Once per turn of the event loop, however many changes came in it: a
 * listen starting changes the status several times in a row, and the card
 * is drawn once, from where they left it.
 *
 * A microtask, NOT a timer. With the app closed and a listen playing, the
 * JavaScript runs with no activity in front, and React Native holds every
 * `setTimeout` until one comes back — measured on the first build of this,
 * a debounce timer left the card at ayah 2 while the reciter was on 5. The
 * player's events still arrive, and a microtask runs with them.
 */
function schedule(): void {
  if (queued) return;
  queued = true;
  // Not under a window's first frame: the first write of a launch was sixty
  // milliseconds of it. At once where no window is opening.
  void whenNotLaunching().then(() => {
    queued = false;
    return publishTilawahWidget();
  });
}

let started = false;

/**
 * Keep the card in step with Tilawah for as long as this JavaScript runs.
 * Started from index.js, so the headless tasks have it too. Once.
 */
export function startTilawahWidgetSync(): void {
  if (started || !writer()) return;
  started = true;
  subscribePlayback(schedule);
  subscribeListenProgress(schedule);
  subscribeQuranState(schedule);
  i18n.on('languageChanged', schedule);
  // The stored place, read once: until then the card would be drawn at
  // Al-Fātiḥah over a place that is only still being read from disk.
  void loadListenProgress().then(schedule, schedule);
}

/** For tests. */
export function _resetTilawahWidgetForTests(): void {
  lastWritten = null;
  queued = false;
  started = false;
}
