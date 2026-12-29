/**
 * ResponsiveModal — one modal primitive that adapts to window size (task #33).
 *
 *   • COMPACT (phone)          → bottom sheet that slides up, full width,
 *                                rounded top corners, respects the safe-area
 *                                inset. The historical phone treatment.
 *   • REGULAR / EXPANDED       → a centered popover card, capped width, that
 *                                fades in over a dimmed backdrop — the natural
 *                                iPad / Mac desktop affordance.
 *
 * Tapping the backdrop closes. Content is caller-supplied; this component only
 * owns the container chrome (backdrop, card, positioning, animation).
 */
import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useWholeWindow, useWindowSize } from './windowSize';
import { useSheetNavigationReserve } from '../hooks/useSheetNavigationReserve';
import { useAppPalette } from '../hooks/useAppPalette';
import { useBreakpoint } from './breakpoints';
import { useBookPanePadding } from '../native/FoldPosture';
import { RADIUS, SPACING } from '../theme/tokens';
import { useVerticalBarInsets } from '../native/VerticalBar';

type Props = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Popover width cap on wide windows. */
  maxWidth?: number;
  /** Accessibility label for the dismiss backdrop. */
  closeLabel?: string;
  /**
   * Cap the card at this fraction of the window's height, for content
   * that scrolls itself and would otherwise grow to fill the screen —
   * the changelog's fifty-eight releases, say. Left out, the card is as
   * tall as what is in it, which is what every other caller wants.
   */
  maxHeightRatio?: number;
  /**
   * Drop the card's own padding, so a scroll view inside it can run to
   * the rounded corners and its scrollbar can sit at the true edge.
   * The child then owns every inset, including the safe area, which is
   * why the bottom inset below is dropped with it.
   */
  bare?: boolean;
  /** iOS: called by UIKit once the modal dismissal animation has finished. */
  onDismiss?: () => void;
};

export function ResponsiveModal({
  visible,
  onClose,
  children,
  maxWidth = 460,
  closeLabel = 'Close',
  maxHeightRatio,
  bare = false,
  onDismiss,
}: Props) {
  const { palette } = useAppPalette();
  const navigationReserve = useSheetNavigationReserve();
  const { height } = useWindowSize();
  const wide = useBreakpoint() !== 'compact';
  // Half open as a book (a foldable), the card keeps to one page rather
  // than sitting centred on the crease. Null everywhere else.
  const { width: windowWidth } = useWholeWindow();
  const bookPad = useBookPanePadding(windowWidth);
  // Beside an iPhone's vertical bar the card stops at the bar; the dimmed
  // backdrop still covers the window, padding only moves what is on it.
  const barPad = useVerticalBarInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={wide ? 'fade' : 'slide'}
      onDismiss={onDismiss}
      onRequestClose={onClose}>
      <View
        style={[
          styles.backdrop,
          { backgroundColor: palette.overlay },
          wide ? styles.center : styles.bottom,
          bookPad,
          barPad,
        ]}>
        {/*
          THE DISMISS TARGET SITS BEHIND THE CARD, NOT AROUND IT.

          It used to wrap it: a Pressable for the backdrop, and a second
          Pressable around the card whose only job was to swallow taps so
          touching the sheet did not close it. That second one also
          swallowed SCROLLING, and it did it in a way that looked like a
          working sheet to every test.

          A Pressable claims the JS touch responder on touch-down, and RN
          on Android answers that by telling the native hierarchy to stop
          intercepting — which is precisely what a native ScrollView does
          to start scrolling. The claim is a round trip through the JS
          thread, so the outcome is a RACE: a fast fling reaches the
          native scroll view before the answer comes back and scrolls
          normally; a finger dragging at human speed does not, and the
          list sits still. `adb shell input swipe … 300` scrolled the
          changelog on every device tried; the same swipe over 1800 ms
          never moved it once. So did a person's thumb.

          A plain View underneath needs no responder: taps on the card
          land on a view with no handler and do nothing, which is all the
          swallowing that was ever wanted, and the scroll view below is
          left to negotiate with the platform on its own.
        */}
        <Pressable
          accessibilityLabel={closeLabel}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            bare ? styles.bareCard : styles.card,
            { backgroundColor: palette.card },
            wide
              ? { maxWidth, width: '100%', borderRadius: RADIUS.lg }
              : {
                  width: '100%',
                  borderTopLeftRadius: RADIUS.lg, // rtl-safe: top corners are symmetric across LTR/RTL
                  borderTopRightRadius: RADIUS.lg, // rtl-safe: top corners are symmetric across LTR/RTL
                  paddingBottom: bare ? 0 : navigationReserve + SPACING.md,
                },
            // A cap, not a height: a two-release changelog is still a
            // short sheet rather than a tall one with a void in it.
            maxHeightRatio ? { maxHeight: height * maxHeightRatio } : null,
          ]}>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  bottom: { justifyContent: 'flex-end' },
  card: { padding: SPACING.lg },
  /**
   * `overflow: hidden` is what makes `bare` worth having: without it a
   * scroll view's first row is drawn square over the card's rounded top
   * corners, and on Android it draws over them while bouncing too.
   */
  bareCard: { overflow: 'hidden' },
});
