/**
 * The Log, on Today, where Today has room beside the day (`widePage.ts`):
 * what is recorded today, the practice graph once there is a record to
 * draw, and the way into the Log.
 *
 * One card, not the two the side column had. It is there on an empty day
 * too, as the door it is; what it never does is count what has not been
 * done (TodaySummary has why).
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { cardEdgeStyle } from '../../theme/chrome';
import { SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { usePracticeHistory } from '../../practice/practiceStore';
import { PracticeGraph } from './PracticeCard';
import { TodayLines } from './TodaySummary';
import { HOME_TABLE_RADIUS } from './tokens';

function LogCardImpl({ onOpenLog }: { onOpenLog: () => void }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { journal, fasts } = usePracticeHistory();
  return (
    <View style={[styles.card, cardEdgeStyle(palette), { backgroundColor: palette.card }]} testID="home-log">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('log.openLogFromHome')}
        onPress={onOpenLog}
        hitSlop={8}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Text style={[styles.label, { color: palette.accentSolid }]}>{t('log.title')}</Text>
        <Text style={[styles.open, { color: palette.accentSolid }]}>{t('log.openLogFromHome')}</Text>
      </Pressable>
      <TodayLines />
      {journal.length > 0 || fasts.length > 0 ? <PracticeGraph /> : null}
    </View>
  );
}

export const LogCard = memo(LogCardImpl);

const styles = StyleSheet.create({
  card: { borderRadius: HOME_TABLE_RADIUS, padding: SPACING.lg, gap: SPACING.md, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md },
  label: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  open: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  pressed: { opacity: 0.6 },
});
