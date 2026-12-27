/**
 * A surah as something to listen to: its number, its name and length, and the
 * name as the muṣḥaf writes it. The Tilawah page's list, and the queue on
 * Today's Tilawah view.
 */
import { memo } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import type { SurahIndex } from '../../quran/quran';
import { surahHeaderGlyph, surahNameSize } from '../../quran/surahHeaderGlyph';
import { styles } from './tilawahParts';

export const SurahListenRow = memo(function SurahListenRow({
  surah,
  name,
  note,
  on,
  onPress,
  style,
  last,
}: {
  surah: SurahIndex;
  name: string;
  /** Under the name, in place of its number of ayahs. */
  note?: string;
  /** The one being recited. */
  on: boolean;
  onPress: (surah: number) => void;
  style?: StyleProp<ViewStyle>;
  /** Nothing under it to be divided from. */
  last: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected: on }}
      onPress={() => onPress(surah.number)}
      style={({ pressed }) => [
        styles.surahRow,
        style,
        { backgroundColor: on ? palette.accentBg : 'transparent' },
        pressed && styles.pressed,
      ]}>
      {/* An inset hairline instead of a card per surah (redesign-plan
          P2/P3): a hundred and fourteen cards was a wall. BETWEEN rows
          only: a line under the last separates it from nothing and read
          as a lip at the foot of the page. */}
      {!palette.flatChrome && !last ? (
        <View pointerEvents="none" style={[styles.surahDivider, { backgroundColor: palette.border }]} />
      ) : null}
      <Text style={[styles.surahNumber, { color: on ? palette.accentSolid : palette.muted }]}>{surah.number}</Text>
      <View style={styles.surahNames}>
        <Text numberOfLines={1} style={[styles.surahRoman, { color: on ? palette.accentSolid : palette.text }]}>
          {name}
        </Text>
        <Text numberOfLines={1} style={[styles.surahMeta, { color: palette.muted }]}>
          {note ?? t('quran.listenSurahMeta', { defaultValue: '{{count}} ayahs', count: surah.ayahCount })}
        </Text>
      </View>
      <Text
        style={[styles.surahArabic, { color: palette.text, fontSize: surahNameSize(surah.number) }]}
        accessible={false}
        importantForAccessibility="no">
        {surahHeaderGlyph(surah.number)}
      </Text>
    </Pressable>
  );
});
