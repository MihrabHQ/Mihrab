/**
 * Today as a card with two sides: the prayer times, and the recitation
 * (TodayTilawah.tsx). The headphones on either turn it over.
 *
 * The prayer times' side stays where it is, laid out, under the other: it is
 * the page, and turning back must be the page as it was left. The Tilawah side
 * is mounted for as long as it is on show.
 *
 * Another tab turns it back: Today is the prayer times, and coming back to it
 * finds them. A page opened over it (the reader, Settings) does not.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Platform, StyleSheet, View, type HostInstance, type ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useConst } from '../../../hooks/useConst';
import { useIsActive } from '../../../hooks/useIsActive';
import { useReduceMotion } from '../../../hooks/useReduceMotion';
import { useLayoutRtl } from '../../../i18n/useLayoutRtl';
import { holdLaunchSnapshot } from '../../../native/LaunchSnapshot';
import type { ToggleSpot } from './TilawahToggle';
import { setTilawahView, useTilawahView } from './tilawahView';
import { TodayTilawah } from './TodayTilawah';

const TURN_MS = 460;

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
      duration: TURN_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    run.start(({ finished }) => {
      if (finished) setSettled(on);
    });
    return () => run.stop();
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

  const way = rtl ? -1 : 1;
  const turning = settled === null;
  // Kept on the views at rest as well. Taken off when a turn had ended, they
  // left the page at the last value the native side had drawn, and after a
  // turn that was only set (another tab, Reduce Motion) that was edge-on:
  // Today came back empty.
  const front = useMemo(
    () => ({
      opacity: turn.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: [1, 1, 0, 0] }),
      transform: [
        { perspective: 1200 },
        { rotateY: turn.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', `${90 * way}deg`, `${90 * way}deg`] }) },
      ],
    }),
    [turn, way],
  );
  const back = useMemo(
    () => ({
      opacity: turn.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [0, 0, 1, 1] }),
      transform: [
        { perspective: 1200 },
        { rotateY: turn.interpolate({ inputRange: [0, 0.5, 1], outputRange: [`${-90 * way}deg`, `${-90 * way}deg`, '0deg'] }) },
      ],
    }),
    [turn, way],
  );

  return (
    <View ref={ref} collapsable={false} style={styles.fill}>
      <Animated.View
        style={[styles.fill, front, settled ? AWAY : null]}
        renderToHardwareTextureAndroid={turning}
        pointerEvents={on ? 'none' : 'auto'}
        accessibilityElementsHidden={on}
        importantForAccessibility={on ? 'no-hide-descendants' : 'auto'}>
        {children}
      </Animated.View>
      {on || settled !== false ? (
        <Animated.View
          style={[StyleSheet.absoluteFill, back]}
          renderToHardwareTextureAndroid={turning}
          pointerEvents={on ? 'auto' : 'none'}>
          <TodayTilawah
            width={width}
            bottom={bottom}
            spot={spot ? { x: spot.x - origin.x, y: spot.y - origin.y } : null}
            still={!turning || !on}
            onBack={turnBack}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

function turnBack(): void {
  setTilawahView(false);
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
