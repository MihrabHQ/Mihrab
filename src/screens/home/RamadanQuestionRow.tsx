/**
 * The row on Today that asks the Ramadan question due now — "Has Ramadan
 * been announced?" from Maghrib the evening before, "Eid, or the 30th
 * day?" from Maghrib on the 29th and all of the day after
 * (docs/ramadan-excused-plan.md §4.3). Nothing at any other time.
 *
 * One line and one action, above the Ramadan card: the app asks once, in
 * its own place, and does not shout (principles 1 and 4). There is no
 * dismiss; the question goes when it is answered or its moment passes,
 * and on the first day "Yes, it began today" is the one-tap way to take
 * the calendar's date.
 */
import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { cardEdgeStyle } from '../../theme/chrome';
import { CrescentIcon } from '../../theme/icons';
import { SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import type { TimingsMap } from '../../types/prayer';
import { RamadanChoiceSheet } from '../ramadan/RamadanChoiceSheet';
import { useRamadanQuestion } from '../ramadan/useRamadanQuestion';
import { onRamadanAskRequest, ramadanAskRequested, takeRamadanAskRequest } from '../../ramadan/askRequest';
import { HOME_CARD_PADDING, HOME_CARD_RADIUS } from './tokens';

function RamadanQuestionRowImpl({
  today,
  sheetOnly = false,
}: {
  today: TimingsMap | undefined;
  /** No row: only the sheet, opened by a tapped question notice (Minimal). */
  sheetOnly?: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { question, open, sheet } = useRamadanQuestion(today);
  // A tapped question notice (T8) opens the sheet once there is a question.
  useEffect(() => {
    if (!question) return undefined;
    const take = () => {
      if (ramadanAskRequested() && takeRamadanAskRequest()) open();
    };
    take();
    return onRamadanAskRequest(take);
  }, [question, open]);
  if (!question) return null;
  if (sheetOnly) return <RamadanChoiceSheet {...sheet} />;
  const title =
    question.kind === 'start'
      ? t('ramadan.askStartTitle', 'Has Ramadan been announced?')
      : t('ramadan.askEndTitle', 'Eid, or the 30th day?');
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} ${t('ramadan.rowAnswer', 'Answer')}`}
        onPress={open}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: pressed ? palette.controlBg : palette.card,
            borderRadius: HOME_CARD_RADIUS,
            ...cardEdgeStyle(palette),
          },
        ]}>
        <CrescentIcon color={palette.accentSolid} size={18} />
        <View style={styles.text}>
          <Text style={[typeStyle('callout'), { color: palette.text }]} numberOfLines={2}>
            {title}
          </Text>
        </View>
        <Text style={[typeStyle('callout'), { color: palette.accent }]}>{t('ramadan.rowAnswer', 'Answer')}</Text>
      </Pressable>
      <RamadanChoiceSheet {...sheet} />
    </>
  );
}

export const RamadanQuestionRow = memo(RamadanQuestionRowImpl);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: HOME_CARD_PADDING,
    paddingVertical: SPACING.md,
    minHeight: 44,
  },
  text: { flex: 1 },
});
