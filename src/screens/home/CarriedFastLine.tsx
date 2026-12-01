/**
 * Today's fast, carried onto the next day's card after Isha
 * (`ramadan/fastCheck.ts`, `carriedFast`): "Today's fast" — or, after
 * 00:00, "The fast of Sunday, January 30" — and the same pill as beside
 * Maghrib, doing what it does there. One quiet line above the rows, until
 * the moment the user chose (`ramadanFastCheckUntil`).
 */
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { FastState } from '../../fasting/fasting';
import { useAppPalette } from '../../hooks/useAppPalette';
import { SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { FastCheck } from './FastCheck';

function CarriedFastLineImpl({
  label,
  fast,
}: {
  label: string;
  fast: { state: FastState; ready: boolean; onPress: () => void };
}) {
  const { palette } = useAppPalette();
  return (
    <View style={styles.line}>
      <Text style={[typeStyle('footnote'), styles.label, { color: palette.muted }]} numberOfLines={1}>
        {label}
      </Text>
      <FastCheck state={fast.state} ready={fast.ready} palette={palette} onPress={fast.onPress} />
    </View>
  );
}

export const CarriedFastLine = memo(CarriedFastLineImpl);

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  label: { flexShrink: 1 },
});
