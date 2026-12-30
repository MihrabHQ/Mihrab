/**
 * The ways into Find (`FindScreen`): the glass beside the cog on Today, and
 * the field at the head of Settings.
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import type { RootStackParamList } from '../../navigation/types';
import type { SkyInkColors } from '../home/skyModel';
import { inputChromeStyle } from '../../theme/chrome';
import { SearchIcon } from '../../theme/icons';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

/** The glass, drawn as the cog beside it is (SettingsChip). */
export const FindChip = memo(function FindChip({ ink }: { ink?: Pick<SkyInkColors, 'text' | 'glyph'> }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const skin = ink
    ? null
    : { backgroundColor: palette.card, borderColor: palette.border, borderWidth: StyleSheet.hairlineWidth };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('find.title')}
      onPress={() => navigation.navigate('Find')}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 5 }} // rtl-safe: the cog is on its right in every language
      testID="today-find"
      style={({ pressed }) => [styles.chip, skin, pressed && styles.pressed]}>
      <SearchIcon color={ink ? (ink.glyph ?? ink.text) : palette.accentSolid} size={19} />
    </Pressable>
  );
});

/** What looks like a field and opens the page that has one. */
export function FindField() {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <Pressable
      accessibilityRole="search"
      accessibilityLabel={t('find.title')}
      onPress={() => navigation.navigate('Find')}
      testID="settings-find"
      style={({ pressed }) => [styles.field, inputChromeStyle(palette), { backgroundColor: palette.card }, pressed && styles.pressed]}>
      <SearchIcon size={18} color={palette.mutedSolid} />
      <Text style={[styles.words, { color: palette.muted }]}>{t('find.title')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { alignItems: 'center', justifyContent: 'center', padding: SPACING.xs, borderRadius: RADIUS.full },
  pressed: { opacity: 0.6 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 46,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.lg,
  },
  words: { flex: 1, fontSize: TYPE.body.fontSize },
});
