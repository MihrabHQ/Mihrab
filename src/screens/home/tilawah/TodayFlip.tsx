/**
 * Today's two sides: the prayer times, and the recitation (TodayTilawah.tsx).
 * The headphones on either open the other.
 *
 * The prayer times' side stays where it is, laid out, under the other: it is
 * the page, and turning back must be the page as it was left. The Tilawah side
 * is mounted for as long as it is on show.
 *
 * Another tab turns it back: Today is the prayer times, and coming back to it
 * finds them. A page opened over it (the reader, Settings) does not.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Platform, StyleSheet, View, type HostInstance, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useConst } from '../../../hooks/useConst';
import { useIsActive } from '../../../hooks/useIsActive';
import { useReduceMotion } from '../../../hooks/useReduceMotion';
import { useLayoutRtl } from '../../../i18n/useLayoutRtl';
import { holdLaunchSnapshot } from '../../../native/LaunchSnapshot';
import { TILAWAH_TOGGLE, type ToggleSpot } from './TilawahToggle';
import { setTilawahView, useTilawahView } from './tilawahView';
import { TodayTilawah } from './TodayTilawah';

const OPEN_MS = 440;
const CLOSE_MS = 380;
/** Off the button gently, then away; no long settling, the list waits for its end. */
const EASE = Easing.bezier(0.4, 0, 0.25, 1);

/** On the web a side that is turned away is out of the tab key's reach as well. */
const AWAY = (Platform.OS === 'web' ? { visibility: 'hidden' } : null) as ViewStyle | null;

export function TodayFlip({
  enabled,
  width,
  bottom,
  spot,
  children,
}: {
  /** The setting: off, there is one side. */
  enabled: boolean;
  width: number;
  bottom: number;
  /** Where the headphones were pressed, in the window. */
  spot: ToggleSpot | null;
  children: ReactNode;
}) {
  const wanted = useTilawahView();
  const on = enabled && wanted;
  const looking = useIsActive();
  const reduceMotion = useReduceMotion();
  const rtl = useLayoutRtl();
  const navigation = useNavigation();
  const turn = useConst(() => new Animated.Value(on ? 1 : 0));
  // Which side is up once nothing is turning; null while it turns.
  const [settled, setSettled] = useState<boolean | null>(on);
  const [was, setWas] = useState(on);
  if (was !== on) {
    setWas(on);
    setSettled(null);
  }

  const still = reduceMotion || !looking;
  useLayoutEffect(() => {
    if (settled !== null) return undefined;
    if (still) {
      turn.setValue(on ? 1 : 0);
      setSettled(on);
      return undefined;
    }
    const run = Animated.timing(turn, {
      toValue: on ? 1 : 0,
      duration: on ? OPEN_MS : CLOSE_MS,
      easing: EASE,
      useNativeDriver: true,
    });
    const start = () =>
      run.start(({ finished }) => {
        if (finished) setSettled(on);
      });
    if (!on) {
      start();
      return () => run.stop();
    }
    // Opening, once the page is made and drawn: started with it, the movement
    // ran while the phone was still making it, and was over when it was seen.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(start);
    });
    return () => {
      cancelAnimationFrame(frame);
      run.stop();
    };
  }, [on, settled, still, turn]);

  useEffect(() => {
    if (!enabled) setTilawahView(false);
  }, [enabled]);
  useEffect(() => {
    // The next cold start opens on the prayer times: no picture of this side.
    holdLaunchSnapshot('tilawah', on);
    return () => holdLaunchSnapshot('tilawah', false);
  }, [on]);

  useEffect(() => {
    if (!on) return undefined;
    // The tabs' own state, said to every tab whenever it changes: a page
    // pushed over the tabs is another navigator's and does not come here.
    const nav = navigation as unknown as {
      addListener: (type: string, fn: (e?: { data?: { state?: { index: number; routes: { name: string }[] } } }) => void) => () => void;
      isFocused: () => boolean;
    };
    const offState = nav.addListener('state', e => {
      const state = e?.data?.state;
      const route = state?.routes[state.index]?.name;
      if (route && route !== 'TodayTab') setTilawahView(false);
    });
    // Today's own tab, pressed while on it: back to the page it names.
    const offPress = nav.addListener('tabPress', () => {
      if (nav.isFocused()) setTilawahView(false);
    });
    return () => {
      offState();
      offPress();
    };
  }, [navigation, on]);
  useEffect(() => {
    if (!on || !looking) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setTilawahView(false);
      return true;
    });
    return () => sub.remove();
  }, [on, looking]);

  // The spot is the window's; this view may begin lower than the window does.
  // Measured as the headphones are pressed: under Minimal the page is laid out
  // beside the one on show, a screen's width away from where it is pressed.
  const ref = useRef<HostInstance>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    if (!spot) return;
    ref.current?.measureInWindow?.((x: number, y: number) => {
      if (Number.isFinite(x) && Number.isFinite(y)) setOrigin(o => (o.x === x && o.y === y ? o : { x, y }));
    });
  }, [spot]);

  /**
   * THE REVEAL. The Tilawah side opens in a circle out of the headphones and
   * closes back into them. The circle is a clip drawn at its full size and
   * scaled from the button up; the page in it is scaled by the inverse about
   * the same point, so it stands still, pixel for pixel, while the circle
   * passes over it. Two transforms on one native value: nothing is laid out
   * and nothing goes through JavaScript while it runs.
   */
  const [box, setBox] = useState({ width: 0, height: 0 });
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setBox(b => (b.width === w && b.height === h ? b : { width: w, height: h }));
  }, []);
  const w = box.width || width;
  const h = box.height;
  const cx = spot ? spot.x - origin.x + TILAWAH_TOGGLE / 2 : w / 2;
  const cy = spot ? spot.y - origin.y + TILAWAH_TOGGLE / 2 : h / 4;
  const r = revealRadius(cx, cy, w, h);
  const turning = settled === null;
  // Kept on the views at rest as well: taken off when a turn had ended, they
  // left the page at the last value the native side had drawn.
  const front = useMemo(
    () => ({
      // Under a page that covers it, and not drawn there.
      opacity: turn.interpolate({ inputRange: [0, 0.998, 1], outputRange: [1, 1, 0] }),
      transform: [{ scale: turn.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }],
    }),
    [turn],
  );
  const reveal = useMemo(() => {
    const scale = turn.interpolate({ inputRange: [0, 1], outputRange: [Math.min(1, TILAWAH_TOGGLE / 2 / r), 1] });
    return {
      // Out of the button's own glass, and into it. Never quite nothing: a
      // view with no opacity is not drawn, and its first drawing is the dear one.
      circle: { opacity: turn.interpolate({ inputRange: [0, 0.04, 1], outputRange: [0.01, 1, 1] }), transform: [{ scale }] },
      page: {
        // The last of the page's way in: it settles as the circle clears it.
        transform: [
          { scale: Animated.divide(1, scale) },
          { scale: turn.interpolate({ inputRange: [0, 1], outputRange: [1.05, 1] }) },
        ],
      },
    };
  }, [turn, r]);

  return (
    <View ref={ref} collapsable={false} style={styles.fill} onLayout={onLayout}>
      <Animated.View
        style={[styles.fill, front, settled ? AWAY : null]}
        renderToHardwareTextureAndroid={turning}
        pointerEvents={on ? 'none' : 'auto'}
        accessibilityElementsHidden={on}
        importantForAccessibility={on ? 'no-hide-descendants' : 'auto'}>
        {children}
      </Animated.View>
      {on || settled !== false ? (
        <View style={styles.window} pointerEvents={on ? 'box-none' : 'none'}>
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.circle,
              { left: cx - r, top: cy - r, width: 2 * r, height: 2 * r }, // rtl-safe: a place on the screen, measured
              turning ? { borderRadius: r, overflow: 'hidden' } : null,
              reveal.circle,
            ]}>
            <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, reveal.page]}>
              <View style={[styles.page, { direction: rtl ? 'rtl' : 'ltr', left: r - cx, top: r - cy, width: w, height: h }]}>
                <TodayTilawah
                  width={width}
                  bottom={bottom}
                  spot={spot ? { x: spot.x - origin.x, y: spot.y - origin.y } : null}
                  still={!turning || !on}
                  onBack={turnBack}
                />
              </View>
            </Animated.View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

/** To the far corner of the page from the point it opens at. */
export function revealRadius(cx: number, cy: number, width: number, height: number): number {
  return Math.max(1, Math.ceil(Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy))) + 1);
}

function turnBack(): void {
  setTilawahView(false);
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Laid out left to right, as the sky is: everything in it is at a measured place.
  window: { ...StyleSheet.absoluteFill, overflow: 'hidden', direction: 'ltr' },
  circle: { position: 'absolute' },
  page: { position: 'absolute' },
});
