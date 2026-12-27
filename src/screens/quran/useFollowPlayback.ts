/**
 * The verse list keeps the ayah being recited on screen.
 *
 * It followed one ayah to the next and nothing else. Opened over a recitation
 * already on its way, it noted the ayah as shown before the list was there to
 * show it, and the next one was past the rows the list had measured: it went as
 * far as those and stopped, ayahs behind, for as long as the surah lasted. It
 * stopped at the end of the surah, where the muṣḥaf turns its page; a screen
 * that had been off came back to the ayah it was put away on; and in a riwayah
 * that numbers its ayahs otherwise it went to the wrong one, since the list is
 * the Ḥafṣ text and the queue counts as its reciter does.
 */
import { useEffect, useRef, type RefObject } from 'react';
import type { FlatList } from 'react-native';
import { queueRiwayah, type PlaybackStatus } from '../../quran/audio/playback';
import { hafsSpan } from '../../quran/riwayahAudio';
import { LIST_FIRST_ROWS, type AyahRow } from './translationSurahParts';

/** The rows of the list that an ayah of the queue is recited in: first and last, counted from 1. */
export function rowsOfPlaying(active: PlaybackStatus['active'], surah: number): readonly [number, number] | null {
  if (!active || active.surah !== surah) return null;
  return hafsSpan(queueRiwayah, active.surah, active.ayah);
}

export function useFollowPlayback({
  playback,
  surahNumber,
  onScreen,
  count,
  windowStart,
  readEarlier,
  listRef,
  jumpTo,
  onSurah,
}: {
  playback: PlaybackStatus;
  surahNumber: number;
  /** Focused, and the app in front. */
  onScreen: boolean;
  /** The rows the list holds, from `windowStart`; 0 until there is a list. */
  count: number;
  windowStart: number;
  readEarlier: () => void;
  listRef: RefObject<FlatList<AyahRow> | null>;
  /** Open the list again at this ayah: for one it cannot scroll to. */
  jumpTo: (ayah: number) => void;
  /** The recitation went on into another surah. Absent: the list stays (a review's). */
  onSurah?: (surah: number, ayah: number) => void;
}): void {
  /** The row last brought into view; null when that is to be done again. */
  const shown = useRef<number | null>(0);
  /** The recitation has been in this surah while the list was open. */
  const here = useRef(false);
  const { active, playing } = playback;
  useEffect(() => {
    if (!onScreen) {
      shown.current = null;
      return;
    }
    if (!active || !playing) return;
    const span = rowsOfPlaying(active, surahNumber);
    if (!span) {
      // Only where it was being followed: a reader who opened another surah
      // than the one playing came to read that one.
      if (here.current) onSurah?.(active.surah, hafsSpan(queueRiwayah, active.surah, active.ayah)[0]);
      return;
    }
    here.current = true;
    const idx = span[0] - 1;
    if (idx === shown.current) return;
    const row = idx - windowStart;
    // Nothing to scroll yet, and so nothing shown.
    if (row >= count) return;
    if (row < 0) {
      // Above the window. Near: the rows before it are brought in, and this
      // runs again with them. Far: the list opens there.
      if (row >= -LIST_FIRST_ROWS) {
        readEarlier();
        return;
      }
      shown.current = idx;
      jumpTo(idx + 1);
      return;
    }
    shown.current = idx;
    // The first ayah stands under the surah's header: the top, not a third down.
    if (idx === 0) listRef.current?.scrollToOffset({ offset: 0, animated: true });
    else listRef.current?.scrollToIndex({ index: row, viewPosition: 0.3, animated: true });
  }, [active, playing, surahNumber, onScreen, count, windowStart, readEarlier, listRef, jumpTo, onSurah]);
}
