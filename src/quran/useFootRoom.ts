/**
 * The room a muṣḥaf page leaves at the foot of the window.
 *
 * Out of full screen it is the system's strip, and in it too on a device
 * with a gesture handle. Navigation BUTTONS are put away in full screen
 * (MushafSurahScreen), and what is left there is the reader's to say: a
 * phone's rounded corners, nothing on a tablet.
 *
 * ── SAID FROM THE MODE, NOT READ OFF THE INSET ─────────────────────────
 *
 * The platform takes the bar away, and brings it back, some frames after it
 * is asked. A page that followed the inset was laid out for the mode and
 * then again for the bar. So the bar's room is remembered from when it was
 * last there, for each way up, and the page goes to its final size at once.
 */
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHasNavigationButtons } from '../navigation/tabBarInset';

export function useFootRoom({
  isFullscreen,
  landscape,
  bare,
}: {
  isFullscreen: boolean;
  landscape: boolean;
  /** The room in full screen once the buttons are away. */
  bare: number;
}): number {
  const { bottom } = useSafeAreaInsets();
  const buttons = useHasNavigationButtons();
  const [bar, setBar] = useState({ upright: 0, side: 0 });
  const way = landscape ? 'side' : 'upright';
  // State put right while rendering: it renders again before anything is drawn.
  if (buttons && !isFullscreen && bottom > 0 && bar[way] !== bottom) {
    setBar({ ...bar, [way]: bottom });
  }
  if (!buttons) return bottom;
  return isFullscreen ? bare : bottom || bar[way];
}
