/**
 * THE CAR ASKED FOR SOMETHING — HeadlessJS task 'CarPlayback'.
 *
 * Android Auto's requests reach the player's media session; the ones the
 * player cannot answer by itself are handed here (MihrabMediaBrowserService
 * → TilawahWidgetHeadlessService), with the app in front, behind the home
 * screen or not running at all:
 *
 *   prepare   the car has connected: set the player up, so there is a
 *             session to show, and write the catalogue. Plays nothing —
 *             the car never starts a recitation by itself.
 *   play      play pressed with nothing loaded: carry on with the listen.
 *   playId    a row was tapped: `mediaId` says what (carIds.ts).
 *   search    something was said: `query`, and `title` when the car sorted
 *             the words. Nothing said, or nothing found, carries on.
 *
 * Every one of them is the Listen page's own function, called the way the
 * page calls it (`listenFrom`), as the Tilawah widget's task does. There is
 * one player and one listen, with a fourth place to start it from.
 *
 * Never throws: an unhandled rejection here is a crash in a process the
 * driver did not open.
 */
import { hydrateQuranState, getQuranState } from '../quran/quranState';
import {
  getPlaybackStatus,
  isListening,
  listenFrom,
  preparePlayer,
  resumePlayback,
  setShuffleSurahs,
} from '../quran/audio/playback';
import { getListenProgress, loadListenProgress } from '../quran/audio/listenProgress';
import { loadSettings } from '../settings/storage';
import { applyReaderLanguage } from '../i18n/readerLanguage';
import { publishTilawahWidget } from '../widget/tilawahWidget';
import { quiet } from '../utils/quiet';
import { parseCarMediaId } from './carIds';
import { carIdForQuery } from './carSearch';
import { carJuzStart, publishCarCatalogue } from './carCatalogue';

export type CarPlaybackData = {
  action?: string;
  mediaId?: string;
  query?: string;
  title?: string;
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

/** Play what an id names. An id this build does not know carries on. Exported for the tests. */
export async function playCarMediaId(mediaId: string | null | undefined): Promise<void> {
  const id = parseCarMediaId(mediaId);
  if (!id || id.kind === 'resume') return carryOn();
  if (id.kind === 'surah') return listenFrom(id.surah, id.ayah);
  const at = carJuzStart(id.juz);
  if (at) return listenFrom(at.surah, at.ayah);
  return carryOn();
}

export async function carPlaybackTask(data?: CarPlaybackData): Promise<void> {
  try {
    // A cold start has read nothing yet: the reciter, the riwayah, the
    // shuffle and the place.
    await hydrateQuranState();
    await loadListenProgress();
    setShuffleSurahs(getQuranState().prefs.shuffleSurahs);
    try {
      await applyReaderLanguage(await loadSettings());
    } catch (quietError) {
      quiet('car/carPlaybackTask', quietError);
    }
    switch (data?.action) {
      case 'prepare':
        await preparePlayer();
        break;
      case 'play':
        await carryOn();
        break;
      case 'playId':
        await playCarMediaId(data.mediaId);
        break;
      case 'search':
        await playCarMediaId(carIdForQuery(data.query, data.title));
        break;
      default:
        break;
    }
  } catch (quietError) {
    quiet('car/carPlaybackTask', quietError);
  }
  await publishCarCatalogue().catch(() => undefined);
  await publishTilawahWidget().catch(() => undefined);
}
