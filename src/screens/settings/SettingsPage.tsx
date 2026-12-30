/**
 * The frame every settings subpage sits in.
 *
 * One place for the things all seven get wrong differently otherwise:
 * the scroll container, the width cap on a wide window, the room the tab
 * bar needs at the foot, and the Android hardware-back deferral each
 * page owes its modals.
 *
 * The top bar is drawn here — the same pattern as the Duas category bar:
 * opaque `palette.bg`, `TabBackButton`, bold centred title. The native
 * stack header is hidden for these routes so the bar is literally the
 * page colour, not a Material/UIKit chrome that drifts from it.
 */
import type { ReactNode, RefObject } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { CommonActions, StackActions, useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPalette } from '../../hooks/useAppPalette';
import { CenteredColumn } from '../../responsive/CenteredColumn';
import { SPLIT_GAP, SPLIT_MAX, useSplit } from '../../responsive/wideLayout';
import { useWindowSize } from '../../responsive/windowSize';
import { TabBackButton } from '../../navigation/TabBackButton';
import { useSystemNavigationReserve } from '../../navigation/tabBarInset';
import { setSystemBarSurface } from '../../navigation/systemBarSurface';
import { useAndroidSubScreenBack } from '../../navigation/useAndroidSubScreenBack';
import { useKeyboardAwareScroll } from '../../hooks/useKeyboardAwareScroll';
import { SettingsPageTitle } from './SettingsGroup';
import { sectionOf, SettingsIndex } from './SettingsIndex';
import { SETTINGS_STACK_PAGES } from './subpages';
import { textWidth } from '../../utils/textWidth';
import { useFontScale } from '../../hooks/useFontScale';
import { SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { TABULAR_MAX_FONT_SCALE } from '../../theme/textScale';

type Props = {
  children: ReactNode;
  /**
   * True while any of this page's modals is open, so Android's back
   * button dismisses the modal instead of popping the page.
   */
  deferBackRef?: RefObject<boolean>;
};

type NavState = {
  index?: number;
  routes: ReadonlyArray<{ name: string; state?: NavState }>;
} | undefined;

/**
 * Is the route under this one Settings — the index, or another settings
 * page? Exported for its test.
 */
export function previousIsSettings(state: NavState): boolean {
  if (!state || !state.routes.length) return false;
  const index = state.index ?? state.routes.length - 1;
  const prev = state.routes[index - 1];
  return prev != null && prev.name.startsWith('Settings');
}

const TITLE_SIZE = Platform.OS === 'ios' ? TYPE.headline.fontSize : TYPE.title2.fontSize;
const BAR_SIDE = 56;

/** Where the index was left: each section draws its own. */
const INDEX_AT = { x: 0, y: 0 };

export function SettingsPage({ children, deferBackRef }: Props) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  // Pushed over the tabs: no tab bar here. Clear the gesture handle /
  // three-button bar the way Duas clears them when its list runs to the
  // foot — reserve the drawn height, not only the (often shorter) inset.
  const systemBottom = useSystemNavigationReserve();
  // Optional by design: a page with no modals has nothing to defer.
  useAndroidSubScreenBack(deferBackRef);
  // Every settings subpage with a field in it — location search, the
  // coordinate boxes, a saved place's name — rides on this one scroller.
  // Taken apart here: the padding read off an object that also holds the
  // ref is, to the React Compiler, a ref read while rendering.
  const { ref: kbRef, contentPadding: kbPadding } = useKeyboardAwareScroll<ScrollViewInstance>();

  const isIndex = route.name === 'Settings';
  const page = SETTINGS_STACK_PAGES.find(p => p.route === route.name);
  const title = isIndex ? t('nav.settings') : page ? t(page.titleKey) : route.name;
  // "‹ Settings" only when back really goes to Settings. A section opened
  // from elsewhere — Downloads from the Quran screen, the reader, a
  // notification — goes back THERE, and its control says so plainly.
  // Large text ran the title into the back button: it grows a little, and is
  // drawn smaller where the room between the two sides still will not hold it.
  const { width } = useWindowSize();
  const split = useSplit();
  const indexRef = useRef<ScrollViewInstance>(null);
  const [indexAt] = useState(() => ({ x: 0, y: INDEX_AT.y }));
  // A browser takes no `contentOffset`.
  useLayoutEffect(() => {
    if (split.on && Platform.OS === 'web') indexRef.current?.scrollTo({ y: indexAt.y, animated: false });
  }, [split.on, indexAt]);
  const fontScale = Math.min(TABULAR_MAX_FONT_SCALE, Math.max(1, useFontScale()));
  const room = width - 2 * SPACING.lg - 2 * BAR_SIDE - 2 * SPACING.xs;
  const titleSize = TITLE_SIZE * Math.min(1, Math.max(0.65, room / textWidth(title, TITLE_SIZE * fontScale)));
  const cameFromSettings = previousIsSettings(navigation.getState());
  const backLabel = cameFromSettings
    ? t(page?.backTitleKey ?? 'nav.settings')
    : t('common.back', 'Back');
  // A page opened by a link on a cold start can be the only route on the
  // stack (`linking.ts` puts Today and the index under it, but a link the
  // navigator could not read would not). Back must still lead somewhere:
  // the index from a section, Today from the index.
  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else
      navigation.dispatch(
        CommonActions.reset({
          index: route.name === 'Settings' ? 0 : 1,
          routes:
            route.name === 'Settings'
              ? [{ name: 'Home' }]
              : [{ name: 'Home' }, { name: 'Settings' }],
        }),
      );
  };

  // Own the system navigation band before paint: opaque page colour so
  // three-button nav matches the settings page (and Verdant) instead of
  // the tab-bar foot colour sitting under a full-screen push. Released on
  // leave so the tab chrome takes it back.
  const pageBg =
    typeof palette.bg === 'string'
      ? palette.bg
      : typeof palette.accentSurface === 'string'
        ? palette.accentSurface
        : null;
  useLayoutEffect(() => {
    if (!pageBg) return undefined;
    return setSystemBarSurface({ color: pageBg, isDark: palette.isDark });
  }, [pageBg, palette.isDark]);

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <CenteredColumn
        // The way back stands at the page's corner in a wide window, as on every other page.
        maxWidth={split.on ? SPLIT_MAX + 2 * SPLIT_GAP : undefined}
        style={[
          styles.barPinned,
          {
            paddingTop: insets.top + SPACING.md,
            backgroundColor: palette.bg,
          },
        ]}
      >
        <View style={styles.bar}>
          <View style={styles.barSide}>
            <TabBackButton
              label={backLabel}
              onPress={goBack}
            />
          </View>
          <Text
            style={[styles.title, { color: palette.text, fontSize: titleSize }]}
            numberOfLines={1}
            maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}
          >
            {title}
          </Text>
          <View style={[styles.barSide, styles.barSideEnd]} />
        </View>
      </CenteredColumn>

      <View style={[styles.panes, split.on && { width: split.width }]}>
        {split.on ? (
          <ScrollView
            ref={indexRef}
            style={[styles.index, { width: split.first }]}
            contentContainerStyle={styles.indexContent}
            contentOffset={indexAt}
            onScroll={e => {
              INDEX_AT.y = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={64}
            contentInsetAdjustmentBehavior="never">
            <SettingsIndex
              selected={sectionOf(route.name)}
              // In place of the page that is open: going from section to section is not going deeper.
              onPick={to => {
                if (to !== route.name) navigation.dispatch(StackActions.replace(to));
              }}
            />
          </ScrollView>
        ) : null}
        <ScrollView
          ref={kbRef}
          automaticallyAdjustKeyboardInsets
          style={[styles.scroll, { backgroundColor: palette.bg }]}
          contentContainerStyle={[
            styles.content,
            split.on && styles.contentBeside,
            { paddingBottom: SPACING.xl + systemBottom },
            kbPadding,
          ]}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
        >
          <CenteredColumn>
            <SettingsPageTitle.Provider value={title}>
              <View style={styles.stack}>{children}</View>
            </SettingsPageTitle.Provider>
          </CenteredColumn>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  panes: { flex: 1, flexDirection: 'row', alignSelf: 'center', width: '100%', gap: SPLIT_GAP },
  index: { flexGrow: 0 },
  indexContent: { paddingTop: SPACING.md, paddingBottom: SPACING.xl },
  contentBeside: { paddingHorizontal: 0 },
  content: { padding: SPACING.lg, paddingTop: SPACING.md },
  stack: { gap: 0 },
  // Same geometry as DuasScreen's categoryBarPinned / categoryBar.
  barPinned: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginStart: -SPACING.sm,
  },
  title: {
    flexShrink: 1,
    // The iPhone's own bars: one header on every page.
    fontSize: TITLE_SIZE,
    fontWeight: Platform.OS === 'ios' ? '600' : '500',
    textAlign: 'center',
  },
  barSide: {
    // The button's own width at the least, on both sides: the title stays in the middle.
    minWidth: BAR_SIDE,
    flexGrow: 1,
    flexShrink: 0,
    flexBasis: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  barSideEnd: { justifyContent: 'flex-end' },
});
