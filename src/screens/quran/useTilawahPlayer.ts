/**
 * The recitation as a player shows it: what is playing or would, where it is,
 * and everything its buttons do. The Tilawah page's and Today's Tilawah view
 * read the same one, so the two never disagree.
 */
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRenderClock } from '../../hooks/useRenderClock';
import { useListenProgress } from '../../quran/audio/listenProgress';
import {
  listenFrom,
  pausePlayback,
  resumePlayback,
  seekTo,
  setPlaybackRate,
  setShuffleSurahs,
  usePlaybackStatus,
} from '../../quran/audio/playback';
import { findReciter } from '../../quran/audio/reciters';
import { useProgressWhileActive } from '../../quran/audio/useProgressWhileActive';
import { ayahCountForRiwayah } from '../../quran/pages';
import { SURAHS } from '../../quran/quran';
import { setQuranPrefs, useQuranPrefs } from '../../quran/quranState';
import { resolveRiwayah } from '../../quran/riwayat';
import { SLEEP_END_OF_SURAH, useSleepTimer } from './useSleepTimer';
import { useSurahBar } from './useSurahBar';

/** Playback speeds, matching the reader's own chips. */
const RATES = [0.75, 1, 1.25, 1.5, 2] as const;

/**
 * Sleep-timer choices, in minutes. `0` is off; `-1` is "when this surah
 * ends", which is the one people actually want at night — a recitation cut
 * off mid-ayah by a clock is worse than one that runs four minutes long.
 */
const SLEEP_CHOICES = [0, 15, 30, 60, -1] as const;

export function useTilawahPlayer() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — findReciter(), ayahCountForRiwayah(), resolveRiwayah()
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const clock = useRenderClock();
  const { t } = useTranslation();
  const status = usePlaybackStatus();
  /**
   * The position poller, and everything else here that only matters
   * while a human is looking: throttled to nothing when they are not.
   *
   * "Not looking" is two things, and `useIsActive` is both. This page
   * stays mounted under the reader it opens, so it was polling at 400ms
   * and re-rendering its whole header tree on every tick behind a screen
   * with its own poller for the same number. And it stays focused with
   * the screen OFF — which is how this page is used: the blurb at the
   * top promises the recitation keeps going in a pocket, and it did,
   * while the page kept scrolling a preview and lighting words in the
   * dark for as long as the surah ran.
   */
  const progress = useProgressWhileActive(400);
  const quranPrefs = useQuranPrefs();
  const reciterId = quranPrefs.reciterId;
  const reciter = findReciter(reciterId);
  const { sleepMinutes, sleepEndsAt, chooseSleep, idle } = useSleepTimer({ status });
  const listened = useListenProgress();
  const shownSurah =
    SURAHS.find(
      s => s.number === (status.active?.surah ?? listened?.surah ?? 1),
    ) ?? SURAHS[0];
  const shownAyah = status.active?.ayah ?? listened?.ayah ?? 1;
  // Counted as the queue counts: the reader's riwayah (issue #83).
  const shownAyahCount = ayahCountForRiwayah(
    resolveRiwayah(quranPrefs.riwayah),
    shownSurah.number,
  );

  const togglePlay = useCallback(() => {
    if (status.playing) {
      void pausePlayback();
      return;
    }
    if (status.active) {
      void resumePlayback();
      return;
    }
    // Start where the card said it would. Someone who has been listening
    // gets picked up there; someone who has not gets the opening.
    void listenFrom(shownSurah.number, listened?.ayah ?? 1);
  }, [listened?.ayah, shownSurah.number, status.active, status.playing]);

  const riwayah = resolveRiwayah(quranPrefs.riwayah);
  const { playSuggestion, ayahRatio, surahRatio, seekSurah, shuffleOn } = useSurahBar({ riwayah, progress, idle, shownAyah, shownAyahCount, shownSurah, quranPrefs });
  useEffect(() => {
    setShuffleSurahs(shuffleOn);
  }, [shuffleOn]);
  const toggleShuffle = useCallback(() => {
    // The player first: the queue on Today is read from it as this is drawn.
    setShuffleSurahs(!shuffleOn);
    setQuranPrefs({ shuffleSurahs: !shuffleOn });
  }, [shuffleOn]);

  const seekAyah = useCallback(
    (ratio: number) => {
      if (progress.duration > 0) void seekTo(ratio * progress.duration);
    },
    [progress.duration],
  );

  const setRate = useCallback((rate: number) => {
    setQuranPrefs({ playbackRate: rate });
    void setPlaybackRate(rate);
  }, []);
  // One chip each for speed and sleep, cycling through the same choices
  // the two rows of chips offered — see the options row in the header.
  const cycleRate = useCallback(() => {
    const i = RATES.findIndex(r => Math.abs(quranPrefs.playbackRate - r) < 0.01);
    setRate(RATES[(i + 1) % RATES.length] ?? 1);
  }, [quranPrefs.playbackRate, setRate]);
  const cycleSleep = useCallback(() => {
    const i = SLEEP_CHOICES.indexOf(sleepMinutes as (typeof SLEEP_CHOICES)[number]);
    chooseSleep(SLEEP_CHOICES[(i + 1) % SLEEP_CHOICES.length] ?? SLEEP_CHOICES[0]);
  }, [sleepMinutes, chooseSleep]);
  const sleepLabel =
    sleepMinutes === 0
      ? t('quran.listenSleep', { defaultValue: 'Sleep timer' })
      : sleepMinutes === SLEEP_END_OF_SURAH
        ? t('quran.listenSleepSurah', { defaultValue: 'End of surah' })
        : t('quran.listenSleepMinutes', {
            defaultValue: '{{count}} min',
            count: sleepMinutes,
          });

  return {
    clock, status, progress, quranPrefs, reciterId, reciter, listened, idle, riwayah,
    shownSurah, shownAyah, shownAyahCount, ayahRatio, surahRatio, seekSurah, seekAyah,
    togglePlay, playSuggestion, shuffleOn, toggleShuffle, cycleRate, cycleSleep,
    sleepMinutes, sleepEndsAt, sleepLabel,
  };
}
