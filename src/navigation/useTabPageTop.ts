/**
 * The top edge of a tab page that has no title bar.
 *
 * The five tabs beside Today draw no header any more: no title, no arrow,
 * nothing between the status bar and the page (the Pillars rule — the
 * bars are part of the page, not a frame around it). So the page itself
 * has to clear the status bar, and this is the one number it clears it
 * by, so six screens cannot each pick a different one.
 *
 * The same number whatever is playing or downloading: that card lies over
 * the page (`TopActivity`) and nothing in the page moves for it.
 */
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACING } from '../theme/tokens';

export function useTabPageTop(): number {
  const insets = useSafeAreaInsets();
  return insets.top + SPACING.md;
}
