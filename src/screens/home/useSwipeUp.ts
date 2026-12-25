import { useConst } from '../../hooks/useConst';
import { Animated } from 'react-native';
import { useMemo } from 'react';
import { SWIPE_UP_PULL, SWIPE_UP_REACH } from './HeroToday';
import { type HandlerStateChangeEvent, type PanGestureHandlerEventPayload, State } from 'react-native-gesture-handler';
import { pageRecess } from './MinimalSheet';

/** The swipe up on the hero that opens the day's times. */
export function useSwipeUp({
  sheetProgress,
  reduceMotion,
  onOpenTimes,
  minimal,
}: {
  sheetProgress: Animated.Value;
  reduceMotion: boolean;
  onOpenTimes: () => void;
  minimal: boolean;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  // Minimal: a drag up on the hero opens the day's times too — only a
  // clearly upward one, so a sideways drag is still the tabs' and a drag
  // down the page's (the pull to refresh).
  // The page answers the finger before the sheet is there: it eases back
  // a little as the drag rises (a third of the way at most), and the
  // sheet's own rise carries on from wherever the finger let go — or the
  // page springs back if it let go short.
  //
  // ON THE UI THREAD. The drag went through JavaScript on every move
  // (`runOnJS`, then `setValue`), and this is the page whose countdown
  // renders on that thread: the page answered the finger a beat late. The
  // handler writes its translation into `pullRaw` now (`Animated.event`,
  // native driver) and `pulled` is that as a share of the rise — an
  // interpolation, so native too. What the page recedes by is the sheet's
  // rise and the pull together (`recess` below); JavaScript hears once,
  // at the lift, and there hands the pull over to the rise in one step,
  // so the sheet's spring still carries on from where the finger let go.
  const pullRaw = useConst(() => new Animated.Value(0));
  const pulled = useMemo(
    () =>
      pullRaw.interpolate({
        inputRange: [-SWIPE_UP_PULL * SWIPE_UP_REACH, 0],
        outputRange: [SWIPE_UP_PULL, 0],
        extrapolate: 'clamp',
      }),
    [pullRaw],
  );
  const swipeUpEvent = useMemo(
    () => Animated.event([{ nativeEvent: { translationY: pullRaw } }], { useNativeDriver: true }),
    [pullRaw],
  );
  const onSwipeUpState = useMemo(
    () => (e: HandlerStateChangeEvent<PanGestureHandlerEventPayload>) => {
      const { state, oldState, translationY, velocityY } = e.nativeEvent;
      if (state === State.ACTIVE) {
        // A finger back on a page still springing home takes it from there.
        pullRaw.stopAnimation();
        return;
      }
      if (oldState !== State.ACTIVE) return;
      // A release opens; a drag taken from the finger (another
      // handler, the system) only puts the page back.
      if (state === State.END && (translationY < -30 || velocityY < -400)) {
        // The pull becomes the rise, in the one step: the same share of
        // the way, now the sheet's to carry on from.
        sheetProgress.setValue(
          reduceMotion ? 0 : Math.min(SWIPE_UP_PULL, Math.max(0, -translationY / SWIPE_UP_REACH)),
        );
        pullRaw.setValue(0);
        onOpenTimes();
      } else {
        Animated.spring(pullRaw, {
          toValue: 0,
          damping: 24,
          stiffness: 320,
          mass: 1,
          useNativeDriver: true,
        }).start();
      }
    },
    [onOpenTimes, pullRaw, reduceMotion, sheetProgress],
  );
  // Minimal: the hero's foreground recedes under the sheet — see
  // MinimalSheet. Built once: the card renders every second with the
  // countdown, and each build is a new native node on the rise.
  const recess = useMemo(
    () => (minimal ? { transform: pageRecess(Animated.add(sheetProgress, pulled), reduceMotion) } : null),
    [minimal, sheetProgress, pulled, reduceMotion],
  );
  // Minimal: the drag up opens the day's times, and only the drag — a tap
  // on the page opened them too, and a page that opens a sheet wherever it
  // is touched is a page that cannot be touched. A screen reader, which
  // has no drag up, opens them from the prayer's line (HeroToday).
  // An Animated.View though nothing on it moves: the handler hands its
  // child `onGestureEvent`, and a native Animated.event on a plain View
  // is a crash at the first drag (MinimalSwipe has the same note).
  const HeroWrap = Animated.View;
  return { swipeUpEvent, onSwipeUpState, recess, HeroWrap };
}
