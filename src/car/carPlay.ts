/**
 * CarPlay (iOS): what the car asks for, done by the app (docs/carplay-plan.md).
 *
 * The car's lists are drawn natively from the catalogue this app writes
 * (`carCatalogue.ts`, the same two documents Android Auto is given). A row
 * pressed there, or a button on the playing screen, arrives here as a
 * request and is done by the code Android's car and the Tilawah widget
 * already use:
 *
 *   - `playId` → `carPlaybackTask`: the listen starts as the Listen page
 *     starts it, and the car is told when it could not;
 *   - `control` → `tilawahWidgetTask`: an ayah back or on, shuffle, speed.
 *
 * The iPhone's and iPad's Tilawah widget comes the same way (`control`, with
 * an `id`): iOS runs its buttons in this app and keeps the app going until it
 * is told they are done (ios/PrayerApp/TilawahWidgetBridge.swift).
 *
 * Requests made before this JavaScript was running — iOS can start the app
 * for a car with no window — are taken first, in the order they were made.
 */
import { Platform } from 'react-native';
import { getQuranState, subscribeQuranState } from '../quran/quranState';
import { tilawahWidgetTask } from '../widget/tilawahWidgetTask';
import { MihrabCarPlay, carPlayAvailable, type CarPlayRequest } from '../native/MihrabCarPlay';
import { getPlaybackStatus, subscribePlayback } from '../quran/audio/playback';
import { quiet } from '../utils/quiet';
import { carPlaybackTask } from './carPlaybackTask';

/** One at a time, in order: two rows pressed quickly are two listens started in turn, not at once. */
let line: Promise<void> = Promise.resolve();

export function handleCarPlayRequest(request: CarPlayRequest): Promise<void> {
  line = line
    .then(() =>
      request.action === 'control'
        ? tilawahWidgetTask({ action: request.control })
        : carPlaybackTask({ action: request.action, mediaId: request.mediaId }),
    )
    .catch(quietError => quiet('car/carPlay', quietError));
  const { id } = request;
  // Outside the line: a pause pressed while a surah loads is not kept waiting for it.
  if (id) {
    void line
      .then(loaded)
      .then(() => MihrabCarPlay.finished(id))
      .catch(quietError => quiet('car/carPlay', quietError));
  }
  return line;
}

/**
 * Once the player is no longer loading. An app iOS started for a button is
 * put back to sleep when the button is done, unless it is playing by then.
 */
function loaded(): Promise<void> {
  if (!getPlaybackStatus().loading) return Promise.resolve();
  return new Promise(resolve => {
    const stop = subscribePlayback(() => {
      if (getPlaybackStatus().loading) return;
      stop();
      resolve();
    });
  });
}

let started = false;
let shuffleTold: boolean | null = null;

function tellShuffle(): void {
  const on = getQuranState().prefs.shuffleSurahs === true;
  if (on === shuffleTold) return;
  shuffleTold = on;
  void MihrabCarPlay.setShuffle(on).catch(quietError => quiet('car/carPlay', quietError));
}

/** Listen for the car for as long as this JavaScript runs. Once, from index.js. */
export function startCarPlay(): void {
  if (started || Platform.OS !== 'ios' || !carPlayAvailable) return;
  started = true;
  MihrabCarPlay.onRequest(request => void handleCarPlayRequest(request));
  void MihrabCarPlay.takePending()
    .then(waiting => waiting.forEach(request => void handleCarPlayRequest(request)))
    .catch(quietError => quiet('car/carPlay', quietError));
  subscribeQuranState(tellShuffle);
  tellShuffle();
}

/** For tests. */
export function _resetCarPlayForTests(): void {
  started = false;
  shuffleTold = null;
  line = Promise.resolve();
}
