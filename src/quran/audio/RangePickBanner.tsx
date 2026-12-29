/**
 * "Tap the ayah the range ends on" — shown over the page while a range's
 * end is being picked there (rangePick.ts), with a way out. Mounted beside
 * each ayah sheet; draws nothing the rest of the time.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPalette } from '../../hooks/useAppPalette';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { cancelRangePick, useRangePick } from './rangePick';
import { HIFZ_COLOR } from '../hifz';
import { CloseIcon } from '../../theme/icons';

export function RangePickBanner() {
  const pick = useRangePick();
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const insets = useSafeAreaInsets();
  if (!pick) return null;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: insets.bottom + SPACING.lg }]}>
      <View
        testID="range-pick-banner"
        accessibilityLiveRegion="polite"
        style={[styles.pill, { backgroundColor: pick.purpose === 'hifz' ? HIFZ_COLOR : palette.accentSolid }]}>
        <Text style={[styles.text, { color: palette.onAccent }]}>
          {pick.purpose === 'hifz'
            ? t('hifz.pickHint', {
                defaultValue: 'Tap the last ayah you know (from ayah {{ayah}})',
                ayah: pick.from,
              })
            : t('quran.rangePickHint', {
                defaultValue: 'Tap the ayah the range ends on (from ayah {{ayah}})',
                ayah: pick.from,
              })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel', 'Cancel')}
          hitSlop={12}
          onPress={cancelRangePick}>
          <CloseIcon size={14} color={palette.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.lg,
    maxWidth: 480,
  },
  text: { flexShrink: 1, fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  close: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
});
