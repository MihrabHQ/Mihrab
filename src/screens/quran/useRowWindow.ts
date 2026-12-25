import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { LIST_FIRST_ROWS, type AyahRow } from './translationSurahParts';

/**
 * How many earlier rows a landing's window grows by. No more than the list
 * always draws (`LIST_FIRST_ROWS`): its first rows are drawn whatever its
 * window, so a chunk that size is on screen at its real height in the commit
 * that adds it. A larger one (it was 40) is added as a spacer of GUESSED
 * height, and the page drifts as the guess is replaced — the first pull
 * above 2:282 jumped to 2:273.
 */
const LEAD_CHUNK = LIST_FIRST_ROWS;

/** The rows drawn: from a little before the ayah landed on, and the ones before it as they are reached for. */
export function useRowWindow({
  landingIndex,
  rows,
  readerScrolled,
  landed,
  landingUntil,
}: {
  landingIndex: number | undefined;
  rows: AyahRow[] | null;
  readerScrolled: React.RefObject<boolean>;
  landed: React.RefObject<boolean>;
  landingUntil: React.RefObject<number>;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  const LANDING_SETTLE_MS = 1500;
  const MOUNT_SETTLE_MS = 600;

  /**
   * How many rows above the landing have been prepended so far, and how
   * many to add each time the reader reaches the top of the window.
   *
   * Zero at a landing: the window begins AT the ayah, so it is on screen
   * in the list's first batch without anything being scrolled. A surah
   * opened normally has no landing and no window — `windowStart` is 0 and
   * this is the whole surah, exactly as before.
   */
  const [leadRows, setLeadRows] = useState(0);
  const windowStart =
    landingIndex == null ? 0 : Math.max(0, landingIndex - leadRows);
  const windowed = useMemo(
    () => (rows == null ? null : windowStart > 0 ? rows.slice(windowStart) : rows),
    [rows, windowStart],
  );
  const readEarlier = useCallback(() => {
    if (windowStart > 0) setLeadRows(n => n + LEAD_CHUNK);
  }, [windowStart]);

  /**
   * The rows above arrive when the READER goes up for them, never by
   * themselves.
   *
   * They used to come through the list's `onStartReached`, and a list
   * opened at a landing is at its own top: the first chunk arrived the
   * moment the list had laid out, forty rows the list had never measured,
   * and nothing held the page. Al-Baqarah opened at 282 showed 242 on
   * Android — exactly one chunk short — and on iOS a blank stretch above
   * 275, the offset moved by forty guessed heights. So: only once the
   * reader has taken the list, and only on their way up — a scroll that
   * moved toward the top and is within reach of it, or a drag let go at the
   * very top (a pull there moves nothing to scroll by). Once per window:
   * the next chunk waits for the window to have grown.
   */
  const lastOffset = useRef(0);
  const earlierAskedAt = useRef(-1);
  const START_REACH = 0.6;
  const reachForEarlier = useCallback(
    (offset: number, viewport: number, movedUp: boolean) => {
      if (!readerScrolled.current || windowStart <= 0 || !movedUp) return;
      if (offset > viewport * START_REACH) return;
      if (earlierAskedAt.current === windowStart) return;
      earlierAskedAt.current = windowStart;
      readEarlier();
    },
    [windowStart, readEarlier, readerScrolled],
  );

  useEffect(() => {
    readerScrolled.current = false;
    landed.current = landingIndex == null;
    setLeadRows(0);
    lastOffset.current = 0;
    earlierAskedAt.current = -1;
    landingUntil.current =
      Date.now() + (landingIndex == null ? MOUNT_SETTLE_MS : LANDING_SETTLE_MS);
  }, [rows, landingIndex, readerScrolled, landingUntil, landed]);
  return { windowStart, windowed, readEarlier, lastOffset, reachForEarlier };
}
