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
 *
 * When the authority the user follows has announced it (§4.10), the same
 * place says so instead — "Morocco announced 1 Ramadan for Monday 8
 * February." — with Change, which opens the question.
 */
import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { announcedSentence } from '../../ramadan/announcedSentence';
import { cardEdgeStyle } from '../../theme/chrome';
import { CrescentIcon } from '../../theme/icons';
import { SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import type { TimingsMap } from '../../types/prayer';
import { RamadanChoiceSheet } from '../ramadan/RamadanChoiceSheet';
import { useRamadanQuestion } from '../ramadan/useRamadanQuestion';
import { onRamadanAskRequest, ramadanAskRequested, takeRamadanAskRequest } from '../../ramadan/askRequest';
import { HOME_CARD_PADDING, HOME_CARD_RADIUS, HOME_SCREEN_PADDING } from './tokens';

function RamadanQuestionRowImpl({
  today,
  sheetOnly = false,
  bare = false,
}: {
  /** A row of the page under a hairline, not a card (see RamadanCountdownCard's `bare`). */
  bare?: boolean;
  today: TimingsMap | undefined;
  /** No row: only the sheet, opened by a tapped question notice (Minimal). */
  sheetOnly?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const { question, announced, askable, open, sheet } = useRamadanQuestion(today);
  // A tapped question notice (T8), or one that says what was announced,
  // opens the sheet once there is something to ask.
  useEffect(() => {
    if (!askable) return undefined;
    const take = () => {
      if (ramadanAskRequested() && takeRamadanAskRequest()) open();
    };
    take();
    return onRamadanAskRequest(take);
  }, [askable, open]);
  if (!askable) return null;
  if (sheetOnly) return <RamadanChoiceSheet {...sheet} />;
  const title = question
    ? question.kind === 'start'
      ? t('ramadan.askStartTitle', 'Has Ramadan been announced?')
      : t('ramadan.askEndTitle', 'Eid, or the 30th day?')
    : announcedSentence(announced!, t, i18n.language);
  const action = question ? t('ramadan.rowAnswer', 'Answer') : t('ramadan.announcedChange', 'Change');
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} ${action}`}
        onPress={open}
        style={({ pressed }) =>
          bare
            ? [
                styles.card,
                styles.bare,
                {
                  borderTopColor: palette.border ?? palette.muted,
                  backgroundColor: pressed ? palette.controlBg : undefined,
                },
              ]
            : [
                styles.card,
                {
                  backgroundColor: pressed ? palette.controlBg : palette.card,
                  borderRadius: HOME_CARD_RADIUS,
                  ...cardEdgeStyle(palette),
                },
              ]
        }>
        <View style={bare ? styles.checkColumn : undefined}>
          <CrescentIcon color={palette.accentSolid} size={bare ? 16 : 18} />
        </View>
        <View style={styles.text}>
          <Text style={[typeStyle('callout'), { color: palette.text }]} numberOfLines={3}>
            {title}
          </Text>
        </View>
        <Text style={[typeStyle('callout'), { color: palette.accent }]}>{action}</Text>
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
  checkColumn: { width: 24, alignItems: 'center' },
  bare: {
    marginHorizontal: -HOME_SCREEN_PADDING,
    // The prayer rows' own inset, so the crescent sits in the column of
    // their checks and the name under theirs, the time under their times.
    paddingHorizontal: HOME_SCREEN_PADDING + SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
