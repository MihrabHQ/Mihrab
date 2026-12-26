import { useTilawahView } from '../screens/home/tilawah/tilawahView';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLayoutRtl } from '../i18n/useLayoutRtl';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { linearDown, withAlpha } from '../screens/home/skyPaint';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useAppPalette } from '../hooks/useAppPalette';
import { useAppearanceSliceOrNull } from '../context/PrayerSettingsContext';
import { MINIMAL_TAB_BAR_HEIGHT, useTabBarBottom } from './tabBarInset';
import { useTabBarHidden } from './tabBarVisibility';
import { scrimColor } from './TabBarScrim';
import { BREAKPOINT_REGULAR, HOME_DASHBOARD_MIN_WIDTH, HOME_ROOMY_MIN_HEIGHT } from '../responsive/breakpoints';
import { hapticScrubStart, hapticScrubTick } from '../polish/haptics';
import {
  PAGER_TRANSITION_MS,
  engagePagerFor,
  pagerEngaged,
  pagerHeldByFinger,
  pagerPosition,
  setPagerEngaged,
  settlePagerBase,
  notePagerIndex,
  pagerRowIndex,
  turnPagerTo,
} from './minimalPager';
import { useKeepLatest } from '../hooks/useLatest';
import { useConst } from '../hooks/useConst';
import { sure } from '../utils/sure';

/**
 * The tab bar under Minimal (settings.minimalUi): a row of dots, one a
 * tab, the current one lit — the page indicator of a pager, which is
 * what the tabs are under Minimal: a swipe across the page turns to the
 * next one (`MinimalSwipe`), and a dot is the way to any of them at
 * once. Laid over the page rather than in flow, so Today's sky runs
 * under it; the pages keep clear of it by `useTabBarInset`.
 *
 * While a page is turning — under a finger, or sliding after a tap on a
 * dot — each dot shows its tab's icon instead, the current one a little
 * larger, and the lit one moves with the page: half way across, the two
 * icons are half lit each. As the turn settles the icons go back to
 * dots.
 *
 * A finger HELD on a dot and slid along the row is the full bar's
 * hold-and-slide, on dots: the icons come up, the one under the finger
 * lights in the full bar's colour with a tick for each tab crossed, and
 * the page stays where it is — the tab under the finger is opened when
 * the finger lifts, not before.
 *
 * Or, with Settings → Appearance → "Icons instead of dots"
 * (`minimalTabIcons`), the icons stay up all the time and the dots
 * are never drawn: the same row, the current one lit and a little larger,
 * lighting the next as a page turns.
 *
 * No labels: six words along the foot were the one line of chrome
 * Minimal still had, and a dot says "there are six pages and this is the
 * second" with none of them. Each dot still answers to a screen reader
 * with the tab's name.
 */
const DOT = 6;
const ICON = 22;
/** A tab's width. The row is MINIMAL_TAB_BAR_HEIGHT high, a thumb's own size (issue #178). */
const HIT = 60;
const FADE_REACH = 20;
/** The icon under a held finger: the current tab's size. */
const HOVER_SCALE = 1.2;
/** HIT, or an equal share of a window too narrow for that (split screen). */
const hitWidth = (width: number, count: number) => Math.min(HIT, width / Math.max(1, count));

/**
 * A tab's icon, drawn as a component of its own.
 *
 * The icons call hooks (`useTabHoverTint`). Called as a plain function
 * inside the bar, those hooks were the BAR's — and when a pushed screen
 * hides the bar it returns before the dots, so the bar rendered six fewer
 * hooks than the time before and React threw ("Rendered fewer hooks than
 * expected"): the app closed on opening a dua.
 */
function TabIcon({
  render,
  ...props
}: {
  render: (p: { color: string; size: number; focused: boolean }) => ReactNode;
  color: string;
  size: number;
  focused: boolean;
}) {
  return <>{render(props)}</>;
}

export function MinimalTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { palette } = useAppPalette();
  const bottom = useTabBarBottom();
  const hidden = useTabBarHidden();
  const { width, height } = useWindowDimensions();
  /**
   * Where the page is, as a fraction of a tab: the tab the navigator is
   * on, slid to on a change over the navigator's own time, plus how far
   * the finger has it — so under a finger it runs ahead to the next tab,
   * and on a release that turns the two parts cross over without a jump.
   */
  // Set before anything below is drawn, not in an effect: the dots and the
  // pages build their native nodes from the value as it stands when they
  // attach, and the children attach before this bar's effects run. Turned
  // on from Settings, the dots were built from the 0 the value starts at
  // and stayed on Today's dot over the Settings page.
  // As a made-once value's initialiser: it runs in the first render, where
  // the assignment to a ref it replaces ran, and the React Compiler can
  // follow it (a ref read and written while rendering kept it out).
  useConst(() => {
    settlePagerBase(state.index, false);
    return null;
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    settlePagerBase(state.index);
    // A change no finger made — a tap on a dot, a door on Today into
    // the Log, a notification, the back button: the icons show for the
    // slide and every page is in reach for it, so the page left and the
    // ones between stay drawn as the row slides by. A finger's turn (a
    // swipe, the hold) already holds the engagement itself.
    // A swipe's turn, told as its slide landed, is not one: every page
    // laid out for it then would be work for nothing.
    const swiped = notePagerIndex(state.index);
    if (!swiped && !pagerHeldByFinger()) engagePagerFor(PAGER_TRANSITION_MS + 60);
  }, [state.index]);
  // The app's direction, not the device's (minimalPager.ts): the dots run
  // right to left under an Arabic app on an English phone too.
  const rtl = useLayoutRtl();
  // The one position the pages read too (minimalPager.ts): built for
  // the row, not for the tab, so a turn rebuilds nothing.
  const position = useMemo(
    () => pagerPosition(width, state.routes.length, rtl),
    [width, state.routes.length, rtl],
  );
  // The hold-and-slide. Read in the gesture's callbacks without
  // rebuilding the gesture on every tab change.
  const live = useRef({ index: state.index, count: state.routes.length, width, rtl });
  useKeepLatest(live, { index: state.index, count: state.routes.length, width, rtl });
  const lastSlot = useRef(state.index);
  // Whether this hold ever began: a tap on a dot is a pan that fails
  // before its long press, and still finalizes — with nothing to let go.
  const holding = useRef(false);
  const slotAt = (x: number) => {
    const { count, width: w } = live.current;
    const hit = hitWidth(w, count);
    const start = (w - count * hit) / 2;
    let fromLeft = (x - start) / hit - 0.5;
    if (live.current.rtl) fromLeft = count - 1 - fromLeft;
    return Math.max(0, Math.min(count - 1, fromLeft));
  };
  // The tab under a held finger — lit, and opened on the lift.
  const [hovered, setHovered] = useState<number | null>(null);
  const hold = useMemo(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(160)
        .runOnJS(true)
        .onStart(e => {
          holding.current = true;
          // With reach: a hold can lift on any tab, so every page is laid
          // out by then. The page itself does not move under the hold.
          setPagerEngaged(true, true);
          lastSlot.current = Math.round(slotAt(e.x));
          setHovered(lastSlot.current);
          hapticScrubStart();
        })
        .onUpdate(e => {
          const slot = Math.round(slotAt(e.x));
          if (slot === lastSlot.current) return;
          lastSlot.current = slot;
          setHovered(slot);
          // The full bar's tick (TabBarButton), one a tab crossed.
          hapticScrubTick(false);
        })
        .onEnd((e, success) => {
          if (!success) return; // onFinalize lets go.
          const target = Math.round(slotAt(e.x));
          const route = state.routes[target];
          holding.current = false;
          setHovered(null);
          const at = pagerRowIndex(live.current.index);
          if (route && target !== at) {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            // As a tap on that dot: the row slides, and the navigator
            // hears when it has landed (minimalPager.ts, `turnPagerTo`).
            if (!event.defaultPrevented) turnPagerTo(target, at, () => navigation.navigate(route.name, route.params));
          }
          setPagerEngaged(false, true);
        })
        .onFinalize((_e, success) => {
          if (success || !holding.current) return;
          holding.current = false;
          setHovered(null);
          setPagerEngaged(false, true);
        }),
    [navigation, state.routes],
  );
  // Icons kept up: as if a turn never settled — no dots, the icons always.
  // Outside the provider (tests drawing the bar alone), the shipped default.
  const iconsAlways = useAppearanceSliceOrNull()?.minimalTabIcons ?? true;
  const shown = useMemo(() => (iconsAlways ? new Animated.Value(1) : pagerEngaged), [iconsAlways]);
  const dotsOpacity = useMemo(
    () => shown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    [shown],
  );

  // Each dot's animated nodes, built with the position rather than on
  // every render of the bar: each new node is a detach and re-attach of
  // the native animation graph, and the bar renders at the start of every
  // turn, as the slide begins.
  const routeCount = state.routes.length;
  const dotNodes = useMemo(
    () =>
      Array.from({ length: routeCount }, (_, index) => {
        // How much this tab is the current one: 1 on it, 0 a tab away.
        const near = position.interpolate({
          inputRange: [index - 1, index, index + 1],
          outputRange: [0, 1, 0],
          extrapolate: 'clamp',
        });
        return {
          dotOpacity: Animated.multiply(dotsOpacity, near.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0.9] })),
          iconOpacity: Animated.multiply(shown, near.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] })),
          iconScale: near.interpolate({ inputRange: [0, 1], outputRange: [1, HOVER_SCALE] }),
        };
      }),
    [position, routeCount, dotsOpacity, shown],
  );

  // Turned to its Tilawah side, Today is a list as well (home/tilawah).
  const tilawah = useTilawahView();

  // Under every page but Today a fade of the page's colour, so a list
  // scrolling under the dots does not run through them. Today's sky is
  // the ground the dots were drawn for — but a tablet's Today is the full
  // page (HomeScreen, `isRoomy` and `isDashboard`), with a list at its foot.
  const fullPage = width >= HOME_DASHBOARD_MIN_WIDTH || (width >= BREAKPOINT_REGULAR && height >= HOME_ROOMY_MIN_HEIGHT);
  const onSky = !tilawah && !fullPage;
  // The fade is the other pages' foot, so it comes in and goes with them:
  // from Today it is a page aside, and moves as the next page does. Drawn by
  // the tab on show it came once the slide had landed, which is when the
  // navigator hears of a turn (minimalPager.ts).
  const today = state.routes.findIndex(r => r.name === 'TodayTab');
  const fadeAside = useMemo(
    () => position.interpolate({ inputRange: [today, today + 1], outputRange: [rtl ? -width : width, 0], extrapolate: 'clamp' }),
    [position, today, rtl, width],
  );
  if (hidden) return null;
  const fade = scrimColor(palette.bg);
  return (
    <View
      pointerEvents="box-none"
      style={[styles.bar, { height: MINIMAL_TAB_BAR_HEIGHT + bottom, paddingBottom: bottom }]}
      accessibilityRole="tablist">
      {fade ? (
        <Animated.View
          // One that moves and one that does not are two views: a native
          // value does not let go of a view it has moved.
          key={onSky ? 'aside' : 'still'}
          testID="minimal-tab-fade"
          pointerEvents="none"
          style={[
            styles.fade,
            onSky ? { transform: [{ translateX: fadeAside }] } : null,
            {
              height: MINIMAL_TAB_BAR_HEIGHT + bottom + FADE_REACH,
              backgroundImage: linearDown([
                [withAlpha(fade, 0), 0],
                // Full by the icons' top edge: no line of a list runs through them.
                [withAlpha(fade, 0.92), (FADE_REACH + (MINIMAL_TAB_BAR_HEIGHT - ICON) / 2) / (MINIMAL_TAB_BAR_HEIGHT + bottom + FADE_REACH)],
                [fade, 1],
              ]),
            },
          ]}
        />
      ) : null}
      <GestureDetector gesture={hold}>
      <View style={styles.row} collapsable={false}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = sure(descriptors[route.key], `the options of ${route.name}`);
        const label =
          typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : options.title ?? route.name;
        const nodes = sure(dotNodes[index], 'a dot for each tab');
        const Icon = options.tabBarIcon;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            testID={options.tabBarButtonTestID}
            hitSlop={6}
            onPress={() => {
              // The tab the row is on or going to — a turn still sliding
              // counts as made, so a second tap on it starts nothing.
              const at = pagerRowIndex(state.index);
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (at === index || event.defaultPrevented) return;
              // The row slides first and the navigator hears when it has
              // landed — the stutter of a tap on the page beside this one
              // was the navigator's render under the slide
              // (minimalPager.ts, `turnPagerTo`).
              turnPagerTo(index, at, () => navigation.navigate(route.name, route.params));
            }}
            style={[styles.hit, { width: hitWidth(width, routeCount) }]}>
            <Animated.View
              style={[
                styles.dot,
                {
                  backgroundColor: palette.textSolid,
                  opacity: nodes.dotOpacity,
                },
              ]}
            />
            {Icon ? (
              // The plain view is the hover's: a native-driven opacity does
              // not yield to a style set from here, so under a held finger
              // the turning icon is put out of sight and a whole one drawn.
              <View style={[styles.icon, hovered === index ? styles.unseen : null]}>
                <Animated.View
                  style={{
                    opacity: nodes.iconOpacity,
                    transform: [{ scale: nodes.iconScale }],
                  }}>
                  <TabIcon render={Icon} color={String(palette.textSolid)} size={ICON} focused={focused} />
                </Animated.View>
              </View>
            ) : null}
            {Icon && hovered === index ? (
              // Under a held finger: lit whole and at the current tab's
              // size, whatever tab the page is on.
              <View style={[styles.icon, styles.hovered]}>
                <TabIcon render={Icon} color={String(palette.textSolid)} size={ICON} focused={focused} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
      </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // The dots' row, the width of the window, so a held finger's place in it
  // is its place along the window (`slotAt`).
  row: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  // A dot is six points; the thing under the thumb is forty-four high.
  hit: { height: MINIMAL_TAB_BAR_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  // Over the dot, in the same spot: one or the other shows.
  icon: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  unseen: { opacity: 0 },
  hovered: { transform: [{ scale: HOVER_SCALE }] },
});
