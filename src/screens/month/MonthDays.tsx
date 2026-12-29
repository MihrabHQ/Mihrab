/**
 * The month where a table of it cannot be read: a day to a block, its times
 * under it by name. For large text, where six columns side by side either cut
 * the last ones or shrank the letters the reader had asked to be large.
 */
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AppPalette } from '../../theme/appPalette';
import { useClockFormatter } from '../../hooks/useClockFormatter';
import type { MonthDayEntry } from '../../prayer/loadMonthPrayerTimes';
import { SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { TABLE_COLUMNS, type DisplayPrayerKey } from '../../types/prayer';
import { textWidth } from '../../utils/textWidth';
import { isMark } from './monthLayout';

/** Past this the times no longer stand two to a row on any phone. */
const MAX = 2;
const SIDE = 16;

type Props = {
  palette: AppPalette;
  date: Date;
  title: string;
  hijri: string;
  event?: string;
  timings: MonthDayEntry['timings'];
  labels: readonly string[];
  /** Under the time, where the Mālikī second times are on. */
  daruri: (key: DisplayPrayerKey) => string | undefined;
  isToday: boolean;
  width: number;
  fontScale: number;
};

export const MonthDayBlock = memo(function MonthDayBlock({ palette, date, title, hijri, event, timings, labels, daruri, isToday, width, fontScale }: Props) {
  const clock = useClockFormatter();
  const scale = Math.min(MAX, fontScale);
  const keys = (TABLE_COLUMNS as readonly DisplayPrayerKey[]).map((key, i) => ({ key, label: labels[i] ?? '' }));
  const widest = Math.max(...keys.map(k => Math.max(textWidth(k.label, 13 * scale), textWidth(clock('22:58'), 17 * scale))));
  const perRow = Math.max(1, Math.min(3, Math.floor((width - 2 * SIDE) / (widest + SPACING.sm))));
  // The day's own first, in their order; the night's marks after them.
  const ordered = [...keys.filter(k => !isMark(k.key)), ...keys.filter(k => isMark(k.key))];
  return (
    <View
      testID={`month-day-${date.getDate()}`}
      style={[styles.block, { borderBottomColor: palette.border }, isToday && { backgroundColor: palette.accentBg }]}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX} style={[styles.title, { color: isToday ? palette.accent : palette.text }]}>
        {title}
      </Text>
      <Text maxFontSizeMultiplier={MAX} style={[styles.name, { color: event ? palette.accent : palette.muted }]}>
        {event ? `${hijri} · ${event}` : hijri}
      </Text>
      <View style={styles.times}>
        {ordered.map(({ key, label }) => {
          const raw = timings[key];
          const time = raw ? clock(raw) : '—';
          const second = daruri(key);
          return (
            <View key={key} accessible accessibilityLabel={`${label} ${time}`} style={{ width: `${100 / perRow}%` }}>
              <Text maxFontSizeMultiplier={MAX} style={[styles.name, { color: palette.muted }]}>
                {label}
              </Text>
              <Text maxFontSizeMultiplier={MAX} style={[styles.time, { color: isMark(key) ? palette.muted : isToday ? palette.accent : palette.text }]}>
                {time}
              </Text>
              {second ? (
                <Text maxFontSizeMultiplier={MAX} style={[styles.name, { color: palette.muted }]}>
                  {clock(second)}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  block: { paddingHorizontal: SIDE, paddingVertical: SPACING.md, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  title: { ...typeStyle('body'), fontWeight: '600' },
  name: typeStyle('footnote'),
  times: { flexDirection: 'row', flexWrap: 'wrap', rowGap: SPACING.sm, marginTop: SPACING.sm },
  time: { ...typeStyle('body'), fontVariant: ['tabular-nums'] },
});
