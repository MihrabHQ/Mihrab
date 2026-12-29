import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronDownIcon, ChevronUpIcon } from '../theme/icons';
import { SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';

/**
 * Latitude and longitude, behind a line that opens them. A name finds nearly
 * every place; two open number fields under the search said to everyone else
 * that this was a page for specialists.
 */
export function CoordinatesFold({
  palette,
  children,
}: {
  palette: { accent: ColorValue };
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;
  return (
    <View style={styles.wrap}>
      <Pressable
        testID="coordinates-fold"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('placeSearch.coordinates')}
        onPress={() => setOpen(v => !v)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Text style={[styles.label, { color: palette.accent }]}>{t('placeSearch.coordinates')}</Text>
        <Chevron size={16} color={palette.accent} />
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, minHeight: 44, alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
  label: { fontSize: TYPE.callout.fontSize },
});
