/**
 * After Eid, once, on the Log: "Ramadan 1448 · Fasted: 24 · To make up: 6",
 * leading to the Fasting page, until dismissed or for 30 days
 * (docs/ramadan-excused-plan.md T9, `ramadan/eid.ts`). Shown whether or not
 * the end was confirmed: it is a record of the month, not a celebration.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useRenderClock } from '../../hooks/useRenderClock';
import { useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { civilDayKey } from '../../hijri/islamicDay';
import { usePracticeHistory } from '../../practice/practiceStore';
import { ramadanCounts, summaryDue } from '../../ramadan/eid';
import { readRamadanAsked, updateRamadanAsked } from '../../ramadan/ramadanAsked';
import type { RamadanYear } from '../../ramadan/ramadanYear';
import { cardEdgeStyle } from '../../theme/chrome';
import { CrescentIcon } from '../../theme/icons';
import { tabularNumeralStyle } from '../../theme/textScale';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { ramadanRows } from '../../ramadan/ramadanSettings';

function RamadanSummaryCardImpl() {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { settings } = usePrayerSettings('ramadanConfirmEdges', 'hijriUserMonthStarts');
  const store = usePracticeHistory();
  const navigation = useNavigation();
  const hijriVersion = useHijriCalendarVersion();
  const renderClock = useRenderClock();
  const today = civilDayKey(new Date(renderClock));
  const opts = useMemo(
    () => ({ confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRows(settings.hijriUserMonthStarts) }),
    // hijriVersion: an announcement that arrives moves the rows in force.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, hijriVersion],
  );
  const [year, setYear] = useState<RamadanYear | null>(null);

  useEffect(() => {
    let live = true;
    void readRamadanAsked().then(a => live && setYear(summaryDue(today, opts, a.summaryShownAt)));
    return () => {
      live = false;
    };
  }, [today, opts, hijriVersion]);

  if (!year || !store.hydrated) return null;
  const { fasted, owed } = ramadanCounts(store.fasts, year, opts, today);
  // Someone who does not log fasts has no record to be shown.
  if (fasted === 0 && owed === 0) return null;
  const title = t('fasting.ramadanYear', { year: year.hijriYear, defaultValue: 'Ramadan {{year}}' });
  const line = t('ramadan.summaryLine', { fasted, owed, defaultValue: 'Fasted: {{fasted}} · To make up: {{owed}}' });
  const dismiss = () => {
    const y = String(year.hijriYear);
    setYear(null);
    void updateRamadanAsked(a => ({ ...a, summaryShownAt: { ...a.summaryShownAt, [y]: new Date().toISOString() } }));
  };

  return (
    <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${line}`}
        onPress={() => navigation.navigate('Fasting' as never)}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.7 }]}>
        <CrescentIcon color={palette.accentSolid} size={18} />
        <View style={styles.text}>
          <Text style={[typeStyle('callout'), { color: palette.text }]}>{title}</Text>
          <Text style={[typeStyle('footnote'), tabularNumeralStyle, { color: palette.muted }]}>{line}</Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.dismiss', 'Dismiss')}
        hitSlop={12}
        onPress={dismiss}
        style={styles.close}>
        <Text style={[typeStyle('callout'), { color: palette.muted }]}>×</Text>
      </Pressable>
    </View>
  );
}

export const RamadanSummaryCard = memo(RamadanSummaryCardImpl);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingStart: SPACING.lg,
    paddingEnd: SPACING.sm,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  text: { flex: 1, gap: SPACING.xs },
  close: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
});
