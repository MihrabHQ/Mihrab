import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, View } from 'react-native';

/**
 * The hero's words give way to the status bar.
 *
 * The sky runs up under the clock and the battery, and when the page
 * scrolls the hero goes up under them too. The sky can: it is a sky. Its
 * words could not — "Isha in" was drawn through the clock and "Help
 * Mihrab grow" through the signal bars, and neither line could be read.
 * A strip over the bar is not the answer (it cannot match the sky under
 * it: `HomeStatusBand`), so each line of the hero fades as it comes up
 * to the bar and is gone when it gets there. The sky stays where it was.
 */
export type BarFade = {
  /** The Today page's scroll offset, in dp. */
  scrollY: Animated.Value;
  /** The status bar's height. */
  insetTop: number;
};

/** Null wherever the hero does not run under the status bar. */
export const BarFadeContext = createContext<BarFade | null>(null);

/** How far under the bar a line starts to fade. */
export const BAR_FADE_LENGTH = 20;

/**
 * The scroll offsets a line fades between: whole at the first, gone at
 * the second — when its top is at the status bar's foot. `top` is the
 * line's top in the page (the window, at a scroll of zero). A line that
 * starts closer to the bar than the fade is long is whole at rest.
 */
export function barFadeRange(top: number, insetTop: number): [number, number] {
  const gone = top - insetTop;
  const from = Math.max(0, gone - BAR_FADE_LENGTH);
  return [from, Math.max(from + 1, gone)];
}

export function UnderBarFade({ children }: { children?: ReactNode }) {
  const ctx = useContext(BarFadeContext);
  const ref = useRef<ComponentRef<typeof View>>(null);
  /** The scroll as it stands, for placing the line when it is laid out mid-scroll. */
  const offset = useRef(0);
  const [top, setTop] = useState<number | null>(null);

  useEffect(() => {
    if (!ctx) return;
    const id = ctx.scrollY.addListener(({ value }) => {
      offset.current = value;
    });
    return () => ctx.scrollY.removeListener(id);
  }, [ctx]);

  const onLayout = () => {
    ref.current?.measureInWindow((_x: number, y: number) => {
      if (!Number.isFinite(y)) return;
      const next = Math.round(y + offset.current);
      setTop(prev => (prev === next ? prev : next));
    });
  };

  const opacity = useMemo(
    () =>
      ctx && top != null
        ? ctx.scrollY.interpolate({
            inputRange: barFadeRange(top, ctx.insetTop),
            outputRange: [1, 0],
            extrapolate: 'clamp',
          })
        : 1,
    [ctx, top],
  );

  // Always the same view, with or without a bar to fade under: a wrapper
  // that came and went with a notice would remount the hero's lines.
  return (
    <Animated.View ref={ref} collapsable={false} onLayout={ctx ? onLayout : undefined} style={{ opacity }}>
      {children}
    </Animated.View>
  );
}
