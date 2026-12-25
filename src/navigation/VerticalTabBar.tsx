/**
 * The tab bar, stood on its end in the vertical bar (iPhone Duo).
 *
 * Where the system puts the status bar in a column down one side, that
 * column is also where it means an app's bars to go — a native tab bar
 * moves there by itself (Settings' search button sits at its foot). Ours is
 * drawn by React Navigation, so it is placed there by hand: the six tabs as
 * icons spread down the whole column below the camera and the clock, on
 * the column itself (no pill of their own — the column is the bar), and
 * the page runs the full height beside it.
 *
 * Icons without labels: the column is ~55pt wide, and the six glyphs are the
 * ones the bottom bar shows over its labels. Each keeps its name for
 * VoiceOver. See src/native/VerticalBar.ts.
 */
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPalette } from '../hooks/useAppPalette';
import { SPACING } from '../theme/tokens';
import { useVerticalBarActions, type VerticalBar } from '../native/VerticalBar';
import { useTabBarHidden } from './tabBarVisibility';
import { sure } from '../utils/sure';

const BUTTON = 44;
/**
 * A page's own buttons' share of the column, under the clock: Today's
 * location (44), the Qibla chip (compass over degrees, 53) and the Settings
 * cog (44), with SPACING.md between them — 165, rounded up. It was 112,
 * sized for the first two; when the cog joined them it hung 53pt into the
 * tabs and sat on top of the Today icon.
 */
export const COLUMN_ACTIONS = 168;

export function VerticalTabBar({
  bar,
  state,
  descriptors,
  navigation,
}: BottomTabBarProps & { bar: VerticalBar }) {
  const { palette } = useAppPalette();
  const insets = useSafeAreaInsets();
  const hidden = useTabBarHidden();
  const actions = useVerticalBarActions();
  if (hidden) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.column,
        bar.side === 'right' ? { right: 0 } : { left: 0 },
        {
          width: bar.width,
          // From under the clock to the home indicator, the six evenly
          // spread through it.
          top: bar.occludedTo + SPACING.md,
          bottom: Math.max(insets.bottom, SPACING.md),
        },
      ]}>
      {/* The page's own buttons (Today's location, Qibla and Settings), in a band
          kept on every tab so the tabs below do not move between pages. */}
      <VerticalBarActionsBand actions={actions} />
      <View style={styles.tabs}>
        {state.routes.map((route, index) => {
          const { options } = sure(descriptors[route.key], `the options of ${route.name}`);
          const focused = state.index === index;
          const color = String(focused ? palette.accentSolid : palette.mutedSolid);
          const label = typeof options.title === 'string' ? options.title : route.name;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };
          const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              accessibilityState={focused ? { selected: true } : {}}
              testID={options.tabBarButtonTestID}
              onPress={onPress}
              onLongPress={onLongPress}
              hitSlop={4}
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
              <TabIcon render={options.tabBarIcon} focused={focused} color={color} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * A tab's icon, as a component of its own. `tabBarIcon` is a render
 * function, and some icons call hooks: called inline, those hooks were the
 * bar's, and the bar returns early while a pushed page hides it — "Rendered
 * fewer hooks than expected", and the app closed on opening a dua category.
 */
function TabIcon({
  render,
  focused,
  color,
}: {
  render: BottomTabBarProps['descriptors'][string]['options']['tabBarIcon'];
  focused: boolean;
  color: string;
}) {
  return <>{render?.({ focused, color, size: 24 }) ?? null}</>;
}

/**
 * The page's buttons at the top of the column. Also drawn, still, into the
 * posed hero of the kept launch picture (TodayCard), whose sky runs under
 * the column — so the picture has them where the live screen will.
 */
export function VerticalBarActionsBand({ actions }: { actions: React.ReactNode }) {
  return <View style={styles.actions}>{actions}</View>;
}

const styles = StyleSheet.create({
  column: { position: 'absolute', alignItems: 'center' },
  actions: { height: COLUMN_ACTIONS, alignItems: 'center', justifyContent: 'flex-start', gap: SPACING.md },
  tabs: { flex: 1, alignItems: 'center', justifyContent: 'space-evenly' },
  button: { width: BUTTON, height: BUTTON, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.55 },
});
