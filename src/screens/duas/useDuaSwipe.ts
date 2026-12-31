/**
 * One dua at a time, thrown sideways: the Log's day panel does the same
 * (`log/useDaySwipe.ts`, which has the reasons), and by the same rules
 * (`journal/daySwipe.ts`). Under Minimal a sideways drag turns the tab, and
 * the buttons under the page are the way.
 */
import { useMemo, useRef } from 'react';
import { Animated, PanResponder, type LayoutChangeEvent } from 'react-native';
import { useKeepLatest } from '../../hooks/useLatest';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { dragTranslation, swipeDayDelta } from '../../journal/daySwipe';
import { useMinimalUi } from '../../navigation/tabBarInset';

const SPRING = { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 } as const;

type Swipe = { enabled: boolean; first: boolean; last: boolean; step: (by: 1 | -1) => void };

export function useDuaSwipe({ enabled, first, last, step }: Swipe) {
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(320);
  const rtl = useLayoutRtl();
  const minimal = useMinimalUi();
  const now = useRef({ enabled, first, last, step, rtl, minimal });
  useKeepLatest(now, { enabled, first, last, step, rtl, minimal });
  const responder = useMemo(
    () =>
      PanResponder.create({
        // Never on touch-down: a tap on what the card holds must reach it.
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (e, g) =>
          // In a browser's page a mouse that drags is selecting the words under it.
          (e.nativeEvent as { type?: string }).type !== 'mousemove' &&
          now.current.enabled && !now.current.minimal && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
        onPanResponderMove: (_e, g) => {
          const live = now.current;
          const back = live.rtl ? g.dx < 0 : g.dx > 0;
          x.setValue(back && live.first ? g.dx * 0.18 : dragTranslation({ dx: g.dx, canGoForward: !live.last, rtl: live.rtl }));
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_e, g) => {
          const live = now.current;
          const by = swipeDayDelta({ dx: g.dx, vx: g.vx, width: width.current, canGoForward: !live.last, rtl: live.rtl });
          if (by === 0 || (by === -1 && live.first)) {
            Animated.spring(x, SPRING).start();
            return;
          }
          const out = (by === -1 ? 1 : -1) * (live.rtl ? -1 : 1) * width.current;
          Animated.timing(x, { toValue: out, duration: 120, useNativeDriver: true }).start(() => {
            now.current.step(by);
            x.setValue(-out);
            Animated.spring(x, SPRING).start();
          });
        },
        onPanResponderTerminate: () => Animated.spring(x, SPRING).start(),
      }),
    [x],
  );
  const onLayout = (e: LayoutChangeEvent) => {
    width.current = e.nativeEvent.layout.width;
  };
  return { x, onLayout, handlers: responder.panHandlers };
}
