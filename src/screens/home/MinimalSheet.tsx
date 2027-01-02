/**
 * The minimal Today's sheet: how the day's times come up over the page.
 *
 * The page has one move in it, and this is it, so it is drawn by hand
 * rather than left to the platform's modal. The platform slid the whole
 * window up — the dimming came up with the card as one black plane and
 * landed with a thud — and dimmed the page flat, so the sky, the one
 * thing the minimal page keeps, went dull under a sheet of soot.
 *
 * Here the two move apart. The page RECEDES: it eases back a few percent
 * and darkens through a veil that is lighter over the sky than down by
 * the sheet — a shadow the sheet casts, not a lid. The sheet comes up on
 * its own spring, settling without a bounce, and goes down the same way;
 * a drag down on it follows the finger and lets go past a threshold.
 * One value, `progress`, drives all of it, so the page's retreat and the
 * sheet's rise are one motion — and the page's owner may drive the same
 * value from a finger on the page, so a drag up starts the retreat
 * before the sheet is even there (TodayCard's `swipeUp`).
 *
 * Under Reduce Motion nothing scales or slides: the veil and the sheet
 * fade.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { linearDown } from './skyPaint';
import {
  GestureHandlerRootView,
  PanGestureHandler,
  State,
  type HandlerStateChangeEvent,
  type PanGestureHandlerEventPayload,
} from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { RADIUS, SPACING } from '../../theme/tokens';
import { MomentNotice } from '../../moments/MomentNotice';
import { useScreenReader } from '../../hooks/useScreenReader';
import { useSheetPadding } from '../../responsive/sheetSides';
import { useConst } from '../../hooks/useConst';
import { useKeepLatest } from '../../hooks/useLatest';

/** How far the page eases back under the sheet. */
// 1: the page stays where it is. It used to step back to 0.94 as the sheet
// rose, taking the heart, the cog and the countdown with it; the maintainer
// had that removed (2026-11-27). The veil alone says the sheet is in front.
export const MINIMAL_SHEET_PAGE_SCALE = 1;
/** The veil over the sky, and the veil down by the sheet. */
const VEIL_TOP = 0.22;
const VEIL_FOOT = 0.58;
/** A drag down this far, or this fast, lets the sheet go. */
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 900;
/** The sheet's height before it has been measured: off the screen. */
const UNMEASURED = 1200;

export const MINIMAL_SHEET_OPEN = { damping: 30, stiffness: 300, mass: 1 } as const;
export const MINIMAL_SHEET_CLOSE_MS = 220;

/**
 * The transform the page takes from the sheet's `progress`: back by a
 * few percent, in place, under Reduce Motion none at all.
 */
export function pageRecess(progress: Animated.AnimatedInterpolation<number>, reduceMotion: boolean) {
  if (reduceMotion) return [];
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, MINIMAL_SHEET_PAGE_SCALE],
    extrapolate: 'clamp',
  });
  return [{ scale }];
}

export function MinimalSheet({
  visible,
  onClose,
  progress,
  children,
  over,
  closeLabel = 'Close',
}: {
  visible: boolean;
  onClose: () => void;
  /** 0 the page alone, 1 the sheet up; owned by the page so it can recede with it. */
  progress: Animated.Value;
  children: ReactNode;
  /** Windows opened from the sheet: on an iPhone they open only from inside this one. */
  over?: ReactNode;
  closeLabel?: string;
}) {
  const { palette } = useAppPalette();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const readerOn = useScreenReader();
  const { height: windowHeight } = useWindowDimensions();
  // Beside an iPhone's vertical bar, or on one pane of a book-folded
  // phone, the sheet keeps to its side; the veil still covers the window.
  const barPad = useSheetPadding();
  // The modal stays up through the close so the sheet can go down.
  const [mounted, setMounted] = useState(visible);
  const [sheetHeight, setSheetHeight] = useState(0);
  // The finger's own offset, written by the handler on the UI thread
  // (`dragEvent` below), and what the sheet reads of it: down only.
  const dragRaw = useConst(() => new Animated.Value(0));
  const drag = useMemo(
    () => dragRaw.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolateLeft: 'clamp' }),
    [dragRaw],
  );
  const running = useRef<Animated.CompositeAnimation | null>(null);

  const rise = useCallback(() => {
    progress.stopAnimation();
    const up = reduceMotion
      ? Animated.timing(progress, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true })
      : Animated.spring(progress, { toValue: 1, ...MINIMAL_SHEET_OPEN, useNativeDriver: true });
    up.start();
    running.current = up;
  }, [progress, reduceMotion]);

  useEffect(() => {
    if (visible) {
      dragRaw.setValue(0);
      if (mounted) {
        // Opened again while going down: up from where it is.
        rise();
      } else {
        // The rise waits for the window: a modal is a frame or two
        // coming, and a spring started now would be part way up by its
        // first frame — the sheet would appear rather than arrive.
        setMounted(true);
      }
      return () => running.current?.stop();
    }
    if (!mounted) return undefined;
    progress.stopAnimation();
    const down = Animated.timing(progress, {
      toValue: 0,
      duration: MINIMAL_SHEET_CLOSE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    down.start(({ finished }) => {
      if (finished) setMounted(false);
    });
    return () => down.stop();
    // `mounted` is read, not a reason to run: the close runs once, when
    // `visible` drops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, progress, rise]);

  // Gone without its close — Minimal turned off from the sheet's own
  // door, with the sheet up: the owner unmounts this at once, and the
  // close that would have run the value back never runs. Left at 1, the
  // next Minimal page came up receded under a sheet that was not there.
  // The value is the owner's; this hands it back at rest.
  useEffect(
    () => () => {
      progress.stopAnimation();
      progress.setValue(0);
    },
    [progress],
  );

  const onLayout = useCallback((e: { nativeEvent: { layout: { height: number } } }) => {
    setSheetHeight(Math.round(e.nativeEvent.layout.height));
  }, []);

  // A drag down on the sheet: it follows, and past the threshold goes.
  //
  // THE FINGER MOVES THE SHEET ON THE UI THREAD. The drag went through
  // JavaScript on every move (`runOnJS`, then `setValue`), so the sheet
  // followed the finger only as fast as the JS thread answered — and this
  // sheet has the countdown under it, rendering every second: the sheet
  // lagged the finger and caught up. The handler writes its translation
  // straight into `dragRaw` now (`Animated.event`, native driver), as the
  // pages' swipe and the pull to refresh do, and JavaScript hears of the
  // drag once, when the finger lifts, to decide whether the sheet goes.
  //
  // ONE HANDLER FOR THE SHEET'S LIFE: what changes (the sheet's height,
  // the close) is read through refs at the moment it is needed, so the
  // render every second reconfigures nothing under a finger.
  const heightRef = useRef(sheetHeight);
  useKeepLatest(heightRef, sheetHeight);
  const onCloseRef = useRef(onClose);
  useKeepLatest(onCloseRef, onClose);
  const reduceMotionRef = useRef(reduceMotion);
  useKeepLatest(reduceMotionRef, reduceMotion);
  const dragEvent = useMemo(
    () => Animated.event([{ nativeEvent: { translationY: dragRaw } }], { useNativeDriver: true }),
    [dragRaw],
  );
  const onDragState = useMemo(
    () => (e: HandlerStateChangeEvent<PanGestureHandlerEventPayload>) => {
      const { state, oldState, translationY, velocityY } = e.nativeEvent;
      if (state === State.ACTIVE) {
        // A finger back on a sheet still springing up from the last drag
        // takes it from there.
        dragRaw.stopAnimation();
        return;
      }
      if (oldState !== State.ACTIVE) return;
      const springBack = () =>
        Animated.spring(dragRaw, {
          toValue: 0,
          velocity: velocityY,
          damping: 24,
          stiffness: 320,
          mass: 1,
          useNativeDriver: true,
        }).start();
      // Taken from the finger (another handler, the system): not a
      // release, so not a dismissal however far it had got.
      if (state !== State.END) {
        springBack();
        return;
      }
      if (translationY > DISMISS_DISTANCE || velocityY > DISMISS_VELOCITY) {
        // Under Reduce Motion the sheet does not slide — its drag is
        // its only motion, and its close is a fade. Left where the
        // finger let it go, it fades from there; put back, it leapt
        // up to fade. The drag is reset on the next open.
        if (reduceMotionRef.current) {
          onCloseRef.current();
          return;
        }
        // Hand the rest of the way to the close: the sheet is already
        // part way down, so the close starts from there.
        const h = heightRef.current || UNMEASURED;
        progress.setValue(Math.max(0, 1 - translationY / h));
        dragRaw.setValue(0);
        onCloseRef.current();
      } else {
        springBack();
      }
    },
    [dragRaw, progress],
  );

  // Built when the sheet's height changes, not every second: each new node
  // is a detach and re-attach of the native animation graph.
  const { lift, veil, fade } = useMemo(() => {
    const climb = reduceMotion
      ? 0
      : progress.interpolate({
          inputRange: [0, 1],
          outputRange: [sheetHeight || UNMEASURED, 0],
          extrapolate: 'clamp',
        });
    const v = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
    return { lift: reduceMotion ? drag : Animated.add(climb, drag), veil: v, fade: reduceMotion ? v : 1 };
  }, [progress, drag, sheetHeight, reduceMotion]);

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onShow={rise} onRequestClose={onClose}>
      {/* Its own gesture root: on Android a modal is a window of its own,
          and the handlers in it need one. */}
      <GestureHandlerRootView style={[styles.fill, barPad]}>
        {/* The veil: a shadow the sheet casts up the page — light over the
            sky, deep at the sheet's edge. */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: veil }]} pointerEvents="none">
          {/* A native gradient, not an <Svg>: on Android an <Svg> is a
              bitmap the size of the screen while the sheet is up. */}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundImage: linearDown([
                  [`rgba(0, 0, 0, ${VEIL_TOP})`, 0],
                  [`rgba(0, 0, 0, ${(VEIL_TOP + VEIL_FOOT) / 2})`, 0.55],
                  [`rgba(0, 0, 0, ${VEIL_FOOT})`, 1],
                ]),
              },
            ]}
          />
        </Animated.View>
        <Pressable accessibilityLabel={closeLabel} onPress={onClose} style={StyleSheet.absoluteFill} />
        <PanGestureHandler
          activeOffsetY={12}
          failOffsetX={[-16, 16]}
          onGestureEvent={dragEvent}
          onHandlerStateChange={onDragState}>
          <Animated.View
            // The handler's own view: never flattened (TodayCard's note).
            collapsable={false}
            onLayout={onLayout}
            style={[
              styles.card,
              {
                backgroundColor: palette.card,
                paddingBottom: insets.bottom + SPACING.md,
                maxHeight: windowHeight * 0.92,
                opacity: fade,
                transform: [{ translateY: lift }],
              },
            ]}>
            <View style={[styles.grip, { backgroundColor: palette.muted }]} />
            {children}
          </Animated.View>
        </PanGestureHandler>
        {/* A prayer logged on the sheet is answered over it: the page's own
            notice is under this window. */}
        <View pointerEvents="box-none" style={[styles.notice, { top: insets.top + SPACING.xs }]}>
          <MomentNotice readerOn={readerOn} />
        </View>
        {over}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  notice: { position: 'absolute', start: 0, end: 0, alignItems: 'center' },
  card: {
    width: '100%',
    padding: SPACING.lg,
    paddingTop: SPACING.sm,
    borderTopLeftRadius: RADIUS.lg, // rtl-safe: top corners are symmetric across LTR/RTL
    borderTopRightRadius: RADIUS.lg, // rtl-safe: top corners are symmetric across LTR/RTL
  },
  // The handle: the sheet says it can be pulled.
  grip: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    opacity: 0.35,
    marginBottom: SPACING.sm,
  },
});
