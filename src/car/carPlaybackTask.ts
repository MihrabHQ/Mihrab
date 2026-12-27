/**
 * THE CAR ASKED FOR SOMETHING — HeadlessJS task 'CarPlayback'.
 *
 * Android Auto's requests reach the player's media session; the ones the
 * player cannot answer by itself are handed here (MihrabPlaybackService
 * → TilawahWidgetHeadlessService), with the app in front, behind the home
 * screen or not running at all:
 *
 *   prepare   the car has connected: set the player up, so there is a
 *             session to show, and write the catalogue. Plays nothing —
 *             the car never starts a recitation by itself.
 *   play      play pressed with nothing loaded: carry on with the listen.
 *   playId    a row was tapped: `mediaId` says what (carIds.ts).
 *   search    something was said: `query`, and `title` and `artist` when
 *             the car sorted the words. Nothing said, or nothing found,
 *             carries on.
 *
 * Every one of them is the Listen page's own function, called the way the
 * page calls it (`listenFrom`), as the Tilawah widget's task does. There is
 * one player and one listen, with a fourth place to start it from.
 *
 * Never throws: an unhandled rejection here is a crash in a process the
 * driver did not open.
 */
import { Platform } from 'react-native';
import i18n from '../i18n';
import { hydrateQuranState, getQuranState, setQuranPrefs } from '../quran/quranState';
import {
  getPlaybackStatus,
  isListening,
  listenFrom,
  playRange,
  playRanges,
  preparePlayer,
  resumePlayback,
  setShuffleSurahs,
  subscribePlayback,
} from '../quran/audio/playback';
import { getListenProgress, loadListenProgress } from '../quran/audio/listenProgress';
import { loadSettings } from '../settings/storage';
import { applyReaderLanguage } from '../i18n/readerLanguage';
import { publishTilawahWidget } from '../widget/tilawahWidget';
import { getPrayerWidgetModule } from '../native/PrayerWidget';
import { MihrabCarPlay } from '../native/MihrabCarPlay';
import { quiet } from '../utils/quiet';
import { parseCarMediaId } from './carIds';
import { carIdForQuery, carReciterForQuery } from './carSearch';
import { carHifzToday, carJuzStart, publishCarCatalogue, setCarShowsNextPrayer } from './carCatalogue';
import { loadCarRecents, noteCarPlayed } from './carRecents';

export type CarPlaybackData = {
  action?: string;
  mediaId?: string;
  query?: string;
  title?: string;
  artist?: string;
} | null;

/** Carry on: resume a paused listen, or start one at its kept place. */
async function carryOn(): Promise<void> {
  const status = getPlaybackStatus();
  if (isListening() && status.active != null) {
    if (!status.playing && !status.loading) await resumePlayback();
    return;
  }
  const p = getListenProgress();
  await listenFrom(p?.surah ?? 1, p?.ayah ?? 1);
}

/** The listen again from where it is, which is how a newly chosen voice takes it over. */
async function restartWhereItIs(): Promise<void> {
  const live = getPlaybackStatus().active;
  const p = isListening() && live ? live : getListenProgress();
  await listenFrom(p?.surah ?? 1, p?.ayah ?? 1);
}

/** Play what an id names. An id this build does not know carries on. Exported for the tests. */
export async function playCarMediaId(mediaId: string | null | undefined): Promise<void> {
  const id = parseCarMediaId(mediaId);
  if (!id || id.kind === 'resume') return carryOn();
  switch (id.kind) {
    case 'surah':
      return listenFrom(id.surah, id.ayah);
    case 'juz': {
      const at = carJuzStart(id.juz);
      return at ? listenFrom(at.surah, at.ayah) : carryOn();
    }
    // A passage once; a hifz portion round and round, until stopped.
    case 'range':
      return playRange(id.from, id.to, { loop: id.loop });
    case 'reciter':
      setQuranPrefs({ reciterId: id.reciterId });
      return restartWhereItIs();
    case 'shuffle':
      setQuranPrefs({ shuffleSurahs: true });
      setShuffleSurahs(true);
      return carryOn();
    // Everything due today, in order, and round again.
    case 'hifzToday': {
      const due = carHifzToday();
      return due.length > 0 ? playRanges(due, { loop: true }) : carryOn();
    }
  }
}

/** "…by Al-Husary", "…بصوت الحصري": the reciter's part of what was said, and the rest. */
export function splitReciter(query: string | null | undefined): { rest: string; artist: string | null } {
  const text = String(query ?? '');
  const m = /^(.*?)(?:\s+by\s+|\s+بصوت\s+|\s+للقارئ\s+)(.+)$/i.exec(text);
  return m ? { rest: (m[1] ?? '').trim(), artist: (m[2] ?? '').replace(/\bon mihrab\b/i, '').trim() } : { rest: text, artist: null };
}

/**
 * What was said. A reciter named ("…by Al-Husary", or the car's own reading
 * of the artist) becomes the voice; a surah, juz or passage named is
 * played; a reciter alone takes over the listen where it is; nothing
 * understood carries on. Exported for the tests.
 */
export async function playCarQuery(data: { query?: string; title?: string; artist?: string }): Promise<void> {
  const said = splitReciter(data.query);
  const reciter = carReciterForQuery(data.artist) ?? carReciterForQuery(said.artist);
  if (reciter) setQuranPrefs({ reciterId: reciter });
  const id = carIdForQuery(said.rest, data.title);
  if (id) return playCarMediaId(id);
  // Only a reciter's name, perhaps said with no "by": "play Al-Husary".
  const alone = reciter ?? carReciterForQuery(said.rest);
  if (alone) {
    setQuranPrefs({ reciterId: alone });
    return restartWhereItIs();
  }
  return carryOn();
}

let errorShown = false;

/** Tell the car why nothing is playing, or that something now is. */
async function showCarError(message: string | null): Promise<void> {
  if (message == null && !errorShown) return;
  errorShown = message != null;
  try {
    if (Platform.OS === 'ios') await MihrabCarPlay.setError(message);
    else if (Platform.OS === 'android') await getPrayerWidgetModule()?.setAndroidCarError?.(message);
  } catch (quietError) {
    quiet('car/carPlaybackTask', quietError);
  }
}

let watching = false;

/** A listen that has started is no longer an error. Once per process. */
function watchForPlayback(): void {
  if (watching) return;
  watching = true;
  subscribePlayback(() => {
    if (errorShown && getPlaybackStatus().playing) void showCarError(null);
  });
}

export async function carPlaybackTask(data?: CarPlaybackData): Promise<void> {
  try {
    // A cold start has read nothing yet: the reciter, the riwayah, the
    // shuffle and the place.
    await hydrateQuranState();
    await loadListenProgress();
    setShuffleSurahs(getQuranState().prefs.shuffleSurahs);
    try {
      const settings = await loadSettings();
      await applyReaderLanguage(settings);
      setCarShowsNextPrayer(settings.carShowNextPrayer === true);
    } catch (quietError) {
      quiet('car/carPlaybackTask', quietError);
    }
    watchForPlayback();
    switch (data?.action) {
      case 'prepare':
        await preparePlayer();
        break;
      case 'play':
        await carryOn();
        break;
      case 'playId':
        await loadCarRecents();
        await playCarMediaId(data.mediaId);
        noteCarPlayed(data.mediaId);
        break;
      case 'search':
        await playCarQuery(data);
        break;
      // Development builds only, from adb (CarProbeReceiver): a range drilled
      // with rests, which the app otherwise starts from a sheet a probe
      // cannot reach. Each ayah twice, a rest as long as the ayah after it.
      case 'probeDrill': {
        const id = __DEV__ ? parseCarMediaId(data.mediaId) : null;
        if (id?.kind === 'range') {
          await playRange(id.from, id.to, { repeat: { eachAyah: 2, range: 1, pauseFactor: 1 } });
        }
        break;
      }
      default:
        break;
    }
    if (data?.action && data.action !== 'prepare') {
      // The one way a listen does not start: the recitation is not on the
      // phone and there is no connection to fetch it (playback.ts,
      // `needsDownload`). The car says so; the phone is not needed.
      await showCarError(
        getPlaybackStatus().needsDownload
          ? String(
              i18n.t('car.errorNeedsDownload', {
                defaultValue: 'No connection, and this recitation is not downloaded.',
              }),
            )
          : null,
      );
    }
  } catch (quietError) {
    quiet('car/carPlaybackTask', quietError);
  }
  await publishCarCatalogue().catch(() => undefined);
  await publishTilawahWidget().catch(() => undefined);
}
