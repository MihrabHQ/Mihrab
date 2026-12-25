import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useHeaderHeight } from '@react-navigation/elements';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from '../components/ui/Skeleton';
import { useAppPalette } from '../hooks/useAppPalette';
import { useBreakpoint } from '../responsive/breakpoints';
import { SPACING } from '../theme/tokens';
import type { RootStackParamList } from '../navigation/types';
import type { MonthDayEntry } from '../prayer/loadMonthPrayerTimes';
import { formatLocalDate } from '../utils/date';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import { ShareMonthScreen } from './ShareMonthScreen';
import { MonthControls } from './month/MonthControls';
import { MonthColumnHeader, MonthRow } from './month/MonthTable';
import { useMonthTable } from './month/useMonthTable';
import { TYPE } from '../theme/typography';
import { PICTURE_SHARING } from '../config/features';

export function MonthTimesScreen() {
  // Subscribe to width changes so future master-detail layouts pick up
  // the new breakpoint without a forced remount. iPad/Mac (#33) baseline.
  const monthWide = useBreakpoint() !== 'compact';
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const {
    settings,
    hydrated,
    needsGpsPrime,
    today,
    viewYear,
    viewMonth,
    monthTitle,
    isCurrentMonth,
    goPrevMonth,
    goNextMonth,
    goThisMonth,
    effectiveProvider,
    tableFallback,
    methodNote,
    cacheStatus,
    refreshingCache,
    refreshProgress,
    handleRefreshCache,
    loading,
    error,
    rows: nightRows,
    showDaruri,
    rowHeight,
    colHeaders,
  } = useMonthTable();

  // Settings → About → Help Mihrab opens straight on the sheet.
  const route = useRoute<RouteProp<RootStackParamList, 'MonthTimes'>>();
  const [isShareView, setIsShareView] = useState(PICTURE_SHARING && route.params?.share === true);
  // The link can arrive while the screen is already open on the table
  // (mihrab://month?share=1 with the month on the stack): React
  // Navigation then updates the params rather than mounting it again.
  useEffect(() => {
    if (PICTURE_SHARING && route.params?.share === true) setIsShareView(true);
  }, [route.params?.share]);

  useAndroidSubScreenBack();

  const renderItem = useCallback(
    ({ item }: { item: MonthDayEntry }) => (
      <MonthRow
        item={item}
        palette={palette}
        isCurrentMonth={isCurrentMonth}
        todayDay={today.day}
        showDaruri={showDaruri}
      />
    ),
    [palette, isCurrentMonth, today.day, showDaruri],
  );

  if (!hydrated) {
    // Layout-stable skeleton — keeps the eye anchored to the table shape
    // instead of a centered spinner that disappears with a jump.
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel={t('common.loading')}
        style={[styles.skeletonScreen, { backgroundColor: palette.bg, paddingTop: Platform.OS === 'ios' ? headerHeight : 0 }]}>
        <Skeleton width="60%" height={28} radius="sm" />
        <Skeleton width="40%" height={16} radius="sm" />
        {Array.from({ length: 12 }, (_, i) => (
          <View key={i} style={styles.skelRow}>
            <Skeleton width={24} height={20} radius="sm" />
            <Skeleton width={64} height={16} radius="sm" />
            <Skeleton width={64} height={16} radius="sm" />
            <Skeleton width={64} height={16} radius="sm" />
            <Skeleton width={64} height={16} radius="sm" />
          </View>
        ))}
      </View>
    );
  }

  if (needsGpsPrime) {
    return (
      <View style={[styles.centered, styles.pad, { backgroundColor: palette.bg, paddingTop: Platform.OS === 'ios' ? headerHeight : 0 }]}>
        <Text style={[styles.title, { color: palette.text }]}>{t('month.locationNotReadyTitle')}</Text>
        <Text style={[styles.body, { color: palette.muted }]}>{t('month.locationNotReadyBody')}</Text>
      </View>
    );
  }

  const controlsHeader = (
    <MonthControls
      palette={palette}
      monthTitle={monthTitle}
      isCurrentMonth={isCurrentMonth}
      isShareView={isShareView}
      effectiveProvider={effectiveProvider}
      calculationMethod={settings.calculationMethod}
      school={settings.school}
      cacheStatus={cacheStatus}
      tableFallback={tableFallback === true}
      methodNote={methodNote}
      refreshingCache={refreshingCache}
      refreshProgress={refreshProgress}
      loading={loading}
      error={error}
      onPrev={goPrevMonth}
      onNext={goNextMonth}
      onThisMonth={goThisMonth}
      onRefreshCache={handleRefreshCache}
      onToggleShareView={() => setIsShareView(v => !v)}
    />
  );

  const columnHeader = (
    <MonthColumnHeader
      palette={palette}
      colHeaders={colHeaders}
      dayLabel={t('month.dayOfWeek', 'Day')}
    />
  );

  if (isShareView) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: Platform.OS === 'ios' ? headerHeight : 0 }}>
        {controlsHeader}
        <ShareMonthScreen
          route={{ key: 'ShareMonth', name: 'ShareMonth', params: { year: viewYear, month: viewMonth } }}
          navigation={navigation as any}
          embedded={true}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: Platform.OS === 'ios' ? headerHeight : 0 }}>
      <View style={[styles.monthInner, monthWide && styles.monthCap]}>
      {controlsHeader}
      {columnHeader}
      <FlatList
        // A list of its own for each month: another month opens on its first
        // day, and this one on today, wherever the last was left.
        key={`${viewYear}-${viewMonth}`}
        style={{ flex: 1 }}
        data={nightRows ?? []}
        contentInsetAdjustmentBehavior="never"
        keyExtractor={item => formatLocalDate(item.date)}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          !loading && !error ? (
            <Text style={[styles.empty, { color: palette.muted }]}>{t('month.empty')}</Text>
          ) : undefined
        }
        keyboardShouldPersistTaps="handled"
        initialScrollIndex={
          isCurrentMonth && nightRows ? Math.max(0, today.day - 3) : 0
        }
        getItemLayout={(_, index) => ({
          length: rowHeight,
          offset: rowHeight * index,
          index,
        })}
        // The second lines are new information and nobody is born knowing
        // what they are — and two of the five boundaries are columns of
        // this very table, which is worth saying rather than leaving the
        // reader to notice that Ẓuhr has no second line.
        ListFooterComponent={
          showDaruri ? (
            <Text style={[styles.empty, { color: palette.muted }]}>
              {t('month.daruriLegend')}
            </Text>
          ) : undefined
        }
        onScrollToIndexFailed={() => {}}
      />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  monthInner: { flex: 1, width: '100%' },
  // Month schedule benefits from width; cap + center on very wide windows.
  monthCap: { maxWidth: 900, alignSelf: 'center' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  skeletonScreen: { flex: 1, padding: SPACING.lg, gap: SPACING.sm },
  skelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
  },
  pad: { padding: SPACING.xl },
  title: { fontSize: TYPE.title2.fontSize, fontWeight: '400', marginBottom: SPACING.sm, textAlign: 'center' },
  body: { fontSize: TYPE.callout.fontSize, lineHeight: 22, textAlign: 'center' },
  empty: { textAlign: 'center', marginTop: SPACING.xl, paddingHorizontal: SPACING.xl },
});
