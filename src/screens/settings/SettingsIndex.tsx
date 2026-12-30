/**
 * The sections of Settings, one to a row: a page of its own, and in a wide
 * window the column beside the page that is open (SettingsPage).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { cardEdgeStyle } from '../../theme/chrome';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { FindField } from '../find/FindDoors';
import { ChevronIcon } from './SettingsSectionIcons';
import { SETTINGS_SUBPAGES } from './subpages';

type SectionRoute = (typeof SETTINGS_SUBPAGES)[number]['route'];

/** The section a page of Settings belongs to: itself, or the one it is opened from. */
export function sectionOf(route: string): SectionRoute | null {
  return SETTINGS_SUBPAGES.find(p => p.route === route || p.children?.some(c => c.route === route))?.route ?? null;
}

export function SettingsIndex({
  selected,
  onPick,
}: {
  /** The section open beside it, or null for none; left out where the index is the page. */
  selected?: SectionRoute | null;
  onPick: (route: SectionRoute) => void;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const isRtl = useLayoutRtl();
  return (
    <>
    <FindField />
    <View
      style={[
        styles.group,
        { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
      ]}>
      {SETTINGS_SUBPAGES.map((page, i) => (
        <Pressable
          key={page.route}
          accessibilityRole="button"
          accessibilityLabel={t(page.titleKey)}
          accessibilityHint={t(page.blurbKey)}
          onPress={() => onPick(page.route)}
          accessibilityState={selected === undefined ? undefined : { selected: page.route === selected }}
          testID={`settings-row-${page.route}`}
          style={({ pressed }) => [
            styles.row,
            page.route === selected && { backgroundColor: palette.accentBg },
            pressed && { backgroundColor: palette.accentBg },
          ]}>
          {/* Inset to the text, past the icon tile (redesign-plan P2). */}
          {i > 0 && !palette.flatChrome ? (
            <View
              pointerEvents="none"
              style={[styles.rowLine, { backgroundColor: palette.border }]}
            />
          ) : null}
          {/* The glyph alone, in the accent: it sat in a tinted
              square, which made a row of eight coloured tiles down a
              page that is an index. */}
          <View style={styles.iconWell}>
            <page.Icon color={palette.accentSolid} />
          </View>
          <View style={styles.rowText}>
            <Text style={[styles.title, { color: palette.text }]}>
              {t(page.titleKey)}
            </Text>
            {/* As many lines as it says: cut after one, most of the rows
                ended in the middle of a word on a small phone. */}
            <Text
              style={[styles.blurb, { color: palette.muted }]}>
              {t(page.blurbKey)}
            </Text>
          </View>
          {selected === undefined ? <ChevronIcon color={palette.muted} rtl={isRtl} /> : null}
        </Pressable>
      ))}
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: RADIUS.lg, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    position: 'relative',
  },
  // Under the row above, starting where the text does: past the padding
  // and the icon well.
  rowLine: {
    position: 'absolute',
    top: 0,
    start: 14 + 38 + 14,
    end: 0,
    height: StyleSheet.hairlineWidth,
  },
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  title: { fontSize: TYPE.body.fontSize, fontWeight: '400' },
  blurb: { fontSize: TYPE.label.fontSize },
});
