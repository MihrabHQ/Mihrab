import type { RiwayahId } from '../../quran/riwayat';
import type { Progress } from '../../quran/audio/playerTypes';
import type { SurahIndex } from '../../quran/quran';
import type { QuranPrefs } from '../../quran/quranTypes';
import { useCallback } from 'react';
import type { ListenSuggestion } from '../../quran/audio/listenSuggestions';
import { riwayahAyahOf } from '../../quran/riwayahAudio';
import { playRange, listenFrom } from '../../quran/audio/playback';

/** The bar over the whole surah: where the listening is in it, and going to a place in it. */
export function useSurahBar({
  riwayah,
  progress,
  idle,
  shownAyah,
  shownAyahCount,
  shownSurah,
  quranPrefs,
}: {
  riwayah: RiwayahId;
  progress: Progress;
  idle: boolean;
  shownAyah: number;
  shownAyahCount: number;
  shownSurah: SurahIndex;
  quranPrefs: QuranPrefs;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  const playSuggestion = useCallback(
    (sg: ListenSuggestion) => {
      // Suggestions are written in the Ḥafṣ count; the queue speaks the
      // reader's (riwayahAudio.ts).
      const from = { surah: sg.surah, ayah: riwayahAyahOf(riwayah, sg.surah, sg.ayah) };
      if (sg.to) {
        // A passage: just these ayahs, and stop.
        const to = {
          surah: sg.to.surah,
          ayah: riwayahAyahOf(riwayah, sg.to.surah, sg.to.ayah, true),
        };
        void playRange(from, to, { useRepeats: false });
        return;
      }
      void listenFrom(from.surah, from.ayah);
    },
    [riwayah],
  );

  // ── Two progressions, one inside the other ──────────────────────────
  //
  // The surah is what a listener is actually in the middle of: an ayah is
  // six seconds and a surah is an hour, and a bar that fills and empties
  // every six seconds tells you nothing about either. So the surah leads
  // and the ayah sits under it, thinner, for the person who wants to
  // scrub back over the line just recited.
  //
  // The surah's own bar is measured in AYAHS, not seconds — nothing knows
  // how long a surah runs until it has been played — refined by how far
  // into the current ayah we are, so it advances smoothly rather than in
  // steps.
  const ayahRatio =
    progress.duration > 0 ? progress.position / progress.duration : 0;
  const surahRatio = idle
    ? 0
    : Math.max(
        0,
        Math.min(1, (shownAyah - 1 + ayahRatio) / shownAyahCount),
      );

  const seekSurah = useCallback(
    (ratio: number) => {
      // Dragging the surah bar moves to an AYAH, and moving to an ayah
      // means rebuilding the queue from there — which is exactly what
      // starting a listen does.
      const target = Math.max(
        1,
        Math.min(shownAyahCount, Math.floor(ratio * shownAyahCount) + 1),
      );
      void listenFrom(shownSurah.number, target);
    },
    [shownSurah, shownAyahCount],
  );

  /**
   * Shuffle is a preference, and the player is where it takes effect.
   *
   * The pref is the record; the playback module holds the live flag,
   * because the queue's own step function is what consults it and that
   * runs long after this screen is gone. Pushed on mount too — a listen
   * resumed from the notification after a restart has to shuffle if that
   * is what the user last chose.
   */
  const shuffleOn = quranPrefs.shuffleSurahs;
  return { playSuggestion, ayahRatio, surahRatio, seekSurah, shuffleOn };
}
