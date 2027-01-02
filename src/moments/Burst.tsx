/**
 * The answer a check gives to being ticked: it dips and springs, a ring goes
 * out from it, and a few points of the theme's colour with it.
 *
 * ── IT COSTS NOTHING WHEN NOTHING HAPPENS ─────────────────────────────
 *
 * The check changes at the tap, before any of this; the burst is drawn over
 * it and takes no touch, so the next tap never waits. Every value is driven
 * natively (transform and opacity only), and the ring and the points are
 * mounted for the third of a second they are seen: a page of checks at rest
 * is a page of checks and nothing else.
 *
 * With Reduce Motion on nothing moves: the check simply changes.
 */
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { hapticTick } from '../polish/haptics';
import { DURATION, EASING_BEZIERS } from '../theme/motion';
import { usePulse } from './momentStore';

const NATIVE = Platform.OS !== 'web';

/** The points round the ring, in turns of a circle. */
const POINTS = 8;

type Props = {
  children: ReactNode;
  /** The check's own size: the ring starts at it. */
  size: number;
  color: string;
  /** What is logged by this check (`pulse`). */
  on: string | undefined;
  /** What is logged beside it, answered by a second, wider ring. */
  beside?: readonly (string | undefined)[];
  /** For a wide control (a chip, a button): it springs, with no ring round it. */
  plain?: boolean;
};

const NO_KEYS: readonly (string | undefined)[] = [];

function BurstImpl({ children, size, color, on, beside = NO_KEYS, plain = false }: Props) {
  const reduceMotion = useReduceMotion();
  const [t] = useState(() => new Animated.Value(1));
  /** 0 at rest; 1 the check's own ring; 2 with the second. */
  const [rings, setRings] = useState(0);
  const strength = useRef(0);
  const ended = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (ended.current) clearTimeout(ended.current);
    },
    [],
  );

  const play = (n: 1 | 2) => {
    // The prayer and its sunnah logged together are one answer, the fuller.
    const first = strength.current === 0;
    if (!first && n <= strength.current) return;
    strength.current = n;
    if (ended.current) clearTimeout(ended.current);
    ended.current = setTimeout(() => {
      strength.current = 0;
      setRings(0);
    }, DURATION.expressive);
    if (first) void hapticTick();
    if (reduceMotion) return;
    if (!plain) setRings(n);
    if (!first) return;
    t.setValue(0);
    Animated.timing(t, {
      toValue: 1,
      duration: DURATION.standard,
      easing: Easing.bezier(...EASING_BEZIERS.decelerated),
      useNativeDriver: NATIVE,
    }).start();
  };

  usePulse(on, () => play(1));
  // A fixed count of hooks: no check has more than four things beside it.
  usePulse(beside[0], () => play(2));
  usePulse(beside[1], () => play(2));
  usePulse(beside[2], () => play(2));
  usePulse(beside[3], () => play(2));

  const spring = t.interpolate({
    inputRange: [0, 0.18, 0.55, 0.8, 1],
    outputRange: plain ? [1, 0.96, 1.03, 0.995, 1] : [1, 0.8, 1.16, 0.97, 1],
  });

  return (
    <View>
      {rings > 0 ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]} testID="log-burst">
          <Animated.View
            style={{
              position: 'absolute',
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: 2,
              borderColor: color,
              opacity: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.7, 0] }),
              transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.9] }) }],
            }}
          />
          {rings > 1 ? (
            <Animated.View
              style={{
                position: 'absolute',
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: 1.5,
                borderColor: color,
                opacity: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.55, 0] }),
                transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.6] }) }],
              }}
            />
          ) : null}
          {Array.from({ length: POINTS }, (_, i) => {
            const angle = (i / POINTS) * Math.PI * 2 + Math.PI / POINTS;
            const reach = size * (rings > 1 ? 1.15 : 0.95) * (i % 2 ? 0.86 : 1);
            return (
              <Animated.View
                key={i}
                style={{
                  position: 'absolute',
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: color,
                  opacity: t.interpolate({ inputRange: [0, 0.12, 0.6, 1], outputRange: [0, 1, 0.9, 0] }),
                  transform: [
                    { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [Math.cos(angle) * size * 0.4, Math.cos(angle) * reach] }) },
                    { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [Math.sin(angle) * size * 0.4, Math.sin(angle) * reach] }) },
                    { scale: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1, 0.3] }) },
                  ],
                }}
              />
            );
          })}
        </View>
      ) : null}
      <Animated.View style={{ transform: [{ scale: spring }] }}>{children}</Animated.View>
    </View>
  );
}

export const Burst = memo(BurstImpl);

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
