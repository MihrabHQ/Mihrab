/**
 * One small slider (docs/daily-cards-plan.md §4.4, §4.7, §12.6 step 6): a
 * track, a thumb, a value from 0 to 1. `PanResponder` reads the drag, as the
 * colour picker and the page scrubber do; no new dependency (D29).
 *
 * ── DIRECTION ─────────────────────────────────────────────────────────
 *
 * It runs from the start side: the minimum on the left in a left-to-right
 * app and on the right in a right-to-left one (`rtl`, from
 * `useLayoutRtl()`, never I18nManager). The maths takes the direction as an
 * argument (`valueAt`, `positionOf`), and so do the shaded stretches and
 * the arrow keys: the key that points toward the end side increases.
 *
 * ── SHADED STRETCHES ──────────────────────────────────────────────────
 *
 * `shaded` marks parts of the range drawn as unavailable (the tone track's
 * unreadable tones, §5 rule 3). The thumb may be dragged into them; letting
 * go there calls `settle` for where it should rest (the nearest readable
 * tone), so a limit feels like an edge, not a dropped touch.
 *
 * The track is inset by half the thumb at each end, so the thumb sits
 * wholly on the control at 0 and at 1 (it hung half off the edge in the
 * editor's first build); touches are read against the inset track.
 *
 * Accessible as `adjustable`, with increment and decrement; on the desktop
 * and the web, the arrow keys move it by `step`, Home and End to its ends.
 */
import React, { useRef, useState } from 'react';
import { PanResponder, Platform, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { useConst } from '../hooks/useConst';
import { useKeepLatest } from '../hooks/useLatest';

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Is this drag a slide along the track? Sideways, and clearly so: a finger
 * scrolling the page past the slider moves down first, and must not move it.
 */
export function slides(dx: number, dy: number): boolean {
  return Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.5;
}

/** Is this touch, from down to up, a tap? Short, and in one place. */
export function taps(dx: number, dy: number, ms: number): boolean {
  return Math.abs(dx) < 8 && Math.abs(dy) < 8 && ms < 400;
}

/** The value at a touch `x` points from the track's left edge. */
export function valueAt(x: number, width: number, rtl: boolean): number {
  if (!(width > 0)) return 0;
  const f = clamp01(x / width);
  return rtl ? 1 - f : f;
}

/** Where a value sits, in points from the track's left edge. */
export function positionOf(value: number, width: number, rtl: boolean): number {
  const f = clamp01(value);
  return (rtl ? 1 - f : f) * width;
}

/** What an arrow key does: +1 toward the end side, −1 toward the start; 0 for any other key. */
export function keyDirection(key: string, rtl: boolean): -1 | 0 | 1 {
  if (key === 'ArrowUp') return 1;
  if (key === 'ArrowDown') return -1;
  if (key === 'ArrowRight') return rtl ? -1 : 1;
  if (key === 'ArrowLeft') return rtl ? 1 : -1;
  return 0;
}

/** The shaded stretches as [left, width] in points, whatever the direction. */
export function shadedRects(shaded: readonly [number, number][], width: number, rtl: boolean): [number, number][] {
  return shaded.map(([a, b]) => {
    const p = positionOf(a, width, rtl);
    const q = positionOf(b, width, rtl);
    return [Math.min(p, q), Math.abs(q - p)];
  });
}

export type SliderColors = { track: string; fill: string; thumb: string; shade: string; label: string };

export type SliderProps = {
  value: number;
  onChange: (v: number) => void;
  /** Where the thumb comes to rest when let go: the nearest allowed value. Default: where it is. */
  settle?: (v: number) => number;
  onRelease?: (v: number) => void;
  rtl: boolean;
  step?: number;
  /** Stretches of the range drawn as unavailable, as [from, to] in 0–1. */
  shaded?: readonly [number, number][];
  /** Labels at the two ends, start first (the tone track's black and white, §4.7). */
  ends?: [string, string];
  /** Draw the track as this gradient, start to end, instead of the fill (the tone track's black to white). */
  gradient?: [string, string];
  accessibilityLabel: string;
  /** How the value is read aloud ("35 %"). */
  valueText?: (v: number) => string;
  colors: SliderColors;
  disabled?: boolean;
};

const TRACK = 6;
const THUMB = 26;

export function Slider(props: SliderProps) {
  const { value, rtl, colors, disabled } = props;
  const step = props.step ?? 0.05;
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const latest = useRef(props);
  useKeepLatest(latest, props);

  /** Where and when the touch in hand came down, for telling a tap; null once it is a slide. */
  const down = useRef<{ x: number; y: number; at: number } | null>(null);

  // Made once (hooks/useConst.ts), not memoised: its handlers read refs, and
  // a `useMemo` around them is, to the React Compiler, refs read while
  // rendering (as in ColorPickerModal).
  const pan = useConst(
    () =>
      PanResponder.create({
        // NOT ON TOUCH-DOWN. The slider took every touch that began on it and
        // would not give it up, so a finger scrolling the editor that
        // happened to start on the tone track set the tone to wherever it
        // landed (text went grey in a test of 2026-12-16, and "Moved to keep
        // the text readable" appeared for no reason a person could see). It
        // takes a drag only once the drag is sideways; a scroll never is.
        // A tap is read from the touch itself, below. A mouse has no scroll
        // to mistake for a slide, so on the web the press is still enough.
        onStartShouldSetPanResponder: () => Platform.OS === 'web' && !latest.current.disabled,
        onMoveShouldSetPanResponder: (_e, g) => !latest.current.disabled && slides(g.dx, g.dy),
        // Once it is a slide, a sheet or a scroll view above must not take it away.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: e => {
          down.current = null;
          latest.current.onChange(valueAt(e.nativeEvent.locationX - THUMB / 2, widthRef.current, latest.current.rtl));
        },
        onPanResponderMove: e => {
          latest.current.onChange(valueAt(e.nativeEvent.locationX - THUMB / 2, widthRef.current, latest.current.rtl));
        },
        onPanResponderRelease: e => {
          const p = latest.current;
          const raw = valueAt(e.nativeEvent.locationX - THUMB / 2, widthRef.current, p.rtl);
          const v = p.settle ? p.settle(raw) : raw;
          p.onChange(v);
          p.onRelease?.(v);
        },
      }),
  );

  // A tap on the track sets the value there: read from the touch, which
  // claims nothing, so a scroll that begins here is still the page's.
  const touch = {
    onTouchStart: (e: GestureResponderEvent) => {
      down.current = disabled ? null : { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() };
    },
    onTouchEnd: (e: GestureResponderEvent) => {
      const from = down.current;
      down.current = null;
      if (!from || disabled) return;
      if (!taps(e.nativeEvent.pageX - from.x, e.nativeEvent.pageY - from.y, Date.now() - from.at)) return;
      const raw = valueAt(e.nativeEvent.locationX - THUMB / 2, widthRef.current, rtl);
      const v = props.settle ? props.settle(raw) : raw;
      props.onChange(v);
      props.onRelease?.(v);
    },
    onTouchCancel: () => {
      down.current = null;
    },
  };

  const nudge = (dir: number) => {
    if (disabled || !dir) return;
    const raw = clamp01(Math.round((value + dir * step) / step) * step);
    const v = props.settle ? props.settle(raw) : raw;
    props.onChange(v);
    props.onRelease?.(v);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    // The track's own width: the box less half a thumb at each end.
    const w = Math.max(0, e.nativeEvent.layout.width - THUMB);
    widthRef.current = w;
    setWidth(w);
  };

  // Relative to the box: the track starts half a thumb in, so the thumb's left edge is the position itself.
  const thumbLeft = positionOf(value, width, rtl);
  const fillFrom = rtl ? positionOf(value, width, rtl) : 0;
  const fillWidth = rtl ? width - fillFrom : positionOf(value, width, rtl);
  // Keyboard on the desktop and the web (react-native-web passes onKeyDown to the element).
  const keys = {
    focusable: !disabled,
    onKeyDown: (e: { nativeEvent: { key: string }; preventDefault?: () => void }) => {
      const k = e.nativeEvent.key;
      if (k === 'Home' || k === 'End') {
        e.preventDefault?.();
        const v = k === 'Home' ? 0 : 1;
        const settled = props.settle ? props.settle(v) : v;
        props.onChange(settled);
        props.onRelease?.(settled);
        return;
      }
      const d = keyDirection(k, rtl);
      if (d) {
        e.preventDefault?.();
        nudge(d);
      }
    },
  } as object;

  return (
    <View style={{ opacity: disabled ? 0.4 : 1 }}>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={props.accessibilityLabel}
        accessibilityState={{ disabled: !!disabled }}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100), text: props.valueText?.(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={onLayout}
        style={styles.box}
        {...keys}
        {...touch}
        {...pan.panHandlers}
      >
        <View pointerEvents="none" style={[styles.track, { backgroundColor: props.gradient ? undefined : colors.track }]}>
          {props.gradient ? <GradientTrack from={props.gradient[0]} to={props.gradient[1]} rtl={rtl} /> : null}
          {!props.gradient && width > 0 ? <View style={[styles.fill, { left: fillFrom, width: fillWidth, backgroundColor: colors.fill }]} /> : null}
          {width > 0
            ? shadedRects(props.shaded ?? [], width, rtl).map(([left, w], i) => (
                <View key={i} style={[styles.shade, { left, width: w, backgroundColor: colors.shade }]} />
              ))
            : null}
        </View>
        {width > 0 ? (
          <View pointerEvents="none" style={[styles.thumb, { left: thumbLeft, backgroundColor: colors.thumb }]} />
        ) : null}
      </View>
      {props.ends ? (
        <View style={styles.ends}>
          <Text style={[styles.end, { color: colors.label }]}>{props.ends[0]}</Text>
          <Text style={[styles.end, { color: colors.label }]}>{props.ends[1]}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** A start-to-end gradient, as a row of thin stops (no SVG needed for a 6 pt track). */
function GradientTrack({ from, to, rtl }: { from: string; to: string; rtl: boolean }) {
  const n = 24;
  const parse = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = parse(from);
  const B = parse(to);
  const cells = Array.from({ length: n }, (_, i) => {
    const t = (rtl ? n - 1 - i : i) / (n - 1);
    const c = A.map((a, k) => Math.round(a + ((B[k] ?? a) - a) * t));
    return <View key={i} style={{ flex: 1, backgroundColor: `rgb(${c.join(',')})` }} />;
  });
  // `direction: 'ltr'`: the cells are laid out physically; `rtl` already ordered them. rtl-safe
  return <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', direction: 'ltr', borderRadius: TRACK / 2, overflow: 'hidden' }]}>{cells}</View>;
}

const styles = StyleSheet.create({
  box: { height: 40, justifyContent: 'center', paddingHorizontal: THUMB / 2 },
  track: { height: TRACK, borderRadius: TRACK / 2, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0 },
  shade: { position: 'absolute', top: 0, bottom: 0, opacity: 0.6 },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2, top: (40 - THUMB) / 2 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  end: { fontSize: 12 },
});
