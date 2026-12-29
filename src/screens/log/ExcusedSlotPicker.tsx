/**
 * "Started earlier…" / "Ended earlier…" / a past period's ends: a day and a
 * prayer (docs/ramadan-excused-plan.md §4.6, T13).
 *
 * The limits are `slotRefusal`'s: nothing after the current prayer (a
 * prayer that has not come cannot have been excused or not), an end after
 * its start, a start before its end. A refused choice says why and cannot
 * be saved. The day steps back freely and forward no further than today.
 *
 * NO TWO PERIODS SHARE A PRAYER: `overlap` names the period a slot would
 * run into, and the picker refuses it in words that name that period.
 */
import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip } from '../../components/ui';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ResponsiveModal } from '../../responsive/ResponsiveModal';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { EXCUSED_PRAYERS, type ExcusedPeriod, type Slot } from '../../excused/excused';
import { slotLabel } from './slotLabel';
import { addSlotDays, slotRefusal, type SlotRefusal } from '../../excused/excusedSlots';
import { formatCivilDay } from '../../ramadan/formatDay';
import { ChevronIcon } from '../../theme/icons';

const REFUSAL: Record<SlotRefusal, [string, string]> = {
  future: ['excused.refuseFuture', 'That prayer has not come yet.'],
  'before-start': ['excused.refuseBeforeStart', 'The end must come after the start.'],
  'after-end': ['excused.refuseAfterEnd', 'The start must come before the end.'],
};

function ExcusedSlotPickerImpl({
  visible,
  kind,
  initial,
  current,
  other,
  onPick,
  onClose,
  overlap,
}: {
  visible: boolean;
  /** Which end is being picked. */
  kind: 'start' | 'end';
  initial: Slot;
  /** The current prayer: nothing after it can be picked. */
  current: Slot;
  /** The period's other end, when it has one. */
  other: Slot | null;
  onPick: (slot: Slot) => void;
  onClose: () => void;
  /** The live period this slot would run into, if any (`slotConflict`). */
  overlap?: (slot: Slot) => ExcusedPeriod | null;
}) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const [slot, setSlot] = useState<Slot>(initial);
  useEffect(() => {
    if (visible) setSlot(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initial.date, initial.prayer]);

  const refusal = slotRefusal(kind, slot, current, other);
  const clash = refusal ? null : overlap?.(slot) ?? null;
  const blocked = refusal != null || clash != null;
  const clashText = clash
    ? t('excused.refuseOverlap', {
        period: clash.to
          ? t('excused.periodRange', {
              from: slotLabel(clash.from, t as never, i18n.language),
              to: slotLabel(clash.to, t as never, i18n.language),
              defaultValue: '{{from}} – {{to}}',
            })
          : t('excused.periodOpen', { from: slotLabel(clash.from, t as never, i18n.language), defaultValue: '{{from}} – now' }),
        defaultValue: 'That would overlap another period: {{period}}.',
      })
    : null;
  const atLatestDay = slot.date >= current.date;

  return (
    <ResponsiveModal visible={visible} onClose={onClose} closeLabel={t('common.cancel', 'Cancel')}>
      <View style={styles.sheet}>
        <Text style={[typeStyle('title3'), { color: palette.text }]}>
          {kind === 'start'
            ? t('excused.pickStart', 'When did it start?')
            : t('excused.pickEnd', 'When did it end?')}
        </Text>
        <Text style={[typeStyle('footnote'), { color: palette.muted }]}>
          {kind === 'start'
            ? t('excused.pickStartHelp', 'The first prayer that was excused.')
            : t('excused.pickEndHelp', 'The first prayer that was not.')}
        </Text>
        <View style={styles.dayRow}>
          <Pressable
            testID="excused-day-prev"
            accessibilityRole="button"
            accessibilityLabel={t('excused.dayEarlier', 'Earlier day')}
            onPress={() => setSlot(s => ({ ...s, date: addSlotDays(s.date, -1) }))}
            hitSlop={8}
            style={styles.step}>
            <ChevronIcon to="back" size={14} color={palette.accent} />
          </Pressable>
          <Text style={[typeStyle('headline'), styles.day, { color: palette.text }]} testID="excused-day">
            {formatCivilDay(slot.date, i18n.language)}
          </Text>
          <Pressable
            testID="excused-day-next"
            accessibilityRole="button"
            accessibilityLabel={t('excused.dayLater', 'Later day')}
            accessibilityState={{ disabled: atLatestDay }}
            disabled={atLatestDay}
            onPress={() => setSlot(s => ({ ...s, date: addSlotDays(s.date, 1) }))}
            hitSlop={8}
            style={[styles.step, atLatestDay && styles.stepOff]}>
            <ChevronIcon size={14} color={palette.accent} />
          </Pressable>
        </View>
        <View style={styles.prayers}>
          {EXCUSED_PRAYERS.map(p => (
            <Chip
              key={p}
              grow
              compact
              label={t(`prayer.${p}`, p)}
              selected={slot.prayer === p}
              onPress={() => setSlot(s => ({ ...s, prayer: p }))}
            />
          ))}
        </View>
        <Text
          testID="excused-refusal"
          style={[typeStyle('footnote'), styles.refusal, { color: palette.danger ?? palette.muted }]}>
          {refusal ? t(REFUSAL[refusal][0], REFUSAL[refusal][1]) : clashText ?? ' '}
        </Text>
        <View style={styles.buttons}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel', 'Cancel')}
            onPress={onClose}
            style={[styles.button, { backgroundColor: palette.controlBg }]}>
            <Text style={[typeStyle('headline'), { color: palette.text }]}>{t('common.cancel', 'Cancel')}</Text>
          </Pressable>
          <Pressable
            testID="excused-save"
            accessibilityRole="button"
            accessibilityLabel={t('common.save', 'Save')}
            accessibilityState={{ disabled: blocked }}
            disabled={blocked}
            onPress={() => onPick(slot)}
            style={[styles.button, { backgroundColor: palette.accentBg }, blocked && styles.stepOff]}>
            <Text style={[typeStyle('headline'), { color: palette.accentSolid }]}>{t('common.save', 'Save')}</Text>
          </Pressable>
        </View>
      </View>
    </ResponsiveModal>
  );
}

export const ExcusedSlotPicker = memo(ExcusedSlotPickerImpl);

const styles = StyleSheet.create({
  sheet: { gap: SPACING.md, padding: SPACING.lg },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  day: { flex: 1, textAlign: 'center' },
  step: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.35 },
  prayers: { flexDirection: 'row', gap: SPACING.xs },
  refusal: { minHeight: 18 },
  buttons: { flexDirection: 'row', gap: SPACING.md },
  button: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
