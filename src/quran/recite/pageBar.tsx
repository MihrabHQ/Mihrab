/**
 * Where a bar goes on the muṣḥaf, listening's or the player's: in the strip under the page, in
 * the place of the page slider and its count, at the strip's own height — or,
 * where there is no strip (full screen, a phone on its side), a small pill
 * over the foot of the page.
 *
 * Either way the page keeps the box it has. The bars used to report a height
 * and the reader gave them that room, so the page was laid out again, smaller,
 * each time listening began or ended: every line of the Qur'an moved for a
 * row of buttons.
 *
 * The screen owns the session and publishes its bar here; the reader draws it.
 * So a bar that changes with every word heard redraws itself and not the page.
 *
 * It comes and goes in the page's accent (`useEnterExit`): up into its place as
 * the slider fades from it, and down as the slider comes back. The slider
 * answers a touch from the moment the bar is closed, not when it has gone.
 */
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { useEnterExit } from '../../hooks/useEnterExit';
import { useKeepLatest } from '../../hooks/useLatest';
import { useActiveWordSelect } from '../audio/activeWordStore';
import { RAIL_BUTTON_H, RAIL_GAP, RAIL_H, RAIL_PAD, RAIL_W, TALL_BUTTON_H, TALL_GAP, TALL_LINE_H, TALL_RAIL_H, type RailPlaces } from '../landscapeTurnButtons';
import { getPageLayout } from '../mushafLayout';
import type { ToneChrome } from '../mushafTone';
import { useReciteSnapshot } from './sessionStore';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

/** Two may be up: the reader reciting is shown before the recitation played. */
type Slot = 'listening' | 'playing';
/**
 * The same bar for the margin of a phone on its side: its buttons upright
 * (`rail`, `tall` for more than four), and what it has to say, if anything
 * (`say`), which is all that is then over the foot of the page.
 */
export type Upright = { rail: ReactNode; say?: ReactNode; tall?: boolean };
type Filled = { bar: ReactNode; upright: Upright | null; owner: object | null };
const NOTHING: Filled = { bar: null, upright: null, owner: null };
const slots: Record<Slot, Filled> = {
  listening: NOTHING,
  playing: NOTHING,
};
const listeners = new Set<() => void>();

function put(slot: Slot, by: object | null, next: ReactNode, upright: Upright | null = null): void {
  if (next == null && slots[slot].bar == null) return;
  slots[slot] = { bar: next, upright, owner: by };
  listeners.forEach(l => l());
}

/** The bar this screen has up, or null. Taken back when the screen goes. */
export function usePageBar(node: ReactNode, slot: Slot = 'listening', upright: Upright | null = null): void {
  // One review replaces another: the new screen's bar is up before the old
  // screen is gone, and what the old one takes back is only its own.
  const [me] = useState(() => ({}));
  useEffect(() => {
    if (node != null) put(slot, me, node, upright);
    else if (slots[slot].owner === me) put(slot, null, null);
  });
  useEffect(
    () => () => {
      if (slots[slot].owner === me) put(slot, null, null);
    },
    [me, slot],
  );
}

const shown = (): ReactNode => slots.listening.bar ?? slots.playing.bar;

const shownUpright = (): Upright | null => (slots.listening.bar == null ? slots.playing.upright : slots.listening.upright);

/** What the pill covers at the foot of the page, for what scrolls it: 0 with no pill. */
export function usePillRoom(noStrip: boolean, railFits = false): number {
  const up = usePillWords(railFits) != null;
  return up && noStrip ? PILL_ROOM : 0;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The bar that is up, or null. */
function useBar(): ReactNode {
  return useSyncExternalStore(subscribe, shown, shown);
}

/** The bar that is up, upright; null for one that has only the one shape. */
export function useUpright(): Upright | null {
  return useSyncExternalStore(subscribe, shownUpright, shownUpright);
}

/** What lies over the foot of the page: the whole bar, or its words alone while its buttons are upright. */
function usePillWords(railFits: boolean): ReactNode {
  const bar = useBar();
  const upright = useUpright();
  return upright && railFits ? upright.say : bar;
}

type Look = { chrome: ToneChrome; dark: boolean };
/** On the pill the words are left out while they only say that all is well. */
type Drawn = Look & { small: boolean; rail?: 'four' | 'tall' };
const LookContext = createContext<Drawn | null>(null);

/** The page's own colours, for what is drawn in a bar. */
export function useBarLook(): Drawn {
  const look = useContext(LookContext);
  if (!look) throw new Error('a page bar is drawn by the reader');
  return look;
}

/**
 * The strip under the page. `children` is the page slider: it keeps its place,
 * unseen and untouched, while a bar is up, and so the strip keeps its height
 * whatever the bar holds. `trailing` is the slider's own end (the lock, full
 * screen), which a reader still needs then.
 */
export function PageBarStrip({ children, trailing, ...look }: Look & { children: ReactNode; trailing?: ReactNode }) {
  const up = useBar();
  const rtl = useLayoutRtl();
  const { drawn, leaving, t } = useEnterExit(up);
  return (
    <View style={styles.strip}>
      <Animated.View
        pointerEvents={up ? 'none' : 'auto'}
        accessibilityElementsHidden={up != null}
        importantForAccessibility={up ? 'no-hide-descendants' : 'auto'}
        aria-hidden={up != null}
        style={drawn ? { opacity: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0, 0] }) } : null}>
        {children}
      </Animated.View>
      {drawn ? (
        <LookContext.Provider value={{ ...look, small: false }}>
          <View
            testID="page-bar-strip"
            pointerEvents={leaving ? 'none' : 'auto'}
            accessibilityElementsHidden={leaving}
            importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
            style={[StyleSheet.absoluteFill, styles.row, styles.inStrip]}>
            {/* In the accent: a line drawn out from the middle as the bar
                comes, and drawn back in as it goes. */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.sweep,
                { backgroundColor: look.chrome.accent, opacity: passing(t), transform: [{ scaleX: t }] },
              ]}
            />
            <Animated.View
              style={[
                styles.row,
                styles.barInStrip,
                { direction: rtl ? 'rtl' : 'ltr' },
                { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] },
              ]}>
              {drawn}
            </Animated.View>
            {trailing}
          </View>
        </LookContext.Provider>
      ) : null}
    </View>
  );
}

/** Seen on the way, and at neither end. */
const passing = (t: Animated.Value) => t.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 0] });

/** Where there is no strip: over the foot of the page, which does not move for it. */
export function PageBarPill({ railFits = false, ...look }: Look & { railFits?: boolean }) {
  const { drawn, leaving, t } = useEnterExit(usePillWords(railFits));
  if (!drawn) return null;
  return (
    <LookContext.Provider value={{ ...look, small: true }}>
      <View pointerEvents={leaving ? 'none' : 'box-none'} style={styles.pillWrap}>
        <Animated.View
          testID="page-bar-pill"
          style={[
            styles.row,
            styles.pill,
            { backgroundColor: look.chrome.card, borderColor: look.chrome.muted },
            {
              opacity: t,
              transform: [
                { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) },
                { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
              ],
            },
          ]}>
          {drawn}
          <Glow t={t} color={look.chrome.accent} />
        </Animated.View>
      </View>
    </LookContext.Provider>
  );
}

/** The accent round a pill or the upright bar as it comes and goes. */
function Glow({ t, color }: { t: Animated.Value; color: string }) {
  return <Animated.View pointerEvents="none" style={[styles.glow, { borderColor: color, opacity: passing(t) }]} />;
}

/**
 * Upright in the page's right margin (landscapeTurnButtons.ts). One of fewer
 * buttons keeps the same place for the page button under it, and stands on it.
 */
export function PageBarRail({ places, right, ...look }: Look & { places: RailPlaces; right: number }) {
  const { drawn: up, leaving, t } = useEnterExit(useUpright());
  if (!up) return null;
  const size = up.tall ? 'tall' : 'four';
  return (
    <LookContext.Provider value={{ ...look, small: true, rail: size }}>
      <View
        pointerEvents={leaving ? 'none' : 'box-none'}
        testID="page-bar-rail"
        style={[
          styles.railWrap,
          { top: places[size].rail, height: up.tall ? TALL_RAIL_H : RAIL_H, right }, // rtl-safe: the right margin in every language, as asked
        ]}>
        <Animated.View
          style={[
            styles.rail,
            up.tall && styles.tallRail,
            { backgroundColor: look.chrome.card, borderColor: look.chrome.muted },
            { opacity: t, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }] },
          ]}>
          {up.rail}
          <Glow t={t} color={look.chrome.accent} />
        </Animated.View>
      </View>
    </LookContext.Provider>
  );
}

/**
 * Room under the last line while the pill is up, so that the page can be
 * pushed up from under it: the page is as large as it was, and moves by hand.
 * A page that fits its screen (`fits`) moves by itself for the reciter: up as
 * the last two lines are reached, and back when the voice is elsewhere.
 */
export function PageBarPillRoom({ page, fits, railFits = false, scrollTo }: { page: number; fits: boolean; railFits?: boolean; scrollTo: (y: number) => void }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — onLastLines() (pageLayouts) (tools/compiler-impure.ts;
  // babel.reactCompiler.js has why that matters).
  'use no memo';
  const up = usePillRoom(true, railFits) > 0;
  const cursor = useReciteSnapshot().cursor;
  const played = useActiveWordSelect(w => (w && onLastLines(page, { ...w, position: w.wordIndex + 1 }) ? 1 : 0)) === 1;
  const low = up && fits && (cursor ? onLastLines(page, cursor) : played);
  const to = useRef(scrollTo);
  useKeepLatest(to, scrollTo);
  const was = useRef(false);
  useEffect(() => {
    if (low === was.current) return undefined;
    was.current = low;
    // A frame later: the room is laid out by then.
    const frame = requestAnimationFrame(() => to.current(low ? PILL_ROOM : 0));
    return () => cancelAnimationFrame(frame);
  }, [low]);
  return up ? <View style={styles.pillRoom} /> : null;
}

export const PILL_ROOM = 60;

/** Whether the next word to be said is on one of the page's last two lines, which the pill lies over. */
export function onLastLines(page: number, at: { surah: number; ayah: number; position: number } | null): boolean {
  const lines = at ? getPageLayout(page)?.lines.filter(l => l.kind === 'ayah') : null;
  if (!at || !lines) return false;
  return lines.slice(-2).some(l => l.kind === 'ayah' && l.words.some(w => w.surah === at.surah && w.ayah === at.ayah && w.position === at.position));
}

/** The words of a bar: one line and a quieter one under it, or a message over both. */
export function BarWords({ title, sub, message, testID }: { title?: string; sub?: string; message?: string | null; testID?: string }) {
  const { chrome, small } = useBarLook();
  return (
    <View testID={testID} style={[styles.words, !small && styles.fill]} accessible accessibilityLiveRegion="polite">
      {message ?? title ? (
        <Text style={[message ? styles.message : styles.title, { color: chrome.ink }]} numberOfLines={message ? 2 : 1} maxFontSizeMultiplier={1.2}>
          {message ?? title}
        </Text>
      ) : null}
      {!message && sub ? (
        <Text style={[styles.sub, { color: chrome.muted }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

/** A few figures in the upright bar: how far a review is. */
export function RailLine({ text, testID }: { text: string; testID?: string }) {
  const { chrome } = useBarLook();
  return (
    <Text testID={testID} style={[styles.railLine, { color: chrome.muted }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>
      {text}
    </Text>
  );
}

/** A bar's button: a mark in the strip's own box, its name for a screen reader; or a short word where a mark would not say it. */
export function BarButton(props: {
  testID: string;
  label: string;
  onPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  icon?: (p: { color: string; size: number }) => ReactNode;
  /** A word, in place of a mark. */
  word?: string;
  /** Filled: on now, or the one to press. */
  on?: boolean;
  /** Whether `on` is a state to be read out, and not only a look. */
  toggles?: boolean;
  /** Its colour, and what is drawn on it when filled. Default: the page's accent. */
  tint?: string;
  onTint?: string;
}) {
  const { chrome, rail } = useBarLook();
  const tint = props.tint ?? chrome.accent;
  const ink = props.on ? (props.onTint ?? chrome.card) : tint;
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={props.toggles ? { selected: props.on === true } : undefined}
      hitSlop={rail ? RAIL_SLOP : BAR_SLOP}
      onPress={props.onPress}
      onPressIn={props.onPressIn}
      onPressOut={props.onPressOut}
      style={({ pressed }) => [
        styles.button,
        props.word != null ? styles.wordButton : styles.markButton,
        rail && styles.railButton,
        rail === 'tall' && styles.tallButton,
        { backgroundColor: props.on ? tint : chrome.control },
        pressed && styles.pressed,
      ]}>
      {props.word != null ? (
        <Text style={[styles.word, { color: ink }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {props.word}
        </Text>
      ) : (
        props.icon?.({ color: ink, size: 18 })
      )}
    </Pressable>
  );
}

// Upright, each button ends where the next begins: they are pressed unseen.
const BAR_SLOP = { top: 8, bottom: 8, left: 4, right: 4 }; // rtl-safe: the same on both sides
const RAIL_SLOP = { top: 1, bottom: 1, left: 8, right: 8 }; // rtl-safe: the same on both sides

const styles = StyleSheet.create({
  // As the slider's own wrap: the pager above is the one with room to give.
  strip: { flexShrink: 0 },
  sweep: { position: 'absolute', top: 0, start: SPACING.xl, end: SPACING.xl, height: 2, borderRadius: 1 },
  glow: { ...StyleSheet.absoluteFill, borderRadius: RADIUS.full, borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  // The slider's row is the book's, pinned left to right in every language
  // (MushafPageScrubber): what is at its right end stays there. The bar
  // between is the app's, and runs its way.
  inStrip: { direction: 'ltr', paddingHorizontal: SPACING.xl },
  barInStrip: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  pillWrap: { position: 'absolute', start: SPACING.md, end: SPACING.md, bottom: SPACING.sm, alignItems: 'center' },
  pill: {
    maxWidth: 440,
    minHeight: 46,
    paddingStart: SPACING.lg,
    paddingEnd: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  railWrap: { position: 'absolute', width: RAIL_W, justifyContent: 'flex-end' },
  rail: {
    alignItems: 'center',
    paddingVertical: RAIL_PAD,
    gap: RAIL_GAP,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tallRail: { gap: TALL_GAP },
  railButton: { height: RAIL_BUTTON_H, borderRadius: RADIUS.full },
  tallButton: { height: TALL_BUTTON_H },
  railLine: { fontSize: TYPE.caption.fontSize, lineHeight: TALL_LINE_H, fontVariant: ['tabular-nums'] },
  pillRoom: { height: PILL_ROOM },
  words: { flexShrink: 1, minWidth: 0 },
  fill: { flexGrow: 1 },
  title: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  sub: { fontSize: TYPE.caption.fontSize, fontVariant: ['tabular-nums'] },
  message: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  button: { height: 30, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  markButton: { width: 34 },
  wordButton: { maxWidth: 190, flexShrink: 1, paddingHorizontal: SPACING.md },
  word: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
