import { type PlaybackStatus, pausePlayback } from '../../quran/audio/playback';
import { useState, useRef, useCallback, useEffect } from 'react';

export const SLEEP_END_OF_SURAH = -1;

/** The sleep timer: after so many minutes, or at the end of the surah. */
export function useSleepTimer({
  status,
}: {
  status: PlaybackStatus;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null);

  // ── The sleep timer ─────────────────────────────────────────────────
  //
  // A wall-clock deadline rather than a countdown in state: the screen can
  // be closed, and a timer that only exists while a component is mounted
  // is not a sleep timer. The pause itself is a `setTimeout`, which lives
  // as long as the JS context does — the same context the playback service
  // runs in, so it survives the screen and the app being backgrounded.
  const sleepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearSleep = useCallback(() => {
    if (sleepTimer.current) clearTimeout(sleepTimer.current);
    sleepTimer.current = null;
    setSleepEndsAt(null);
  }, []);

  const chooseSleep = useCallback(
    (choice: number) => {
      setSleepMinutes(choice);
      clearSleep();
      if (choice === 0) return;
      if (choice === SLEEP_END_OF_SURAH) return; // handled on track change
      const at = Date.now() + choice * 60_000;
      setSleepEndsAt(at);
      sleepTimer.current = setTimeout(() => {
        void pausePlayback();
        clearSleep();
        setSleepMinutes(0);
      }, choice * 60_000);
    },
    [clearSleep],
  );

  // End-of-surah: watch the active ayah and stop when the surah turns over.
  const surahAtArm = useRef<number | null>(null);
  useEffect(() => {
    if (sleepMinutes !== SLEEP_END_OF_SURAH) {
      surahAtArm.current = null;
      return;
    }
    const current = status.active?.surah ?? null;
    if (surahAtArm.current == null) {
      surahAtArm.current = current;
      return;
    }
    if (current != null && current !== surahAtArm.current) {
      void pausePlayback();
      setSleepMinutes(0);
      surahAtArm.current = null;
    }
  }, [sleepMinutes, status.active?.surah]);

  useEffect(() => () => clearSleep(), [clearSleep]);

  // ── Playing ─────────────────────────────────────────────────────────

  /**
   * What the card is ABOUT — which is not the same as what is playing.
   *
   * Idle, it is about what pressing play would start, and it says so.
   * "Nothing playing" told the reader what the silence had already told
   * them, and left the biggest text on the screen doing no work; where
   * they left off reading is an answer to a question they might actually
   * have.
   *
   * Where they left off LISTENING, not reading. This used to be the
   * reading marker (`lastRead`), so a listen stopped half way through
   * Al-Baqarah came back as whatever the muṣḥaf had been opened at since.
   * The two places are kept apart now — see `listenProgress`.
   */
  const idle = status.active == null;
  return { sleepMinutes, sleepEndsAt, chooseSleep, idle };
}
