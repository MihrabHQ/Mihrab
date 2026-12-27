import { useRef, useCallback, useMemo, useState } from 'react';
import { Animated, type FlatList, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';
import { useKeepLatest } from '../../hooks/useLatest';
import { Gesture } from 'react-native-gesture-handler';
import { showTabBar, type useTabBarScroll } from '../../navigation/tabBarVisibility';

export type Tab = 'surah' | 'juz' | 'bookmarks';

export const TABS: Tab[] = ['surah', 'juz', 'bookmarks'];

/** How far, in dp, a touch on the shared top travels before it is a drag (#158). */
const TOP_DRAG_SLOP = 16;

/** How far the list scrolls before the selector, the top's last row, has come up to the foot of the page. 0: it is in view as the page opens. */
export function dockUntilFor(topH: number, foot: number): number {
  return topH > 0 && foot > 0 ? Math.max(0, topH - foot) : 0;
}

/** The tab's top, which goes up with the list under it and comes back. */
export function useQuranTabTop({
  topH,
  foot,
  tabRef,
  pageRefs,
  tabBarScroll,
  tab,
  listRef,
}: {
  topH: number;
  /** Where the page in view ends: its height, less the tab bar over it. 0 until measured. */
  foot: number;
  tabRef: React.RefObject<Tab>;
  pageRefs: React.RefObject<Record<Tab, FlatList | null>>;
  tabBarScroll: ReturnType<typeof useTabBarScroll>;
  tab: Tab;
  listRef: React.RefObject<FlatList | null>;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  const scrollYs = useRef<Record<Tab, Animated.Value>>({
    surah: new Animated.Value(0),
    juz: new Animated.Value(0),
    bookmarks: new Animated.Value(0),
  }).current;
  const lastY = useRef<Record<Tab, number>>({ surah: 0, juz: 0, bookmarks: 0 });
  const topHRef = useRef(topH);
  useKeepLatest(topHRef, topH);
  const alignPages = useCallback(() => {
    const from = tabRef.current;
    const y = lastY.current[from];
    const h = topHRef.current;
    for (const p of TABS) {
      if (p === from) continue;
      const target = y < h ? y : Math.max(lastY.current[p], h);
      if (Math.abs(target - lastY.current[p]) < 0.5) continue;
      pageRefs.current[p]?.scrollToOffset({ offset: target, animated: false });
      lastY.current[p] = target;
      scrollYs[p].setValue(target);
    }
  }, [scrollYs, pageRefs, tabRef]);
  /**
   * THE DOCK. The selector is the last thing in the top, so with a full page
   * or a small screen it, and every surah under it, is below the fold. While
   * it is, the same selector stands at the foot of the page. This is how far
   * the list goes before the real one has come up to exactly that place: up
   * to there the dock is drawn, from there it is not, and since the two are
   * then one over the other the change is not seen.
   */
  const dockUntil = dockUntilFor(topH, foot);
  const dockRef = useRef(dockUntil);
  useKeepLatest(dockRef, dockUntil);
  // Whether it takes a touch: what is drawn follows the scroll by itself.
  const [passed, setPassed] = useState(false);
  const onListScroll = useMemo(() => {
    const make = (p: Tab) =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollYs[p] } } }], {
        useNativeDriver: true,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          const { y } = e.nativeEvent.contentOffset;
          lastY.current[p] = y;
          if (p === tabRef.current) setPassed(y >= dockRef.current);
          // The dock stands on the tab bar, which stays under it.
          if (y < dockRef.current) showTabBar();
          else tabBarScroll.onScroll?.(e);
        },
      });
    return { surah: make('surah'), juz: make('juz'), bookmarks: make('bookmarks') };
  }, [scrollYs, tabBarScroll, tabRef]);
  const topShift = useMemo(() => {
    const h = Math.max(1, topH);
    return scrollYs[tab].interpolate({ inputRange: [0, h], outputRange: [0, -h], extrapolate: 'clamp' });
  }, [scrollYs, tab, topH]);
  const dockShown = useMemo(
    () =>
      scrollYs[tab].interpolate({
        inputRange: [Math.max(0, dockUntil - 1), Math.max(1, dockUntil)],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
    [scrollYs, tab, dockUntil],
  );
  /**
   * A drag that starts on the top scrolls the list under it, as it did
   * when the top was the list's own header — it is only laid over it now.
   *
   * It waits for TOP_DRAG_SLOP of travel before it takes the touch (#158).
   * Everything on the top is a button — the Hifz door, "Revise today" and
   * its rows — and a pan that wins takes the press with it. The list below
   * gives a press the system's touch slop, which is 8 dp on most phones but
   * more on some (EMUI among them), so a tap that wandered 9–12 dp opened a
   * surah in the list and did nothing on the card above it. Past every
   * slop a phone ships with, the top is never stricter than the list.
   */
  const dragFrom = useRef(0);
  // One for the top and one for the dock: a gesture belongs to one view.
  const [topDrag, dockDrag] = useMemo(() => {
    const drag = () =>
      Gesture.Pan()
        .activeOffsetY([-TOP_DRAG_SLOP, TOP_DRAG_SLOP])
        .failOffsetX([-TOP_DRAG_SLOP - 8, TOP_DRAG_SLOP + 8])
        .runOnJS(true)
        .onStart(() => {
          dragFrom.current = lastY.current[tabRef.current];
        })
        .onUpdate(e => {
          listRef.current?.scrollToOffset({
            offset: Math.max(0, dragFrom.current - e.translationY),
            animated: false,
          });
        })
        .onEnd(e => {
          if (Math.abs(e.velocityY) < 300) return;
          listRef.current?.scrollToOffset({
            offset: Math.max(0, dragFrom.current - e.translationY - e.velocityY * 0.25),
            animated: true,
          });
        });
    return [drag(), drag()] as const;
  }, [listRef, tabRef]);
  return { alignPages, onListScroll, topShift, topDrag, dockDrag, dockShown, docked: dockUntil > 0 && !passed, dockUntil };
}
