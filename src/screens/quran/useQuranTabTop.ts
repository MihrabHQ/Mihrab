import { useRef, useCallback, useMemo } from 'react';
import { Animated, type FlatList, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';
import { useKeepLatest } from '../../hooks/useLatest';
import { Gesture } from 'react-native-gesture-handler';
import type { useTabBarScroll } from '../../navigation/tabBarVisibility';

export type Tab = 'surah' | 'juz' | 'bookmarks';

export const TABS: Tab[] = ['surah', 'juz', 'bookmarks'];

/** How far, in dp, a touch on the shared top travels before it is a drag (#158). */
const TOP_DRAG_SLOP = 16;

/** The tab's top, which goes up with the list under it and comes back. */
export function useQuranTabTop({
  topH,
  tabRef,
  pageRefs,
  tabBarScroll,
  tab,
  listRef,
}: {
  topH: number;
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
  const onListScroll = useMemo(() => {
    const make = (p: Tab) =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollYs[p] } } }], {
        useNativeDriver: true,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          lastY.current[p] = e.nativeEvent.contentOffset.y;
          tabBarScroll.onScroll?.(e);
        },
      });
    return { surah: make('surah'), juz: make('juz'), bookmarks: make('bookmarks') };
  }, [scrollYs, tabBarScroll]);
  const topShift = useMemo(() => {
    const h = Math.max(1, topH);
    return scrollYs[tab].interpolate({ inputRange: [0, h], outputRange: [0, -h], extrapolate: 'clamp' });
  }, [scrollYs, tab, topH]);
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
  const topDrag = useMemo(
    () =>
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
        }),
    [listRef, tabRef],
  );
  return { alignPages, onListScroll, topShift, topDrag };
}
