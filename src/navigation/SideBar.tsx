/**
 * The tabs down the side of a wide window, and Settings under them.
 *
 * Along the foot of a 1,920-point window the five stood hundreds of points
 * apart, and the page over them had room to spare at both sides. Here they
 * stand together where a computer's own programs have them. The bar is beside
 * the whole navigator, not one of its tabs, so it stays while a page is pushed
 * over them; a page that is only for reading (the muṣḥaf, a book) has the
 * window to itself.
 */
import { Fragment, memo, useSyncExternalStore, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CommonActions, StackActions, type NavigationContainerRefWithCurrent } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../hooks/useAppPalette';
import { useVerticalBar } from '../native/VerticalBar';
import { isDesktop, isMacCatalyst } from '../responsive/breakpoints';
import { desktopSize } from '../responsive/desktop';
import { SideBarUp, sideBarFor, sideBarWidth, type SideBarKind } from '../responsive/wideLayout';
import { useWindowSize, WindowPart } from '../responsive/windowSize';
import { HadithBooksIcon, MihrabLogoIcon, PenIcon, QuranBookIcon, SearchIcon, SettingsGearIcon, TasbihIcon } from '../theme/icons';
import { RADIUS, SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import { useMinimalUi, useSettingsHydrated } from './tabBarInset';
import { tabUnder } from './linking';
import type { MainTabParamList, RootStackParamList } from './types';

type Tab = keyof MainTabParamList;
type Nav = NavigationContainerRefWithCurrent<RootStackParamList>;

/**
 * The pages worth a line of their own under their tab, where the bar has
 * names and the window has the height: at a desk nobody should have to know
 * that Tilawah is a card on the Qur'an tab.
 */
type Door = { screen: 'MonthTimes' | 'Compass' | 'QuranListen' | 'Hifz' | 'Fasting'; label: 'nav.month' | 'nav.compass' | 'quran.listenTitle' | 'hifz.title' | 'nav.fasting'; testID: string };
const DOORS: Partial<Record<Tab, readonly Door[]>> = {
  TodayTab: [
    { screen: 'MonthTimes', label: 'nav.month', testID: 'side-month' },
    ...(isDesktop ? [] : [{ screen: 'Compass' as const, label: 'nav.compass' as const, testID: 'side-qibla' }]),
  ],
  QuranTab: [
    { screen: 'QuranListen', label: 'quran.listenTitle', testID: 'side-tilawah' },
    { screen: 'Hifz', label: 'hifz.title', testID: 'side-hifz' },
  ],
  LogTab: [{ screen: 'Fasting', label: 'nav.fasting', testID: 'side-fasting' }],
};
/** The bar's height with every door in it, dp: below it, the five tabs alone. */
const DOORS_MIN_HEIGHT = 560;

const TABS = [
  { name: 'TodayTab', label: 'nav.today', Icon: MihrabLogoIcon, testID: 'side-today' },
  { name: 'QuranTab', label: 'nav.quran', Icon: QuranBookIcon, testID: 'side-quran' },
  { name: 'HadithTab', label: 'nav.hadith', Icon: HadithBooksIcon, testID: 'side-hadith' },
  { name: 'DhikrTab', label: 'nav.dhikr', Icon: TasbihIcon, testID: 'side-dhikr' },
  { name: 'LogTab', label: 'log.title', Icon: PenIcon, testID: 'side-log' },
] as const satisfies ReadonlyArray<{ name: Tab; label: string; Icon: typeof PenIcon; testID: string }>;

/** Pages with the window to themselves. */
const ALONE: ReadonlySet<string> = new Set(['QuranSurah', 'LibraryBook', 'Onboarding']);

type Place = { tab: Tab; top: string };
type StateLike = { index?: number; routes: ReadonlyArray<{ name: string; state?: StateLike; params?: object }> };

/** Which tab is under everything, and which page is on top of it. */
export function placeOf(state: StateLike | undefined): Place {
  const routes = state?.routes ?? [];
  const top = routes[state?.index ?? routes.length - 1];
  const home = routes.find(r => r.name === 'Home');
  const tabs = home?.state;
  const named = (tabs ? tabs.routes[tabs.index ?? 0]?.name : undefined) ?? (home?.params as { screen?: string } | undefined)?.screen;
  return { tab: TABS.find(t => t.name === named)?.name ?? 'TodayTab', top: top?.name ?? 'Home' };
}

let place: Place = { tab: 'TodayTab', top: 'Home' };
const heard = new Set<() => void>();
/** The navigation's state, from whoever hears it change (AppNavigationRoot). */
export function noteSideBarPlace(state: unknown): void {
  const next = placeOf(state as StateLike | undefined);
  if (next.tab === place.tab && next.top === place.top) return;
  place = next;
  heard.forEach(fn => fn());
}
const subscribe = (fn: () => void) => {
  heard.add(fn);
  return () => {
    heard.delete(fn);
  };
};
const usePlace = () => useSyncExternalStore(subscribe, () => place);

export function openTab(nav: Nav, name: Tab): void {
  if (!nav.isReady()) return;
  const onTabs = nav.getRootState()?.routes.length === 1;
  nav.dispatch(onTabs ? CommonActions.navigate('Home', { screen: name }) : StackActions.popTo('Home', { screen: name }));
}

/** A tab's own page, over that tab: whatever else was open goes. */
function openDoor(nav: Nav, tab: Tab, screen: Door['screen']): void {
  if (!nav.isReady()) return;
  openTab(nav, tab);
  nav.dispatch(StackActions.push(screen));
}

/** The navigator, with the bar beside it where the window has the width. */
export function BesideSideBar({ nav, children }: { nav: Nav; children: ReactNode }) {
  const { width } = useWindowSize();
  const minimal = useMinimalUi();
  const hydrated = useSettingsHydrated();
  const vbar = useVerticalBar();
  const { top } = usePlace();
  const kind = hydrated && !minimal && !vbar && !ALONE.has(top) ? sideBarFor(width) : null;
  // One tree whatever the width: a navigator that moved in it would start over.
  return (
    <SideBarUp.Provider value={kind != null}>
      <View style={styles.row}>
        {kind ? <SideBar kind={kind} nav={nav} /> : null}
        <View style={styles.rest}>
          <WindowPart width={kind ? width - sideBarWidth(kind) : null}>{children}</WindowPart>
        </View>
      </View>
    </SideBarUp.Provider>
  );
}

const SideBar = memo(function SideBar({ kind, nav }: { kind: SideBarKind; nav: Nav }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const insets = useSafeAreaInsets();
  const { tab, top } = usePlace();
  const inSettings = top.startsWith('Settings') || top === 'Backup';
  const doorsFit = useWindowSize().height - insets.top - insets.bottom >= desktopSize(DOORS_MIN_HEIGHT);
  // The page on show belongs to a tab whichever one it was opened from: a link to Tilawah lit the Log.
  const under = top === 'Home' ? tab : tabUnder(top);
  const item = (key: string, label: string, Icon: typeof PenIcon | null, on: boolean, press: () => void) => {
    const ink = on ? palette.accentSolid : palette.mutedSolid;
    return (
      <Pressable
        key={key}
        testID={key}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        aria-selected={on}
        accessibilityLabel={label}
        onPress={press}
        style={({ pressed }) => [
          styles.item,
          kind === 'icons' && styles.itemIcon,
          !Icon && styles.door,
          on && { backgroundColor: palette.accentBg },
          pressed && styles.pressed,
        ]}>
        {Icon ? <Icon color={ink} size={desktopSize(22)} /> : null}
        {kind === 'names' ? (
          <Text
            numberOfLines={1}
            style={[styles.label, !Icon && styles.doorLabel, { color: on ? palette.accentSolid : Icon ? palette.text : palette.muted }]}>
            {label}
          </Text>
        ) : (
          // The narrow bar says the names too, small, under the icons: five
          // drawings and a cog were a guess on an iPad held upright.
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.under, { color: on ? palette.accentSolid : palette.mutedSolid }]}>
            {label}
          </Text>
        )}
      </Pressable>
    );
  };
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          width: sideBarWidth(kind),
          // Clear of a Mac window's own buttons, which stand over this corner.
          paddingTop: insets.top + (isMacCatalyst ? SPACING.xl * 2 : SPACING.lg),
          paddingBottom: insets.bottom + SPACING.lg,
          backgroundColor: palette.accentSurface,
          borderEndColor: palette.border ?? palette.muted,
        },
      ]}>
      {TABS.map(x => {
        const doors = kind === 'names' && doorsFit ? (DOORS[x.name] ?? []) : [];
        const inDoor = doors.some(d => d.screen === top);
        return (
          <Fragment key={x.name}>
            {item(x.testID, t(x.label), x.Icon, !inSettings && top !== 'Find' && under === x.name && !inDoor, () => openTab(nav, x.name))}
            {doors.map(d => item(d.testID, t(d.label), null, d.screen === top, () => (d.screen === top ? undefined : openDoor(nav, x.name, d.screen))))}
          </Fragment>
        );
      })}
      <View style={styles.rest} />
      {item('side-find', t('placeSearch.search', 'Search'), SearchIcon, top === 'Find', () => {
        if (nav.isReady() && top !== 'Find') nav.dispatch(CommonActions.navigate('Find'));
      })}
      {item('side-settings', t('nav.settings'), SettingsGearIcon, inSettings, () => {
        if (nav.isReady() && !inSettings) nav.dispatch(CommonActions.navigate('Settings'));
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  rest: { flex: 1 },
  bar: { gap: SPACING.xs, paddingHorizontal: SPACING.sm, borderEndWidth: StyleSheet.hairlineWidth },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    height: desktopSize(44),
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
  },
  itemIcon: { flexDirection: 'column', justifyContent: 'center', gap: 3, height: desktopSize(54), paddingHorizontal: 0 },
  under: { fontSize: desktopSize(10.5), fontWeight: '500' },
  // Under the tab's name, not its icon.
  door: { height: desktopSize(34), paddingStart: SPACING.md + desktopSize(22) + SPACING.md },
  doorLabel: { fontSize: desktopSize(TYPE.footnote.fontSize), fontWeight: '400' },
  label: { flexShrink: 1, fontSize: desktopSize(TYPE.callout.fontSize), fontWeight: '500' },
  pressed: { opacity: 0.7 },
});
