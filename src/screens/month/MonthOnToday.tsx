/**
 * The month's times under Today, further down the page: on a computer, in
 * the browser and on a tablet. Not on a phone, whose Today is one screen
 * with nothing to scroll to; there the month is the calendar's button.
 *
 * The same table as the month's own screen, from the same hook, as a card.
 * Every row is laid out (it is on a page that scrolls already), so it
 * waits for the page's first paint.
 */
import { memo, useCallback, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useAfterFirstPaint } from '../../boot/firstPaint';
import { cardEdgeStyle } from '../../theme/chrome';
import { SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { OPTIONAL_TIME_KEYS, TABLE_COLUMNS, type DisplayPrayerKey } from '../../types/prayer';
import { formatLocalDate } from '../../utils/date';
import { HOME_TABLE_RADIUS } from '../home/tokens';
import { MonthControls } from './MonthControls';
import { MonthColumnHeader, MonthRow } from './MonthTable';
import { useMonthTable } from './useMonthTable';

/** The night's marks leave a card narrower than this: nine times ran into each other. */
const ALL_COLUMNS_FROM = 520;
const LARGE_FROM = 860;
const NARROW_COLUMNS = (TABLE_COLUMNS as readonly DisplayPrayerKey[]).filter(
  key => key === 'Sunrise' || !(OPTIONAL_TIME_KEYS as readonly string[]).includes(key),
);

function MonthCard({ stamp }: { stamp: string }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const m = useMonthTable(stamp);
  const [width, setWidth] = useState(ALL_COLUMNS_FROM);
  const onLayout = useCallback((e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)), []);
  const columns: readonly DisplayPrayerKey[] = width >= ALL_COLUMNS_FROM ? TABLE_COLUMNS : NARROW_COLUMNS;
  const large = width >= LARGE_FROM;
  if (!m.hydrated || m.needsGpsPrime) return null;
  return (
    <View onLayout={onLayout} style={[styles.card, cardEdgeStyle(palette), { backgroundColor: palette.card }]} testID="home-month">
      <MonthControls
        bare
        palette={palette}
        monthTitle={m.monthTitle}
        isCurrentMonth={m.isCurrentMonth}
        isShareView={false}
        effectiveProvider={m.effectiveProvider}
        calculationMethod={m.settings.calculationMethod}
        school={m.settings.school}
        cacheStatus={m.cacheStatus}
        tableFallback={m.tableFallback === true}
        methodNote={m.methodNote}
        refreshingCache={m.refreshingCache}
        refreshProgress={m.refreshProgress}
        loading={m.loading}
        error={m.error}
        onPrev={m.goPrevMonth}
        onNext={m.goNextMonth}
        onThisMonth={m.goThisMonth}
        onRefreshCache={m.handleRefreshCache}
      />
      <MonthColumnHeader palette={palette} colHeaders={m.colHeaders} dayLabel={t('month.dayOfWeek', 'Day')} columns={columns} large={large} />
      {/* The rows' own room while another month is read: the page does not jump. */}
      <View style={{ minHeight: m.rowHeight * 28 }}>
        {(m.rows ?? []).map(item => (
          <MonthRow
            key={formatLocalDate(item.date)}
            item={item}
            palette={palette}
            isCurrentMonth={m.isCurrentMonth}
            todayDay={m.today.day}
            showDaruri={m.showDaruri}
            columns={columns}
            large={large}
            // Bold is enough on a card: any tint here outshone today's row.
            fridayGround="transparent"
          />
        ))}
        {m.rows?.length === 0 && !m.loading && !m.error ? (
          <Text style={[styles.note, { color: palette.muted }]}>{t('month.empty')}</Text>
        ) : null}
      </View>
      {m.showDaruri ? <Text style={[styles.note, { color: palette.muted }]}>{t('month.daruriLegend')}</Text> : null}
    </View>
  );
}

/**
 * `day`: the calendar day, as any string that changes with it. A new day
 * starts the card afresh, on its month. `stamp`: Today's own times; when
 * they change (a refresh, a corrected method) the month is read again, so
 * the two tables on one page never disagree.
 */
function MonthOnTodayImpl({ day, stamp }: { day: string; stamp: string }) {
  const painted = useAfterFirstPaint();
  return painted ? <MonthCard key={day} stamp={stamp} /> : null;
}

export const MonthOnToday = memo(MonthOnTodayImpl);

const styles = StyleSheet.create({
  card: { borderRadius: HOME_TABLE_RADIUS, overflow: 'hidden', paddingBottom: SPACING.sm },
  note: { fontSize: TYPE.footnote.fontSize, textAlign: 'center', padding: SPACING.lg },
});
