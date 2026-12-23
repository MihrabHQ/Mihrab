/**
 * THE TABS KEEP THEIR SIZE UNDER A PAGE THAT TURNS.
 *
 * The tabs stay alive under whatever is pushed over them. On a phone they
 * are only ever upright, and the muṣḥaf over them is not: turning it on its
 * side laid the whole of Today out again for a landscape nobody sees, and
 * then once more when the status bar went. Measured (2026-12-23), that was
 * two batches of some three hundred texts each, tens of milliseconds of the
 * main thread, in the frames the turn was being drawn in — several times the
 * work of the page being turned.
 *
 * So while something is over them on a phone, the tabs stand in a box of the
 * size they were last seen at, and are told of that window and those insets:
 * the platform's own re-layout stops at the box, and nothing in it renders.
 * The box is let go the moment they are in front again.
 *
 * ONLY WHERE THE TABS CANNOT BE SEEN AT ANOTHER SIZE. An iPad, a Mac and an
 * open foldable show them at any, and a swipe back there would uncover a page
 * laid out for the window before. And only while the window is on its side or
 * still the one they were measured in: a phone's upright window that changes
 * (split screen, a fold) is theirs to follow, seen or not.
 */
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';
import { useDeviceClass } from '../responsive/deviceClass';
import { HeldWindow, useWindowSize, type WindowBox } from '../responsive/windowSize';

type Seen = {
  /** The box the tabs were laid out in. */
  box: WindowBox;
  /** The window and the insets it was laid out for. */
  win: WindowBox;
  insets: EdgeInsets | null;
};

/** Whether what was seen still stands for a window of this size. Pure. */
export function holdsFor(seen: Seen | null, win: WindowBox, hidden: boolean, phone: boolean): seen is Seen {
  if (!seen || !hidden || !phone) return false;
  if (win.width > win.height) return true;
  return win.width === seen.win.width && win.height === seen.win.height;
}

function sameInsets(a: EdgeInsets | null, b: EdgeInsets | null): boolean {
  return a === b || (!!a && !!b && a.top === b.top && a.bottom === b.bottom && a.left === b.left && a.right === b.right);
}

export function HoldWhileHidden({ children }: { children: ReactNode }) {
  const hidden = !useIsFocused();
  const phone = useDeviceClass() === 'phone';
  const { width, height } = useWindowSize();
  const insets = useContext(SafeAreaInsetsContext);
  const [seen, setSeen] = useState<Seen | null>(null);

  // In front, what is kept follows what is there: the insets can change with
  // no new layout to say so. On their side (a split screen's wide half, or on
  // the way back from a page that was) there is nothing upright to keep.
  if (!hidden && seen) {
    if (width > height) setSeen(null);
    else if (!sameInsets(seen.insets, insets)) setSeen({ ...seen, insets });
  }

  const held = holdsFor(seen, { width, height }, hidden, phone) ? seen : null;

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width: w, height: h } = e.nativeEvent.layout;
      // Upright only: a phone's tabs on their side are on their way back.
      if (hidden || width > height || w <= 0 || h <= 0) return;
      setSeen({ box: { width: w, height: h }, win: { width, height }, insets });
    },
    [hidden, width, height, insets],
  );

  // One tree either way: a wrapper that came and went would build the tabs anew.
  const heldWin = useMemo(() => held?.win ?? null, [held]);
  return (
    <HeldWindow.Provider value={heldWin}>
      <SafeAreaInsetsContext.Provider value={held?.insets ?? insets}>
        <View style={held ? held.box : styles.fill} onLayout={onLayout}>
          {children}
        </View>
      </SafeAreaInsetsContext.Provider>
    </HeldWindow.Provider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
