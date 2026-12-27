/**
 * The Tilawah page's bar, icons, chips and styles.
 */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppPalette } from '../../hooks/useAppPalette';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { surahHeaderStyle, SURAH_ROW_DIRECTION } from '../../quran/surahHeaderGlyph';
import { useKeepLatest } from '../../hooks/useLatest';
import { useConst } from '../../hooks/useConst';

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * A bar you can drag, in units of nothing.
 *
 * It takes a ratio and hands one back, because it is used twice for two
 * different things: where you are in the SURAH, and where you are in the
 * ayah being recited. The captions belong to the caller for the same
 * reason — one of them counts ayahs and the other counts seconds.
 *
 * A bare View with a PanResponder rather than a slider dependency, which
 * the app does not carry. While a finger is down the fill follows the
 * FINGER and not the player, or the next progress tick yanks it back to
 * where playback still is and the thumb fights the person holding it.
 */
export function Scrubber({
  ratio,
  onSeekRatio,
  palette,
  label,
  minor,
}: {
  ratio: number;
  onSeekRatio: (ratio: number) => void;
  palette: ReturnType<typeof useAppPalette>['palette'];
  label: string;
  /** The ayah bar is thinner: it is the second thing you look at. */
  minor?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState<number | null>(null);
  const widthRef = useRef(width);
  useKeepLatest(widthRef, width);

  const ratioAt = useCallback((x: number) => {
    const w = widthRef.current;
    if (w <= 0) return 0;
    return Math.max(0, Math.min(1, x / w));
  }, []);

  // Made once, and told of the newest `onSeekRatio` through a ref: a
  // responder made again while a finger is on the bar loses the drag, and
  // one made in a `useMemo` whose handlers read refs is, to the React
  // Compiler, refs read while rendering.
  const seekRef = useRef(onSeekRatio);
  useKeepLatest(seekRef, onSeekRatio);
  const responder = useConst(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: e => setDragging(ratioAt(e.nativeEvent.locationX)),
      onPanResponderMove: e => setDragging(ratioAt(e.nativeEvent.locationX)),
      onPanResponderRelease: e => {
        const at = ratioAt(e.nativeEvent.locationX);
        setDragging(null);
        seekRef.current(at);
      },
      onPanResponderTerminate: () => setDragging(null),
    }),
  );

  const shown = dragging ?? Math.max(0, Math.min(1, ratio));

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      style={minor ? styles.scrubTouchMinor : styles.scrubTouch}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      {...responder.panHandlers}>
      {/* The EMPTY track is neutral, not a dimmer accent. Both were greens
          before, and at three to five pixels a dark-green track and a
          bright-green fill are two green lines: an untouched bar read as a
          finished one. */}
      <View
        style={[
          minor ? styles.scrubTrackMinor : styles.scrubTrack,
          { backgroundColor: palette.controlBg },
        ]}>
        <View
          style={[
            minor ? styles.scrubTrackMinor : styles.scrubTrack,
            { width: `${shown * 100}%`, backgroundColor: palette.accentSolid },
          ]}
        />
      </View>
      {minor ? null : (
        <View
          style={[
            styles.scrubThumb,
            { left: `${shown * 100}%`, backgroundColor: palette.accentSolid },
          ]}
        />
      )}
    </View>
  );
}

/**
 * Two arrows crossing. The one glyph here that Views cannot draw, so it
 * is the one that gets an SVG — and therefore a resolved hex, since
 * react-native-svg renders nothing at all when handed a PlatformColor.
 */
export function ShuffleIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 6h3.5l4 6M3 18h3.5l4-6"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M14.5 6H21M14.5 18H21"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Path
        d="M18.5 3.5 21 6l-2.5 2.5M18.5 15.5 21 18l-2.5 2.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * A cup, for "do not let the screen go dark".
 *
 * Drawn rather than set as an emoji. An emoji is somebody else's artwork
 * at somebody else's weight: it lands full-colour in a row of thin
 * monochrome strokes, it changes shape per platform and per Android
 * skin, and it cannot take the accent when the toggle is on — so it
 * always looked like a sticker on the control rather than the control.
 */
export function CoffeeIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 9h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V9Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Path
        d="M8 3v2.5M12 3v2.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** An arrow at a ceiling — back to the top of the list. */
export function TopArrowIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 20V5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Path
        d="M6 11l6-6 6 6"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Lines on a page, for the muṣḥaf preview toggle. */
export function PageIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 4h14v16H5z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M8 9h8M8 12.5h8M8 16h5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Play / pause / skip / stop, drawn rather than typed.
 *
 * Views with borders and backgrounds, not SVG — two bars, a triangle and a
 * square do not need a drawing library, and a View takes the palette's
 * semantic `ColorValue` directly, where `react-native-svg` would have
 * needed the resolved hex (see `textSolid`).
 */
export function TransportIcon({
  kind,
  color,
  size = 26,
}: {
  kind: 'play' | 'pause' | 'next' | 'prev' | 'stop';
  color: ColorValue;
  size?: number;
}) {
  // Simple filled glyphs built from views: two bars, a triangle, a square.
  // An SVG would be five more imports for shapes this plain.
  if (kind === 'pause') {
    // `styles.iconCentre`, not `styles.iconRow`. The row had a fixed
    // width and no justification, so two five-point bars packed against
    // its leading edge inside a twenty-eight-point box — which is why the
    // pause sat visibly left of the circle it was in, but only while
    // playing, since the play triangle fills its own box.
    return (
      <View style={[styles.iconCentre, { width: size, height: size }]}>
        <View style={[styles.bar, { backgroundColor: color, height: size }]} />
        <View style={[styles.bar, { backgroundColor: color, height: size }]} />
      </View>
    );
  }
  if (kind === 'stop') {
    return (
      <View
        style={{
          width: size * 0.72,
          height: size * 0.72,
          borderRadius: RADIUS.xs,
          backgroundColor: color,
        }}
      />
    );
  }
  const triangle = (
    <View
      style={{
        width: 0,
        height: 0,
        borderTopWidth: size * 0.42,
        borderBottomWidth: size * 0.42,
        // rtl-safe: the 0x0-with-transparent-borders triangle hack. This
        // is a play button, and a play button points the same way in every
        // language — transport controls are not mirrored for RTL on either
        // platform. Mirroring it would give Arabic readers a rewind glyph.
        borderLeftWidth: size * 0.68, // rtl-safe: triangle hack, see above
        borderTopColor: 'transparent',
        borderBottomColor: 'transparent',
        borderLeftColor: color, // rtl-safe: triangle hack, see above
      }}
    />
  );
  // A triangle's mass sits behind its point, so a geometrically centred
  // one reads as too far left. The nudge is the standard correction every
  // play button carries.
  if (kind === 'play') {
    return <View style={{ marginStart: size * 0.12 }}>{triangle}</View>;
  }
  // Skip: a triangle with a bar, mirrored for previous.
  return (
    <View
      style={[
        styles.iconRow,
        kind === 'prev' ? styles.mirrored : null,
        { width: size, height: size, alignItems: 'center' },
      ]}>
      <View
        style={{
          width: 0,
          height: 0,
          borderTopWidth: size * 0.32,
          borderBottomWidth: size * 0.32,
          // rtl-safe: same triangle hack, same reason. `prev` is this
          // glyph under `styles.mirrored`, so the pair is defined once and
          // flipped deliberately rather than by the layout direction.
          borderLeftWidth: size * 0.5, // rtl-safe: triangle hack, see above
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          borderLeftColor: color, // rtl-safe: triangle hack, see above
        }}
      />
      <View
        style={{
          width: 3,
          height: size * 0.64,
          backgroundColor: color,
          marginStart: 2,
        }}
      />
    </View>
  );
}

/**
 * One of the player's options: a value chip that cycles on a tap (speed,
 * sleep) or an icon toggle (shuffle, keep awake, show the page). Painted
 * only when on — the redesign's chip rule: ink for the chosen, nothing
 * for the rest.
 */
export function OptionChip({
  label,
  icon,
  a11y,
  on = false,
  onPress,
  palette,
}: {
  label?: string;
  icon?: ReactNode;
  a11y: string;
  on?: boolean;
  onPress: () => void;
  palette: ReturnType<typeof useAppPalette>['palette'];
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ? `${a11y}: ${label}` : a11y}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.optionChip,
        { backgroundColor: on ? palette.accentBg : palette.controlBg },
        pressed && styles.pressed,
      ]}>
      {icon}
      {label ? (
        <Text
          style={[styles.optionChipText, { color: on ? palette.accentSolid : palette.text }]}
          numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  toTop: {
    position: 'absolute',
    end: 18,
    bottom: 24,
    width: 46,
    height: 46,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    // Enough to read as floating over the list rather than as a row in it.
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  root: { flex: 1 },
  /** The bottom is `listBottom`, set inline — see there. */
  list: { padding: SPACING.lg },
  /**
   * The reading measure on iPad and Mac. 720 is QuranScreen's number, and
   * matching it is the point: the two pages sit one tap apart.
   */
  listWide: { maxWidth: 720, width: '100%', alignSelf: 'center' as const },
  headerWrap: { gap: SPACING.md, marginBottom: SPACING.sm },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  nowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nowLabel: { fontSize: TYPE.label.fontSize, fontWeight: '400', flexShrink: 1 },
  nowNames: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  nowSurah: { fontSize: TYPE.title1.fontSize, fontWeight: '500', flexShrink: 1 },
  // The name as the muṣḥaf writes it — see surahHeaderGlyph.ts.
  nowArabic: {
    flexShrink: 0,
    ...surahHeaderStyle(),
  },
  // A line, not a card: the tertiary style for "a choice you can change".
  reciterLine: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, alignSelf: 'flex-start' },
  reciterName: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  reciterChevron: { fontSize: TYPE.body.fontSize, fontWeight: '400' },

  // A thin track needs a tall touch target; the bar is 4pt, the finger is not.
  // Left to right in every language, like the transport under it: the
  // thumb is placed by `left` and a drag is read from `locationX`, both
  // physical, while the fill grew from the START — in Arabic the fill ran
  // from the right and the thumb from the left, and a drag went backwards.
  scrubTouch: { height: 28, justifyContent: 'center', direction: 'ltr' },
  scrubTrack: { height: 5, borderRadius: 2.5, overflow: 'hidden' },
  // The ayah's bar is the second thing you look at, and says so.
  scrubTouchMinor: { height: 18, justifyContent: 'center', direction: 'ltr' },
  scrubTrackMinor: { height: 3, borderRadius: 1.5, overflow: 'hidden' },
  scrubThumb: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: RADIUS.sm,
    marginStart: -6,
  },
  scrubCaption: { fontSize: TYPE.label.fontSize, fontWeight: '400', flexShrink: 1 },
  scrubTimes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: -SPACING.xs,
  },
  scrubTime: { fontSize: TYPE.caption.fontSize, fontVariant: ['tabular-nums'] },

  nowHeadActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  dismissBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissGlyph: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  transport: {
    // Not mirrored in Arabic or Urdu. Media transport keeps its
    // left-to-right order on both platforms (Material and the HIG agree):
    // previous on the left, next on the right, the arrows pointing the way
    // the recitation runs. Mirrored, the row put "next" on the left and the
    // skip glyphs' bar on the wrong side of their triangles.
    direction: 'ltr',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.lg,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  transportBtn: { padding: SPACING.sm, minWidth: 40, alignItems: 'center' },
  // The ayah step: a glyph at the transport's ends, quiet by size.
  ayahStepGlyph: { fontSize: TYPE.title1.fontSize, fontWeight: '400', lineHeight: 32 },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    minHeight: 34,
    minWidth: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
  },
  optionChipText: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  // Same row, justified. See the pause branch of TransportIcon.
  iconCentre: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  pageCard: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.md, gap: SPACING.sm },
  pageHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageOpen: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  mirrored: { transform: [{ scaleX: -1 }] },
  bar: { width: 5, borderRadius: 1.5 },


  cardTitle: { fontSize: TYPE.body.fontSize, fontWeight: '500' },
  cardBody: { fontSize: TYPE.footnote.fontSize, lineHeight: 19 },
  hint: { fontSize: TYPE.label.fontSize, marginTop: SPACING.sm },
  progressTrack: {
    height: 6,
    borderRadius: RADIUS.xs,
    overflow: 'hidden',
    marginTop: SPACING.md,
  },
  progressFill: { height: 6 },
  actionRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  action: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: SPACING.md,
  },
  actionText: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },

  listLabel: {
    fontSize: TYPE.caption.fontSize,
    fontWeight: '500',
    letterSpacing: 0.6,
    marginTop: SPACING.sm,
  },
  surahRow: {
    // Never mirrored — see SURAH_ROW_DIRECTION.
    ...SURAH_ROW_DIRECTION,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    position: 'relative',
  },
  surahDivider: {
    position: 'absolute',
    bottom: 0,
    start: SPACING.lg + 28 + SPACING.md,
    end: 0,
    height: StyleSheet.hairlineWidth,
  },
  surahNumber: {
    fontSize: TYPE.footnote.fontSize,
    fontWeight: '500',
    minWidth: 28,
    fontVariant: ['tabular-nums'],
  },
  surahNames: { flex: 1 },
  surahRoman: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  surahMeta: { fontSize: TYPE.label.fontSize, marginTop: 1 },
  surahArabic: {
    flexShrink: 0,
    ...surahHeaderStyle(),
  },
  pressed: { opacity: 0.6 },
});
