/**
 * Something that comes and goes, drawn on its way out too.
 *
 * `value` is what is there now, or null. `drawn` is it while it is there and
 * the last of it while it leaves, so that a bar that was closed can slide
 * away with its words still on it; then null. `t` runs 0 to 1 as it comes and
 * back as it goes, on the native driver: only transform and opacity may hang
 * off it.
 *
 * What was there when the caller was mounted is simply there (a page turned,
 * full screen entered); only a change moves. While it leaves, the caller
 * takes its touches away (`leaving`): what comes back under it is pressed at
 * once. With Reduce Motion on it is there and then it is not.
 */
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import { DURATION, EASING_BEZIERS } from '../theme/motion';
import { useReduceMotion } from './useReduceMotion';

const NATIVE = Platform.OS !== 'web';

export function useEnterExit<T>(value: T | null): { drawn: T | null; leaving: boolean; t: Animated.Value } {
  const reduce = useReduceMotion();
  const here = value != null;
  const [t] = useState(() => new Animated.Value(here ? 1 : 0));
  const [last, setLast] = useState<T | null>(value);
  // The last of it, kept as it changes: read only once it is gone.
  if (here && value !== last) setLast(value);

  useEffect(() => {
    if (reduce) {
      t.setValue(here ? 1 : 0);
      if (!here) setLast(null);
      return undefined;
    }
    const run = Animated.timing(t, {
      toValue: here ? 1 : 0,
      duration: here ? DURATION.standard : DURATION.quick,
      easing: here ? Easing.bezier(...EASING_BEZIERS.decelerated) : Easing.bezier(...EASING_BEZIERS.accelerated),
      useNativeDriver: NATIVE,
    });
    run.start(({ finished }) => {
      if (finished && !here) setLast(null);
    });
    return () => run.stop();
  }, [here, reduce, t]);

  const drawn = here ? value : reduce ? null : last;
  return { drawn, leaving: !here && drawn != null, t };
}

/** The last value there was: for a part that reads a store which empties while it is still leaving. */
export function useLastOf<T>(value: T | null): T | null {
  const [last, setLast] = useState<T | null>(value);
  if (value != null && value !== last) setLast(value);
  return value ?? last;
}
