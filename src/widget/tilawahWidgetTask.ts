/**
 * A TAP ON THE TILAWAH WIDGET — HeadlessJS task 'TilawahWidget'.
 *
 * Started by TilawahWidgetHeadlessService for each control on the card (on
 * the iPhone and iPad it is called by car/carPlay.ts, not started as a task),
 * with the app in front, behind the home screen, or not running at all.
 * Each control is the Tilawah page's own, called the way the page calls it:
 *
 *   play / pause   TilawahScreen `togglePlay`: pause a listen that plays,
 *                  resume one that is paused, and otherwise start a listen
 *                  at its kept place — the "carry on" of the page.
 *   ‹ ›            an ayah back or on (`skipTo…Ayah`).
 *   |◀ ▶|          a surah back or on (`listen…Surah`), shuffle's bag
 *                  included.
 *   shuffle        the page's shuffle chip: the preference and the queue.
 *
 * The one difference is what the page never meets: arrows pressed with no
 * listen queued — the app closed, or the reader's own recitation playing.
 * The page's arrows would step from whatever the player holds (nothing, or
 * the reader's ayah); the widget's step from the listen's kept place, and
 * start the listen there, because a player's "next" on a lock screen with
 * nothing loaded means "play the next one".
 *
 * Never throws: this is a HeadlessJS entry point, and an unhandled rejection
 * here is a crash in a process the user did not open.
 */
import { hydrateQuranState, getQuranState, setQuranPrefs } from '../quran/quranState';
import {
  getPlaybackStatus,
  isListening,
  listenFrom,
  listenNextSurah,
  listenPreviousSurah,
  pausePlayback,
  resumePlayback,
  setPlaybackRate,
  setShuffleSurahs,
  skipToNextAyah,
  skipToPreviousAyah,
  surahAfter,
} from '../quran/audio/playback';
import { getListenProgress, loadListenProgress } from '../quran/audio/listenProgress';
import { ayahCountForRiwayah } from '../quran/pages';
import { resolveRiwayah } from '../quran/riwayat';
import { loadSettings } from '../settings/storage';
import { applyReaderLanguage } from '../i18n/readerLanguage';
import { publishTilawahWidget } from './tilawahWidget';
import { noted, quiet } from '../utils/quiet';

export type TilawahWidgetAction =
  | 'play'
  | 'prevSurah'
  | 'nextSurah'
  | 'prevAyah'
  | 'nextAyah'
  | 'shuffle'
  | 'speed';

const ACTIONS: readonly TilawahWidgetAction[] = [
  'play',
  'prevSurah',
  'nextSurah',
  'prevAyah',
  'nextAyah',
  'shuffle',
  'speed',
];

/** As the Tilawah page's speed chip (screens/quran/TilawahScreen.tsx). */
const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

/** The listen's kept place, in the reader's count; Al-Fātiḥah when there is none. */
function keptPlace(): { surah: number; ayah: number } {
  const p = getListenProgress();
  return p ? { surah: p.surah, ayah: p.ayah } : { surah: 1, ayah: 1 };
}

function ayahsIn(surah: number): number {
  return ayahCountForRiwayah(resolveRiwayah(getQuranState().prefs.riwayah), surah);
}

/** What one control does. Exported for the tests. */
export async function runTilawahWidgetAction(action: TilawahWidgetAction): Promise<void> {
  const status = getPlaybackStatus();
  // A listen with something loaded: the page's own controls, as they are.
  const live = isListening() && status.active != null;
  switch (action) {
    case 'play': {
      if (live) {
        if (status.playing || status.loading) await pausePlayback();
        else await resumePlayback();
        return;
      }
      const at = keptPlace();
      await listenFrom(at.surah, at.ayah);
      return;
    }
    case 'nextSurah': {
      if (live) return listenNextSurah();
      const next = surahAfter(keptPlace().surah);
      if (next != null) await listenFrom(next, 1);
      return;
    }
    case 'prevSurah': {
      if (live) return listenPreviousSurah();
      // As the page: back to the surah's start, and only from there a surah back.
      const at = keptPlace();
      await listenFrom(at.ayah > 1 ? at.surah : Math.max(1, at.surah - 1), 1);
      return;
    }
    case 'nextAyah': {
      if (live) return skipToNextAyah();
      const at = keptPlace();
      if (at.ayah < ayahsIn(at.surah)) await listenFrom(at.surah, at.ayah + 1);
      else if (at.surah < 114) await listenFrom(at.surah + 1, 1);
      return;
    }
    case 'prevAyah': {
      if (live) return skipToPreviousAyah();
      const at = keptPlace();
      if (at.ayah > 1) await listenFrom(at.surah, at.ayah - 1);
      else if (at.surah > 1) await listenFrom(at.surah - 1, ayahsIn(at.surah - 1));
      return;
    }
    case 'shuffle': {
      const on = !getQuranState().prefs.shuffleSurahs;
      setQuranPrefs({ shuffleSurahs: on });
      setShuffleSurahs(on);
      return;
    }
    case 'speed': {
      // The next of the Tilawah page's speeds, round and round: one button
      // in the car where the page has a chip.
      const now = getQuranState().prefs.playbackRate;
      const i = SPEEDS.findIndex(r => Math.abs(now - r) < 0.01);
      const rate = SPEEDS[(i + 1) % SPEEDS.length] ?? 1;
      setQuranPrefs({ playbackRate: rate });
      if (status.active != null) await setPlaybackRate(rate);
      return;
    }
  }
}

export async function tilawahWidgetTask(data?: { action?: string } | null): Promise<void> {
  const action = data?.action as TilawahWidgetAction | undefined;
  try {
    // A cold start has read nothing yet: the reciter, the riwayah and the
    // shuffle the listen starts with, and the place it starts from.
    await hydrateQuranState();
    await loadListenProgress();
    setShuffleSurahs(getQuranState().prefs.shuffleSurahs);
    try {
      await applyReaderLanguage(await loadSettings());
    } catch (quietError) {
      quiet('widget/tilawahWidgetTask', quietError);
      // The card in whatever language i18n has: still the right place.
    }
    if (action && ACTIONS.includes(action)) await runTilawahWidgetAction(action);
  } catch (quietError) {
    quiet('widget/tilawahWidgetTask', quietError);
  }
  // The card as the tap left it — the truth over the native side's guess.
  await publishTilawahWidget({ always: true }).catch(noted('widget/tilawahWidgetTask'));
}
