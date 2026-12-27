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
 */
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { useKeepLatest } from '../../hooks/useLatest';
import { useActiveWordSelect } from '../audio/activeWordStore';
import { RAIL_BUTTON_H, RAIL_GAP, RAIL_H, RAIL_W } from '../landscapeTurnButtons';
import { getPageLayout } from '../mushafLayout';
import type { ToneChrome } from '../mushafTone';
import { useReciteSnapshot } from './sessionStore';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

/** Two may be up: the reader reciting is shown before the recitation played. */
type Slot = 'listening' | 'playing';
/** `rail`: the same bar upright, for the margin of a phone on its side. */
const slots: Record<Slot, { bar: ReactNode; rail: ReactNode; owner: object | null }> = {
  listening: { bar: null, rail: null, owner: null },
  playing: { bar: null, rail: null, owner: null },
};
const listeners = new Set<() => void>();

function put(slot: Slot, by: object | null, next: ReactNode, rail: ReactNode = null): void {
  if (next == null && slots[slot].bar == null) return;
  slots[slot] = { bar: next, rail, owner: by };
  listeners.forEach(l => l());
}

/** The bar this screen has up, or null. Taken back when the screen goes. */
export function usePageBar(node: ReactNode, slot: Slot = 'listening', rail: ReactNode = null): void {
  // One review replaces another: the new screen's bar is up before the old
  // screen is gone, and what the old one takes back is only its own.
  const [me] = useState(() => ({}));
  useEffect(() => {
    if (node != null) put(slot, me, node, rail);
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

const shownRail = (): ReactNode => (slots.listening.bar == null ? slots.playing.rail : slots.listening.rail);

/** What the pill covers at the foot of the page, for what scrolls it: 0 with no pill. */
export function usePillRoom(noStrip: boolean, railFits = false): number {
  const up = useBar() != null;
  const upright = useRail() != null && railFits;
  return up && noStrip && !upright ? PILL_ROOM : 0;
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
export function useRail(): ReactNode {
  return useSyncExternalStore(subscribe, shownRail, shownRail);
}

type Look = { chrome: ToneChrome; dark: boolean };
/** On the pill the words are left out while they only say that all is well. */
type Drawn = Look & { small: boolean; rail?: boolean };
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
  return (
    <View style={styles.strip}>
      <View
        pointerEvents={up ? 'none' : 'auto'}
        accessibilityElementsHidden={up != null}
        importantForAccessibility={up ? 'no-hide-descendants' : 'auto'}
        aria-hidden={up != null}
        style={up ? styles.unseen : null}>
        {children}
      </View>
      {up ? (
        <LookContext.Provider value={{ ...look, small: false }}>
          <View testID="page-bar-strip" style={[StyleSheet.absoluteFill, styles.row, styles.inStrip]}>
            <View style={[styles.row, styles.barInStrip, { direction: rtl ? 'rtl' : 'ltr' }]}>{up}</View>
            {trailing}
          </View>
        </LookContext.Provider>
      ) : null}
    </View>
  );
}

/** Where there is no strip: over the foot of the page, which does not move for it. */
export function PageBarPill({ railFits = false, ...look }: Look & { railFits?: boolean }) {
  const up = useBar();
  const upright = useRail() != null && railFits;
  if (!up || upright) return null;
  return (
    <LookContext.Provider value={{ ...look, small: true }}>
      <View pointerEvents="box-none" style={styles.pillWrap}>
        <View testID="page-bar-pill" style={[styles.row, styles.pill, { backgroundColor: look.chrome.card, borderColor: look.chrome.muted }]}>
          {up}
        </View>
      </View>
    </LookContext.Provider>
  );
}

/** Upright in the page's right margin, at `top` and `right` (landscapeTurnButtons.ts). */
export function PageBarRail({ top, right, ...look }: Look & { top: number; right: number }) {
  const up = useRail();
  if (!up) return null;
  return (
    <LookContext.Provider value={{ ...look, small: true, rail: true }}>
      <View
        testID="page-bar-rail"
        style={[
          styles.rail,
          { top, right, backgroundColor: look.chrome.card, borderColor: look.chrome.muted }, // rtl-safe: the right margin in every language, as asked
        ]}>
        {up}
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
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} // rtl-safe: the same on both sides
      onPress={props.onPress}
      onPressIn={props.onPressIn}
      onPressOut={props.onPressOut}
      style={({ pressed }) => [
        styles.button,
        props.word != null ? styles.wordButton : styles.markButton,
        rail && styles.railButton,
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

const styles = StyleSheet.create({
  // As the slider's own wrap: the pager above is the one with room to give.
  strip: { flexShrink: 0 },
  unseen: { opacity: 0 },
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
  rail: {
    position: 'absolute',
    width: RAIL_W,
    height: RAIL_H,
    alignItems: 'center',
    justifyContent: 'center',
    gap: RAIL_GAP,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  railButton: { height: RAIL_BUTTON_H, borderRadius: RADIUS.full },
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
