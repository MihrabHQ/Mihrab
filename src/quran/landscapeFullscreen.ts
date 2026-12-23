/**
 * ON ITS SIDE, A PHONE READS FULLSCREEN.
 *
 * Landscape on a phone is a short window — the header, the page bar and the
 * status bar take a third of it — and the phone is turned to read, not to
 * use the chrome. So turning to landscape goes fullscreen, and turning back
 * puts upright back the way it was: windowed if it was windowed.
 *
 * Fullscreen can still be left on its side (✕, a tap, back); that is the
 * reader's choice for this turn, and the next turn to landscape starts
 * fullscreen again. Only a change of orientation decides anything here — a
 * toggle within one orientation is the reader's own.
 *
 * ── IN THE SAME RENDER AS THE TURN ───────────────────────────────────
 *
 * It asked for fullscreen from an effect, through the fullscreen veil: the
 * page was laid out on its side with the bars' room still reserved, that
 * layout settled, the covers lifted off it, and then fullscreen arrived and
 * laid the page out again in plain view (measured 2026-12-23: the cover up
 * at 0 ms, lifted at 291, the page at its last size at 695). A turn is
 * covered already (`rotationFade.ts`), so it needs no veil of its own: the
 * mode changes in the render that has the new width, and there is one new
 * layout instead of two.
 *
 * Phones only (the caller says which): an iPad on its side is the spread,
 * with room for everything.
 */
import { useState } from 'react';

export function useLandscapeFullscreen(
  landscape: boolean,
  isFullscreen: boolean,
  setFullscreen: (next: boolean) => void,
): void {
  /** The orientation last answered; null before the first. */
  const [was, setWas] = useState<boolean | null>(null);
  /** Upright's choice, kept while on its side. */
  const [upright, setUpright] = useState(false);

  // State put right while rendering, React's own way for state that follows
  // a prop: it renders again before anything is drawn.
  if (was === landscape) return;
  setWas(landscape);
  if (landscape) {
    // Opened on its side counts as coming from a windowed upright.
    setUpright(was == null ? false : isFullscreen);
    if (!isFullscreen) setFullscreen(true);
  } else if (was === true) {
    if (isFullscreen !== upright) setFullscreen(upright);
  }
}
