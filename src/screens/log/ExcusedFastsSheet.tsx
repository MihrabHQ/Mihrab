/**
 * "Add to fasts to make up?" — the Ramadan days a period touched, offered
 * when it is switched off, edited or added (docs/ramadan-excused-plan.md
 * §4.7, T14). Days with no entry come ticked; a day that already has one is
 * listed unticked and left alone unless it is ticked. Counted, never ruled
 * on: the sheet says nothing about what is owed (§4.9, D11).
 */
import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ResponsiveModal } from '../../responsive/ResponsiveModal';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { formatCivilDay } from '../../ramadan/formatDay';
import type { OfferedDay } from '../../excused/excusedRamadan';
import { CheckIcon } from '../../theme/icons';

function ExcusedFastsSheetImpl({
  days,
  onAdd,
  onClose,
}: {
  /** Null: closed. */
  days: OfferedDay[] | null;
  onAdd: (dates: string[]) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    setTicked(new Set((days ?? []).filter(d => d.ticked).map(d => d.date)));
  }, [days]);
  if (!days) return null;

  const toggle = (date: string) =>
    setTicked(cur => {
      const next = new Set(cur);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });

  return (
    <ResponsiveModal visible onClose={onClose} closeLabel={t('common.cancel', 'Cancel')}>
      <View style={styles.sheet}>
        <Text style={[typeStyle('title3'), { color: palette.text }]}>
          {t('excused.fastsTitle', 'Add to fasts to make up?')}
        </Text>
        <Text style={[typeStyle('footnote'), { color: palette.muted }]}>
          {t(
            'excused.fastsBody',
            'The Ramadan days in this period. A day that already has an entry is left as it is unless you tick it.',
          )}
        </Text>
        <View>
          {days.map(d => {
            const on = ticked.has(d.date);
            return (
              <Pressable
                key={d.date}
                testID={`excused-fast-${d.date}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={formatCivilDay(d.date, i18n.language)}
                onPress={() => toggle(d.date)}
                style={styles.row}>
                <View
                  style={[
                    styles.box,
                    { borderColor: palette.accentSolid, backgroundColor: on ? palette.accentSolid : 'transparent' },
                  ]}>
                  {on ? <CheckIcon size={14} color={palette.onAccent} /> : null}
                </View>
                <Text style={[typeStyle('callout'), styles.day, { color: palette.text }]}>
                  {formatCivilDay(d.date, i18n.language)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.buttons}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('excused.fastsSkip', 'Not now')}
            onPress={onClose}
            style={[styles.button, { backgroundColor: palette.controlBg }]}>
            <Text style={[typeStyle('headline'), { color: palette.text }]}>{t('excused.fastsSkip', 'Not now')}</Text>
          </Pressable>
          <Pressable
            testID="excused-fasts-add"
            accessibilityRole="button"
            accessibilityLabel={t('excused.fastsAdd', 'Add')}
            accessibilityState={{ disabled: ticked.size === 0 }}
            disabled={ticked.size === 0}
            onPress={() => onAdd(days.map(d => d.date).filter(d => ticked.has(d)))}
            style={[styles.button, { backgroundColor: palette.accentBg }, ticked.size === 0 && styles.off]}>
            <Text style={[typeStyle('headline'), { color: palette.accentSolid }]}>{t('excused.fastsAdd', 'Add')}</Text>
          </Pressable>
        </View>
      </View>
    </ResponsiveModal>
  );
}

export const ExcusedFastsSheet = memo(ExcusedFastsSheetImpl);

const styles = StyleSheet.create({
  sheet: { gap: SPACING.md, padding: SPACING.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, minHeight: 44 },
  box: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: { fontWeight: '700' },
  day: { flex: 1 },
  buttons: { flexDirection: 'row', gap: SPACING.md },
  button: { flex: 1, minHeight: 44, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
});
