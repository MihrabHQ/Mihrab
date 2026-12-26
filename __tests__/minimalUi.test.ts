/**
 * Minimal (settings.minimalUi): one thing per screen, dots for a bar,
 * and a swipe across a page that turns to the next — so nothing else on
 * a page may turn sideways under it.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { todayCardSource } from './fixtures/todayCardSource';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');
const tabs = read('src/navigation/MainTabs.tsx');
const bar = read('src/navigation/MinimalTabBar.tsx');
const swipe = read('src/navigation/MinimalSwipe.tsx');
const inset = read('src/navigation/tabBarInset.ts');
const home = sourceOf('src/screens/HomeScreen.tsx');
const card = todayCardSource();

describe('the setting', () => {
  it('is off by default and rides the appearance slice', () => {
    expect(read('src/settings/types.ts')).toMatch(/minimalUi: false,/);
    expect(read('src/context/PrayerSettingsContext.tsx')).toContain("| 'minimalUi'");
    expect(read('src/screens/settings/AppearanceCard.tsx')).toContain('updateSettings({ minimalUi: on })');
  });
});

describe('the dots', () => {
  it('stand in for the bar, laid over the page, and the pages keep clear of them', () => {
    expect(tabs).toContain('<MinimalTabBar {...props} />');
    expect(bar).toMatch(/bar: \{\s*position: 'absolute'/);
    expect(inset).toContain('if (useMinimalUi()) return MINIMAL_TAB_BAR_HEIGHT + bottom;');
  });

  it('are pressable, one a tab, and say their name to a screen reader', () => {
    expect(bar).toContain('accessibilityRole="tab"');
    expect(bar).toContain('accessibilityState={{ selected: focused }}');
    expect(bar).toContain("navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })");
    expect(bar).toContain('if (at === index || event.defaultPrevented) return;');
    // The row slides first; the navigator hears when it lands (turnPagerTo).
    expect(bar).toContain('turnPagerTo(index, at, () => navigation.navigate(route.name, route.params));');
  });

  it('fade the page under them everywhere but on the sky', () => {
    expect(bar).toContain("state.routes[state.index]?.name === 'TodayTab'");
    expect(bar).toContain('const fade = onSky ? null : scrimColor(palette.bg)');
  });
});

describe('the swipe', () => {
  it('wraps every tab’s page, follows the finger early, and lets a list scroll', () => {
    expect(tabs).toContain('<MinimalSwipe enabled={minimal} routeKey={route.key}>');
    // The status-bar band and the card over it ride inside it, with the page.
    expect(tabs).toMatch(/<MinimalSwipe[^>]*>\s*\{children\}[\s\S]*?<StatusBarBand[\s\S]*?<TopActivity[\s\S]*?<\/MinimalSwipe>/);
    // Early, so a row under the finger lets go of its press; a drag down
    // a list fails first.
    expect(swipe).toContain('activeOffsetX={[-8, 8]}');
    expect(swipe).toContain('failOffsetY={[-12, 12]}');
    // The finger into the drag with no JS in between; JS hears the lift.
    expect(swipe).toContain("Animated.event([{ nativeEvent: { translationX: pagerDragRaw } }], { useNativeDriver: true })");
    expect(swipe).toContain('onGestureEvent={onGestureEvent}');
    expect(swipe).toContain('if (oldState !== State.ACTIVE) return;');
    // The app's direction (useLayoutRtl), not the device's I18nManager.
    expect(swipe).toContain('if (live.current.rtl) step = -step;');
    expect(swipe).not.toContain('I18nManager');
    expect(swipe).toContain('transform: [{ translateX: offset }]');
  });

  it('stands the pages side by side, placed by the one position the dots read', () => {
    const pager = read('src/navigation/minimalPager.ts');
    // The navigator moves nothing; every page is kept and drawn.
    // The scene stays where the navigator stacks it and must not be
    // painted, or the last tab's paper would lie over every page.
    expect(tabs).toContain("sceneStyle: { backgroundColor: 'transparent' },");
    expect(tabs).toContain('sceneStyleInterpolator: () => ({ sceneStyle: {} }),');
    expect(tabs).toContain('lazy: false,');
    expect(tabs).toContain('detachInactiveScreens={!minimal}');
    // …and drawn: react-native-screens hides a page not on show, so the
    // tab navigator's screens are plain views under Minimal — and not at
    // the navigator's zIndex -1, which on Android drew them behind the
    // container's ground.
    expect(tabs).toContain('<MinimalScreens enabled={minimal}>');
    const screens = read('src/navigation/MinimalScreens.tsx');
    // The provider is always there — the library's own screen on the
    // full page — so the navigator keeps its place in the tree across
    // the turn of the switch.
    expect(screens).toContain('<ScreenContext.Provider value={(enabled ? PlainScreen : InnerScreen) as never}>');
    expect(screens).not.toContain('if (!enabled) return <>{children}</>;');
    // A page not on show is drawn, a width aside, but not read.
    expect(screens).toContain("importantForAccessibility={inactive ? 'no-hide-descendants' : 'auto'}");
    expect(screens).toContain('level: { zIndex: 0 }');
    // Each page as many widths aside as it is tabs from the position…
    expect(swipe).toContain('Animated.subtract(myIndex, pagerPosition(width, count, rtl))');
    expect(swipe).toContain('rtl ? -width : width,');
    // …which is the settled tab, the drag as a fraction, and the hold —
    // summed, and only then given a little past either end of the row.
    // Shaped on the drag by the current tab's neighbours, it was rebuilt
    // the moment a turn was navigated, with the finger's translation
    // still in the drag: a turn onto an end tab recoiled a quarter of a
    // width before sliding on. The sum is the same number for every
    // reader whichever tab is current, and nothing is rebuilt on a turn.
    expect(pager).toContain('const summed = Animated.add(Animated.add(pagerBase, pagerDragInTabs(width, rtl)), pagerHold);');
    expect(pager).toMatch(
      /inputRange: \[-1, 0, last, last \+ 1\],\s*outputRange: \[-EDGE_GIVE, 0, last, last \+ EDGE_GIVE\],\s*extrapolate: 'clamp',/,
    );
    expect(pager).not.toContain('pagerEdges');
    expect(swipe).toContain('[myIndex, count, width, rtl],');
    expect(bar).toContain('[width, state.routes.length, rtl],');
    // On a turn the settled tab slides while the drag runs back: no jump.
    // The navigator is told when the slide lands (minimalPagerTurn.test.ts
    // holds why, and what keeps the second swipe): the position is one node
    // whichever tab is current, and the reach follows a slide behind.
    expect(swipe).toMatch(/const ms = releaseDuration\(w - Math\.abs\(translationX\), velocityX\);\s*settlePagerBase\(i \+ step, true, ms\);\s*holdPendingTurn\(i \+ step, \(\) => navigation\.navigate\(next\.name as never\)\);\s*settlePagerDrag\(done, ms\);/);
    expect(swipe).toContain('const t = setTimeout(() => setReachIndex(index), PAGER_TRANSITION_MS + 80);');
    expect(swipe).toContain('const distance = Math.abs(myIndex - reachIndex);');
    // A finger down before the reach has caught up brings it in at once.
    expect(swipe).toMatch(/setFingerOnRow\(true\);[\s\S]{0,120}wantPagerReachNow\(\);/);
  });

  it('is built once the settings are read, in the shape chosen, not rebuilt from the full page', () => {
    expect(tabs).toContain('const hydrated = useSettingsHydrated();');
    expect(tabs).toContain("if (!hydrated) return <View style={[styles.unhydrated, { backgroundColor: palette.bg }]} />;");
    expect(read('src/navigation/tabBarInset.ts')).toContain('return useAppearanceSettings().hydrated;');
  });

  it('keeps only the pages in reach laid out, and mounts the rest as the warm-up comes to them', () => {
    // The page on show alone until its first paint and launch run are over.
    // A swipe brings in only the neighbours; a turn from the dots, every page
    // — laying out all of them as a finger starts to swipe stalled the swipe.
    expect(swipe).toContain('const inReach = reachAll || myIndex === index || distance <= (settled || engaged ? 1 : 0);');
    // The hold asks for every page; a tap on a dot gets them from the bar's
    // tab-change effect (`engagePagerFor`).
    expect(read('src/navigation/MinimalTabBar.tsx').match(/setPagerEngaged\(true, true\)/g)).toHaveLength(1);
    expect(read('src/navigation/MinimalTabBar.tsx')).toContain('if (!swiped && !pagerHeldByFinger()) engagePagerFor(PAGER_TRANSITION_MS + 60);');
    expect(swipe).toMatch(/void afterRun\(\)\.then\(\(\) => \{\s*if \(cancelled\) return;\s*setSettled\(true\);\s*startPagerWarmup\(\);/);
    expect(read('src/navigation/minimalPager.ts')).toContain('let warmth = 0;');
    // Out of reach is out of layout. Measured on a 120 Hz phone: with all
    // six pages laid out every frame of a swipe took 10 ms and frames were
    // missed; with three, 6 ms and none (the note in MinimalSwipe).
    expect(swipe).toContain('inReach ? null : styles.away');
    expect(swipe).toContain("away: { display: 'none' },");
    expect(swipe).not.toContain('renderToHardwareTextureAndroid');
    expect(swipe).toContain('{mounted ? children : null}');
    expect(swipe).toContain('if (enabled && !mounted && (inReach || distance <= warmth)) setMounted(true);');
    const pager = read('src/navigation/minimalPager.ts');
    expect(pager).toContain('const WARM_AFTER_MS = 2500;');
    expect(pager).toContain('const WARM_MAX = 5;');
  });

  it("never takes the swipe's own view out of the tree, so iOS keeps each page's swipe on its page", () => {
    // The handler's view always carries the offset and never `away`; the
    // page inside it is what leaves the tree out of reach.
    expect(swipe).toContain(
      '<Animated.View style={[styles.fill, { transform: [{ translateX: offset }] }]} collapsable={false}>',
    );
    expect(swipe).toMatch(
      /<Animated\.View style=\{\[styles\.fill, \{ transform[^\n]*\n\s*<View style=\{\[styles\.fill, inReach \? null : styles\.away\]\} collapsable=\{false\}>/,
    );
  });

  it('places the pages on the tab on show before the dots and pages attach', () => {
    // Turned on from Settings, the dots were built from 0 and lit Today's.
    // In the first render, before the children attach: as a made-once value's
    // initialiser, which runs there (and which the React Compiler can follow).
    expect(bar).toMatch(/useConst\(\(\) => \{\s*settlePagerBase\(state\.index, false\);\s*return null;\s*\}\);/);
    expect(bar).not.toContain('settlePagerBase(state.index, !first.current);');
  });

  it('a finger held on the dots lights the tab under it, ticks, and opens it on the lift — not before', () => {
    expect(bar).toContain('.activateAfterLongPress(160)');
    expect(bar).toContain('const target = Math.round(slotAt(e.x));');
    expect(bar).toContain('if (live.current.rtl) fromLeft = count - 1 - fromLeft;');
    expect(bar).toContain('() => pagerPosition(width, state.routes.length, rtl),');
    // The page does not move under the hold: nothing drives the pager's
    // offset from the finger, and the turn is made in onEnd alone.
    expect(bar).not.toContain('pagerHold');
    const [, start = '', update = '', end = ''] =
      /\.onStart\(([\s\S]*?)\.onUpdate\(([\s\S]*?)\.onEnd\(([\s\S]*?)\.onFinalize\(/.exec(bar) ?? [];
    expect(start).toContain('hapticScrubStart();');
    expect(start).not.toMatch(/turnPagerTo|navigate/);
    // The full bar's tick, once a tab crossed and not on every move.
    expect(update).toMatch(/if \(slot === lastSlot\.current\) return;[\s\S]*setHovered\(slot\);[\s\S]*hapticScrubTick\(false\);/);
    expect(update).not.toMatch(/turnPagerTo|navigate|settlePagerBase/);
    expect(end).toContain('turnPagerTo(target, at, () => navigation.navigate(route.name, route.params));');
    // Lit whole, at the current tab's size, in the colour the full bar's hover uses.
    // A whole icon of its own: a native-driven opacity does not yield to a style set from the bar.
    expect(bar).toContain('<View style={[styles.icon, hovered === index ? styles.unseen : null]}>');
    expect(bar).toMatch(/\{Icon && hovered === index \? \([\s\S]*?<View style=\{\[styles\.icon, styles\.hovered\]\}>\s*<TabIcon render=\{Icon\} color=\{String\(palette\.textSolid\)\}/);
    expect(bar).toContain('hovered: { transform: [{ scale: HOVER_SCALE }] },');
    expect(readFileSync(path.join(__dirname, '..', 'src', 'navigation', 'MainTabs.tsx'), 'utf8')).toContain('setHoverTint(palette.textSolid);');
  });

  it('gives each tab a thumb’s room, and no more than its share of a narrow window (issue #178)', () => {
    expect(Number(/MINIMAL_TAB_BAR_HEIGHT = (\d+)/.exec(inset)?.[1])).toBeGreaterThanOrEqual(44);
    expect(Number(/const HIT = (\d+)/.exec(bar)?.[1])).toBeGreaterThanOrEqual(44);
    expect(Number(/const ICON = (\d+)/.exec(bar)?.[1])).toBeGreaterThanOrEqual(22);
    // What is drawn and what a held finger reads are one width.
    expect(bar.match(/hitWidth\(w(idth)?, (count|routeCount)\)/g)).toHaveLength(2);
  });

  it('shows the icons while a page turns, the current one larger, and dots at rest', () => {
    expect(bar).toContain('outputRange: [1, HOVER_SCALE]');
    // Built with the position, not on every render of the bar.
    expect(bar).toContain('[position, routeCount, dotsOpacity, shown],');
    // The turn's engagement, or always (Icons instead of dots).
    expect(bar).toContain('iconsAlways ? new Animated.Value(1) : pagerEngaged');
    expect(bar).toMatch(/shown\.interpolate\(\{ inputRange: \[0, 1\], outputRange: \[1, 0\] \}\)/);
    // A component of its own, so the icon's hooks are not the bar's
    // (minimalTabBarHidden.test.tsx).
    expect(bar).toContain('<TabIcon render={Icon} color={String(palette.textSolid)} size={ICON} focused={focused} />');
  });

  it('lets the Log’s graphs keep their sideways scroll', () => {
    const keeps = read('src/navigation/KeepsSideways.tsx');
    expect(keeps).toContain('<NativeViewGestureHandler ref={ref} disallowInterruption shouldCancelWhenOutside={false}>');
    expect(keeps).toContain('usePagerBlocker(ref);');
    expect(swipe).toContain('waitFor={blockers as never}');
    expect(read('src/practice/PracticeStrip.tsx')).toContain('<KeepsSideways>');
  });

  it('is the only sideways gesture under Minimal', () => {
    // The Quran's three lists and the Log's days used to page sideways.
    expect(sourceOf('src/screens/QuranScreen.tsx')).toContain('scrollEnabled={!searching && !minimal}');
    expect(sourceOf('src/screens/LogScreen.tsx')).toMatch(/!minimalRef\.current && Math\.abs\(g\.dx\) > 14/);
    // The day pager on Today is not drawn at all.
  });
});

describe('the minimal Today', () => {
  it('opens the day’s times on a drag up — not a tap — and keeps the heart', () => {
    expect(card).toMatch(/<PanGestureHandler\s+enabled=\{minimal\}\s+activeOffsetY=\{-14\}\s+failOffsetX=\{\[-18, 18\]\}/);
    // A tap on the page opens nothing; a screen reader activates it instead.
    expect(card).not.toContain('onPress: onOpenTimes,');
    // Animated, for the handler's native event (a plain View crashes on it).
    expect(card).toContain('const HeroWrap = Animated.View;');
    expect(card).toContain("if (e.nativeEvent.actionName === 'activate') onOpenTimes();");
    // The cog is on both faces: Settings is no longer a tab (settingsGear.test.tsx has where).
    expect(card).toContain("topRow={fullBleed ? (minimal ? { renderHelp, renderSettings } : { renderLocation, renderHelp, renderSettings }) : undefined}");
    expect(card).toContain('<TodayTimesSheet');
  });

  it('brings the sheet up on its own spring, and the page recedes under a veil that spares the sky', () => {
    const sheet = read('src/screens/home/TodayTimesSheet.tsx');
    const minimalSheet = read('src/screens/home/MinimalSheet.tsx');
    // Drawn by hand, not the platform's slide: one value drives the
    // sheet's rise and the page's retreat.
    expect(sheet).toContain('<MinimalSheet visible={visible} onClose={onClose} progress={progress}');
    expect(minimalSheet).toContain('animationType="none"');
    expect(minimalSheet).toContain('onShow={rise}');
    expect(minimalSheet).toContain('Animated.spring(progress, { toValue: 1, ...MINIMAL_SHEET_OPEN, useNativeDriver: true })');
    // The veil is a gradient — light over the sky, deep by the sheet —
    // not one flat plane of black.
    expect(minimalSheet).toContain('[`rgba(0, 0, 0, ${VEIL_TOP})`, 0],');
    expect(minimalSheet).toContain('[`rgba(0, 0, 0, ${VEIL_FOOT})`, 1],');
    expect(minimalSheet).toMatch(/const VEIL_TOP = 0\.\d+;\nconst VEIL_FOOT = 0\.\d+;/);
    // A drag down on the sheet follows the finger and lets go past a threshold.
    expect(minimalSheet).toContain('if (translationY > DISMISS_DISTANCE || velocityY > DISMISS_VELOCITY)');
    // One handler for the sheet's life, not one a render (it renders every second).
    expect(minimalSheet).toMatch(/const onDragState = useMemo\(/);
    expect(minimalSheet).toContain('[dragRaw, progress],');
    // The page: scaled back by the same value, driven early by a drag up
    // on it, and spared under Reduce Motion.
    expect(card).toMatch(
      /const recess = useMemo\(\s*\(\) => \(minimal \? \{ transform: pageRecess\(Animated\.add\(sheetProgress, pulled\), reduceMotion\) \} : null\),\s*\[minimal, sheetProgress, pulled, reduceMotion\],\s*\);/,
    );
    // The pull is handed to the rise at the lift, the same share of the way.
    expect(card).toMatch(
      /sheetProgress\.setValue\(\s*reduceMotion \? 0 : Math\.min\(SWIPE_UP_PULL, Math\.max\(0, -translationY \/ SWIPE_UP_REACH\)\),\s*\);\s*pullRaw\.setValue\(0\);\s*onOpenTimes\(\);/,
    );
    expect(card).toContain('progress={sheetProgress}');
    // The FOREGROUND recedes, not the page: the sky stays out to every edge.
    expect(card).toContain('recess={recess}');
    expect(card).toContain('<Fore style={minimal ? [styles.heroFore, recess] : undefined}>');
    expect(minimalSheet).toContain('if (reduceMotion) return [];');
  });

  it('builds the sheet’s rows only while it is open, and keeps the last ones as it closes', () => {
    expect(card).toContain('const liveSheetRows = minimal && timesOpen ? sheetRows(sheetOffset) : null;');
    expect(card).toContain('const sheetRowsShown = liveSheetRows ?? lastSheetRows.current;');
    expect(card).toContain('rows={sheetRowsShown}');
    expect(card).not.toContain('rows={sheetRows(sheetOffset)}');
  });

  it('turns the sheet to other days, opens the month, and logs from it', () => {
    const sheet = read('src/screens/home/TodayTimesSheet.tsx');
    // The full page's day bar in small: a chevron each way, the calendar.
    expect(card).toContain('onPrev={dayAt(sheetOffset - 1) ? () => setSheetOffset(o => o - 1) : undefined}');
    expect(card).toContain('onNext={dayAt(sheetOffset + 1) ? () => setSheetOffset(o => o + 1) : undefined}');
    expect(card).toContain('onMonth={onOpenMonth}');
    expect(sheet).toContain('<MonthGlyph color={muted} />');
    expect(sheet).toContain("t('home.backToToday', 'Back to today')");
    // The check beside each salāh, on today and the days behind, from the
    // same record and the same toggle as the rows.
    expect(card).toContain('const loggable = offset <= 0;');
    expect(card).toContain('onToggle: () => void toggleLog(key, dayTimings, offset),');
    expect(sheet).toContain('<LogCheck');
    // …and the question a passed prayer asks is rendered whatever the page.
    expect(card).toMatch(/\)\}\n\s*\{excusedSheets\}\n\s*\{\/\* The question a tap on a passed prayer opens/);
  });

  it('swipes the sheet’s days as the full page’s table is swiped', () => {
    const sheet = read('src/screens/home/TodayTimesSheet.tsx');
    // Every day the card has, built only while the sheet is open.
    expect(card).toContain('minimal && timesOpen\n      ? pages.map((_, index) => {');
    expect(card).toContain('days={sheetDaysShown}');
    expect(card).toContain('onTurn={setSheetOffset}');
    // A paged list, laid out like the full page's (pagerPosition), whose
    // settle turns the day bar and which follows a chevron.
    expect(sheet).toContain('<DayPager days={days} offset={offset} onTurn={onTurn} rtl={rtl} />');
    expect(sheet).toContain('pagingEnabled');
    expect(sheet).toContain('onMomentumScrollEnd={onSettled}');
    expect(sheet).toContain("import { pagerPosition } from './pagerPosition';");
    expect(sheet).toContain('listRef.current?.scrollToIndex({ index: positionOf(offset), animated: true });');
    // One day under the rise; the rest once the sheet has landed — two
    // weeks of rows built mid-rise were the rise's stutter.
    expect(sheet).not.toContain('initialNumToRender={count}');
    expect(sheet).toContain('initialNumToRender={1}');
    expect(sheet).toContain('windowSize={ready ? 21 : 1}');
    expect(sheet).toMatch(/setTimeout\(\(\) => setReady\(true\), DAYS_AFTER_RISE_MS\)/);
    // The sheet's drag down gives a horizontal move up to the pager.
    expect(read('src/screens/home/MinimalSheet.tsx')).toContain('failOffsetX={[-16, 16]}');
  });

  it('takes the sheet down when Today is no longer the page in front', () => {
    // A Modal is a window of its own on Android: the sheet stayed up over
    // the Month page and the Qibla its own buttons open, and over the tab
    // a swipe turned to under it, and took that page's taps. Focus, not
    // the foreground — the app put away keeps the sheet it had.
    expect(card).toContain('const todayFocused = useIsOnScreen();');
    expect(card).toMatch(/useEffect\(\(\) => \{\s*if \(!todayFocused\) setTimesOpen\(false\);\s*\}, \[todayFocused\]\);/);
  });

  it('runs its sky on under the dots', () => {
    expect(home).toContain('{ paddingBottom: minimal ? 0 : (budgeted ? FOOT_GAP[tier] : SPACING.xl) + tabBarInset }');
    expect(home).toContain('footInset={tabBarInset}');
  });

  it('stands no page aside on the full page', () => {
    // The dots, which settle the position, are not mounted there: a page
    // placed by it would stand a width aside — a blank tab.
    expect(swipe).toContain('if (!enabled) return <View style={styles.fill}>{children}</View>;');
  });

  it('keeps the other tabs as they are', () => {
    for (const f of ['src/screens/TasbihScreen.tsx', 'src/screens/DuasScreen.tsx']) {
      expect(read(f)).not.toContain('minimalUi');
    }
  });
});

describe('the Log, in both modes', () => {
  it('says the way back to today once the day is another', () => {
    const log = sourceOf('src/screens/LogScreen.tsx');
    expect(log).toMatch(/\{isToday \? null : \(\s*<Pressable[\s\S]*?onPress=\{\(\) => setSelected\(today\)\}[\s\S]*?\{t\('log\.backToToday'\)\}/);
  });
});

describe('one answer to "is Minimal on"', () => {
  // Every reader used to ask the raw setting with its own exceptions —
  // the navigator not beside a vertical bar, Today not on the Mac, the
  // inset and the Quran's and the Log's paging with none — and beside
  // the bar they disagreed: dots' worth of foot kept clear of dots that
  // were never drawn, lists that gave up their paging to a swipe that
  // was off, Today the hero alone under the column's tabs.
  it('is asked for AND offered on this device, and every reader asks the one hook', () => {
    expect(read('src/settings/useMinimalOffered.ts')).toContain('return MINIMAL_OFFERED && !vbar;');
    expect(read('src/settings/minimalLook.ts')).toContain('export const MINIMAL_OFFERED = !desktopLayout;');
    expect(inset).toMatch(
      /export function useMinimalUi\(\): boolean \{\s*const offered = useMinimalOffered\(\);\s*const \{ slice \} = useAppearanceSettings\(\);\s*return offered && minimalOn\(slice\);\s*\}/,
    );
    expect(tabs).toContain('const minimal = useMinimalUi();');
    expect(tabs).not.toContain('useMinimalUi() && !vbar');
    expect(home).toContain('const minimalUi = useMinimalUi();');
    expect(home).toContain('const minimal = minimalUi && !isDashboard && !isRoomy && !book;');
    expect(sourceOf('src/screens/QuranScreen.tsx')).toContain('const minimal = useMinimalUi();');
    expect(sourceOf('src/screens/LogScreen.tsx')).toMatch(
      /const minimalUi = useMinimalUi\(\);\s*const minimalRef = useRef\(minimalUi\);\s*minimalRef\.current = minimalUi;/,
    );
    // Nothing else reads the raw setting to decide a face.
    for (const f of ['src/screens/HomeScreen.tsx', 'src/screens/QuranScreen.tsx', 'src/screens/LogScreen.tsx', 'src/navigation/MainTabs.tsx']) {
      const code = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
      expect(code).not.toMatch(/(settings|slice)\.minimalUi/);
    }
  });

  it('offers the day bar’s shortcut only where Minimal is', () => {
    expect(card).toContain('const minimalOffered = useMinimalOffered();');
    expect(card).toContain("{settings.showDataStats && minimalOffered && settings.appearance === 'sky' && !settings.useSystemDynamicTheme ? (");
    expect(card).toContain(") : settings.showDataStats && minimalOffered && settings.appearance === 'sky' && !settings.useSystemDynamicTheme ? (");
  });

  it('settles the colour rules the same way', () => {
    // A `minimalUi` read where Minimal is not offered changes no theme.
    expect(read('src/settings/minimalLook.ts')).toContain(
      'if (!minimalOn(settings) || (!settings.tintedSurfaces && !settings.useSystemDynamicTheme)) return settings;',
    );
    expect(read('src/settings/minimalLook.ts')).toContain('if (!MINIMAL_OFFERED) return next;');
  });
});

describe('the minimal sheet in a right-to-left language', () => {
  it('points its chevrons the way the day goes, as the full page does', () => {
    const sheet = read('src/screens/home/TodayTimesSheet.tsx');
    expect(sheet).toContain("import { isRtlLanguage } from '../../i18n/layoutDirection';");
    expect(sheet).toContain('const rtl = isRtlLanguage(i18n.language);');
    // The day before: on the right in RTL, its chevron pointing right.
    expect(sheet).toMatch(/accessibilityLabel=\{t\('log\.previousDay'[\s\S]*?<Chevron color=\{muted\} back=\{!rtl\} \/>/);
    expect(sheet).toMatch(/accessibilityLabel=\{t\('log\.nextDay'[\s\S]*?<Chevron color=\{muted\} back=\{rtl\} \/>/);
    // The full page's, which these mirror.
    expect(card).toContain('<Chevron back={!rtl} color={palette.mutedSolid} />');
    expect(card).toContain('<Chevron back={rtl} color={palette.mutedSolid} />');
  });
});

describe('an aim and the minimal face', () => {
  it('lets a chosen countdown go when Minimal comes on: the page cannot say it, nor undo it', () => {
    expect(card).toMatch(/useEffect\(\(\) => \{\s*if \(minimal\) \{\s*setChosenKey\(null\);\s*\} else \{\s*setTimesOpen\(false\);\s*sheetProgress\.stopAnimation\(\);\s*sheetProgress\.setValue\(0\);\s*\}\s*\}, \[minimal, sheetProgress\]\);/);
    // Minimal draws no eyebrow (where "· chosen" and its tap live) and its
    // sheet's rows log rather than aim.
    expect(card).not.toMatch(/onToggle: \(\) => aimAt/);
  });
});

describe('under the Track', () => {
  it('draws no rail, and no breath, where the Track draws the day — and the rail is back without coordinates', () => {
    expect(card).toMatch(
      /const railHidden = minimal && heroLook === 'track' && typeof latitude === 'number' && typeof longitude === 'number';/,
    );
    expect(card).toMatch(/const breathing = minimal && !railHidden && /);
    expect(card).toMatch(/\{\(rail \|\| dayRail\) && !railHidden \? \(\s*<UnderBarFade>\s*<View style=\{\[styles\.railWrap, plain && styles\.railWrapBlock\]\}>/);
    // The line under the figures is not the rail's: it stays.
  });
});

describe('the Track takes the room', () => {
  it('brings the horizon to the middle and draws the depth under it, following the sun to the next prayer', () => {
    expect(card).toMatch(/const trackDepth = railHidden && MINIMAL_TRACK_DEPTH;/);
    expect(card).toMatch(/minimal && \(track && railHidden \? styles\.heroSceneAboveTrack : styles\.heroSceneAbove\)/);
    expect(card).toMatch(/railHidden \? styles\.heroSceneBelowTrack : styles\.heroSceneBelow/);
    // The 24 hours that end at the next prayer: now and the ring on one loop.
    expect(card).toMatch(/from: new Date\(Math\.min\(at\.getTime\(\), targetAtMs - 24 \* 3_600_000\)\)/);
    expect(card).toMatch(/trackDepth=\{trackDepth\}/);
  });
});

describe('the night along the floor', () => {
  it('is drawn only while the sun is crossing it', () => {
    const chart = read('src/screens/home/HeroTrack.tsx');
    expect(chart).toMatch(/const night = track\.deep != null \? track\.night : null;/);
    // The faint night along the floor only with the depth: without it the
    // floor is the horizon, and only the stretch still to go is drawn on it.
    expect(chart).toMatch(/const floorLine = night && depth \?/);
    expect(chart).toMatch(/\{drawn\.floorLine \? \(/);
  });
});

describe('the midnight sun between Isha and Fajr', () => {
  // The sky's hour is the night's, so the sky draws no sun; the chart
  // still has one, up, and must draw it or have no mark for now.
  it('is drawn in its own light when the sky draws none', () => {
    const chart = read('src/screens/home/HeroTrack.tsx');
    expect(chart).toMatch(/\{!running && at && !at\.under && track\.kind === 'sun' \? \(/);
    expect(chart).toMatch(/fill=\{tintedBy\(SUN_SURFACE, at\.altitude\)\}/);
  });
});

describe("the sheet's foot", () => {
  it('holds the place, the source (label over provider, small) and the Qibla on one row', () => {
    const sheet = read('src/screens/home/TodayTimesSheet.tsx');
    const foot = sheet.slice(sheet.indexOf('<View style={styles.foot}>'));
    const at = (s: string) => foot.indexOf(s);
    expect(at('styles.footStart')).toBeGreaterThan(-1);
    expect(at('styles.sourceBox')).toBeGreaterThan(at('styles.footStart'));
    expect(at('styles.footEnd')).toBeGreaterThan(at('styles.sourceBox'));
    expect(foot).toMatch(/\{t\('provider\.timesSource'\)\}\s*<\/Text>\s*<Text[\s\S]*?\{source\}/);
    expect(sheet).toMatch(/source: \{ fontSize: TYPE\.caption\.fontSize/);
  });
});

describe('icons instead of dots', () => {
  it('is a setting, on by default, offered under Minimal only, that keeps the icons up', () => {
    expect(read('src/settings/types.ts')).toMatch(/minimalTabIcons: true,/);
    expect(read('src/settings/storage.ts')).toMatch(/if \(typeof merged\.minimalTabIcons !== 'boolean'\) \{\s*merged\.minimalTabIcons = true;/);
    const card = read('src/screens/settings/AppearanceCard.tsx');
    expect(card).toMatch(/\{minimalActive \? \(\s*<SettingsToggleRow\s*testID="appearance-minimalTabIcons"/);
    expect(bar).toContain('const iconsAlways = useAppearanceSliceOrNull()?.minimalTabIcons ?? true;');
    expect(bar).toContain('iconsAlways ? new Animated.Value(1) : pagerEngaged');
    expect(bar).toContain('iconOpacity: Animated.multiply(shown,');
  });
});

describe('nothing under a finger goes through JavaScript', () => {
  // The three drags Minimal has — the pages, the drag up on Today, the
  // drag down on its sheet — are each written by their handler straight
  // into a native value. One that went through JS on every move followed
  // the finger only as fast as that thread answered.
  const files = {
    swipe: read('src/navigation/MinimalSwipe.tsx'),
    card: sourceOf('src/screens/home/TodayCard.tsx'),
    sheet: read('src/screens/home/MinimalSheet.tsx'),
  };

  it('each drag is a native Animated.event', () => {
    expect(files.swipe).toMatch(/Animated\.event\(\[\{ nativeEvent: \{ translationX: pagerDragRaw \} \}\], \{ useNativeDriver: true \}\)/);
    expect(files.card).toMatch(/Animated\.event\(\[\{ nativeEvent: \{ translationY: pullRaw \} \}\], \{ useNativeDriver: true \}\)/);
    expect(files.sheet).toMatch(/Animated\.event\(\[\{ nativeEvent: \{ translationY: dragRaw \} \}\], \{ useNativeDriver: true \}\)/);
  });

  it('none of them is a JS-run gesture', () => {
    for (const src of Object.values(files)) {
      expect(src).not.toMatch(/\.runOnJS\(true\)/);
      expect(src).not.toMatch(/\.onUpdate\(/);
    }
  });

  it('the drag up and the drag down are clamped natively, as they were in JS', () => {
    // Up: none below the page's rest, SWIPE_UP_PULL of the rise at most.
    expect(files.card).toMatch(
      /pullRaw\.interpolate\(\{\s*inputRange: \[-SWIPE_UP_PULL \* SWIPE_UP_REACH, 0\],\s*outputRange: \[SWIPE_UP_PULL, 0\],\s*extrapolate: 'clamp',/,
    );
    // Down: the sheet never rides above where it stands.
    expect(files.sheet).toMatch(
      /dragRaw\.interpolate\(\{ inputRange: \[0, 1\], outputRange: \[0, 1\], extrapolateLeft: 'clamp' \}\)/,
    );
  });
});
