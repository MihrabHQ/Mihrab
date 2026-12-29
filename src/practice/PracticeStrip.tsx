/**
 * The record by prayer — see practiceStrip.ts for why it exists.
 *
 * Drawn in INK, not in the accent. The heatmap's ramp was the accent at
 * five alphas, and under the Sky themes the accent is the hour's own light:
 * the same year was a brown graph at Fajr and a blue one at noon. A record
 * is the one thing on the screen about the past, so it is drawn in the ink
 * the text is, which is the same in every theme and every hour. The accent
 * is left to mean one thing here — the fast — and the danger colour one
 * thing — a missed prayer.
 *
 * Every cell is one fact, so a cell is a small rounded square and nothing
 * else: filled for on time, faint for late, hollow for a make-up, danger
 * for missed, the palest ink for nothing — before the record too, since a
 * strip whose first weeks are holes reads as misplaced. No rings, no corner
 * dots, no edges on empty days — the record's shape comes from the days that have something
 * in them, and a bright screen is answered by the ink's own contrast.
 *
 * An excused prayer (docs/ramadan-excused-plan.md §4.6, D8) is the empty
 * cell with a small dot in its middle: not a gap, not a prayer, and no
 * colour that could be read as either.
 */
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../hooks/useAppPalette';
import { KeepsSideways } from '../navigation/KeepsSideways';
import { useLayoutRtl } from '../i18n/useLayoutRtl';
import { SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import { monthLabelFor, STRIP_PRAYERS, type StripDay, type StripStatus } from './stripRecord';
import { fromLeft, maxOffset, todayOffset } from './heatmapScroll';
import { useHistoryScroll } from './useHistoryScroll';
import { nextWindow, openingWindow, weekIsDrawn, weeksOnShow, type StripWindow } from './stripWindow';
import { solidColor } from '../theme/appPalette';

/**
 * One cell, and the gap after it; a wider gap after each week. This is the
 * size it is drawn at about: the strip shows whole weeks, as many as fit, and
 * stretches them to its width (`stripScale`). Weeks cut at the edge left half a
 * month's name standing there ("eb"), and a phone's last thirty points empty.
 */
export const CELL = 10;
const GAP = 3;
const DAY = CELL + GAP;
const WEEK_GAP = 6;
/** A whole week of columns and the gap after it. */
const WEEK = 7 * DAY + WEEK_GAP;
/** How much larger or smaller than `CELL` whole weeks have to be drawn to fill `width`. */
export function stripScale(width: number): number {
  if (!(width > 0)) return 1;
  return width / (Math.max(1, Math.round(width / WEEK)) * WEEK);
}
const ROW = CELL + GAP;
/** The row labels grow with the text size as far as the tables' own cap. */
export const ROW_LABEL_MAX_FONT_SCALE = 1.3;
/**
 * A row's height at a text size: the cell and its gap, or the label's own
 * line where that is taller. The labels overlapped at a large text size
 * (15pt of text on 13dp rows); capping them at 11pt fixed that by taking
 * the larger text away from the people who asked for it. The rows grow
 * instead — the cells keep their size, the gap between them opens.
 */
export function stripRowHeight(fontScale: number): number {
  const scale = Math.min(Math.max(Number.isFinite(fontScale) ? fontScale : 1, 1), ROW_LABEL_MAX_FONT_SCALE);
  return Math.max(ROW, Math.ceil(TYPE.caption.fontSize * scale * 1.18));
}
const MONTH_ROW = 16;
/** How far the hollow make-up cell's line is from its edge. */
const HOLLOW = 1.5;

/** `#RRGGBB` at an alpha; anything else is passed back as it is. */
function withAlpha(color: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${m[1]}${a}`;
}

type Props = {
  days: StripDay[];
  /** The day the Log is showing, drawn as a lit column. */
  selectedKey?: string;
  /** When set, every other column drops back — how an owed day is found. */
  emphasise?: Set<string>;
  onSelectDay?: (key: string) => void;
  /** The oldest column has been reached: hand back more weeks. */
  onReachOldest?: () => void;
};

function PracticeStripImpl({ days: given, selectedKey, emphasise, onSelectDay, onReachOldest }: Props) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const { fontScale } = useWindowDimensions();
  const row = stripRowHeight(fontScale);
  // The gap under a cell, and the lit column's foot, follow the row.
  const cellGap = useMemo(() => ({ marginBottom: row - CELL }), [row]);
  const litFoot = useMemo(() => ({ bottom: row - CELL - 2 }), [row]);
  const rtl = useLayoutRtl();
  const ink = String(palette.textSolid);
  const accent = String(palette.accentSolid);
  const danger = solidColor(palette, 'danger');

  // Up to today, and in sevens that end on it. The rest of this week is not
  // drawn: it stood at the end as a gap of up to six empty days, under the
  // name of a month that had not begun.
  const days = useMemo(() => {
    const past = given.filter(d => !d.future);
    return past.length > 7 ? past.slice(past.length % 7) : past;
  }, [given]);
  const [width, setWidth] = useState(0);
  const scale = stripScale(width);
  const week = WEEK * scale;
  /** Everything whose size follows the width. */
  const sized = useMemo(
    () => ({
      cell: { width: CELL * scale },
      column: { width: DAY * scale },
      weekEnd: { marginEnd: WEEK_GAP * scale },
      blankWeek: { width: WEEK * scale },
      lit: { width: CELL * scale + 4 },
    }),
    [scale],
  );
  // The average column, for the scroll arithmetic: growth is always whole weeks.
  const scroll = useHistoryScroll({ columns: days.length, columnWidth: week / 7, rtl, onReachOldest });

  // By its own name: read off `scroll` in the JSX it is, to the React

  // Compiler, a ref read while rendering.

  const stripRef = scroll.scrollRef;

  // Only the weeks on show and a few either side are drawn; the rest are
  // blanks of the same width (stripWindow.ts has the why and the sums).
  const weeks = useMemo(() => {
    const out: StripDay[][] = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return out;
  }, [days]);
  const firstOnShow = days.length - 7 * Math.max(1, Math.round(width / WEEK));
  /**
   * A month's name stands over its first day. The last two days of the strip
   * have no room after them for the word, so there it ends on its day; and
   * where that day is just before the weeks on show it begins with them: its
   * end alone stood at the edge ("c").
   */
  const namePlace = (at: number) => {
    if (at > days.length - 3) return styles.nameEnds;
    const before = firstOnShow - at;
    return { insetInlineStart: before > 0 && before <= 3 ? before * DAY * scale : 0 };
  };
  const [drawn, setDrawn] = useState<StripWindow>(openingWindow);
  const seen = useRef({ offset: 0, viewport: 0, content: 0, measured: false });
  /** A finger has moved the strip: from then on it is wherever it was left. */
  const touched = useRef(false);
  const weekCount = weeks.length;
  const look = useCallback(() => {
    const at = seen.current;
    // Until a scroll event has said where the view is, it is parked on
    // today (useHistoryScroll): the newest weeks, which the opening
    // window is.
    if (!at.measured) return;
    // The weeks the MEASURED row holds, not the weeks just handed in: when
    // older weeks arrive, the next scroll event can still describe the row
    // as it was — its old width and offset — and read against the new
    // count that put the view at the far end of weeks it was nowhere near
    // (seen on a phone: the strip went blank at the first growth). Counted
    // back from the newest, the answer from the row's own width is right
    // either side of the growth.
    const measuredWeeks = Math.max(1, Math.round(at.content / week));
    // UNTIL A FINGER HAS MOVED IT, THE STRIP IS ON TODAY — useHistoryScroll
    // holds it there — and that, not the event, says which weeks are on
    // show. An event may describe a moment before the view was parked (the
    // offset still at the oldest edge), and Android does not promise the
    // one after: inside `scrollEventThrottle` it is dropped, and nothing
    // follows for where the view came to rest. Believed, that one event
    // had the strip drawing weeks from months ago and blanks under the
    // reader's eyes until the app was restarted (seen on a phone,
    // 2026-11-25; __tests__/stripStaysOnToday.test.tsx).
    const offset = touched.current
      ? at.offset
      : todayOffset(rtl, maxOffset(at.content, at.viewport));
    const shown = weeksOnShow({
      rtl,
      offset,
      viewportWidth: at.viewport,
      contentWidth: at.content,
      weekWidth: week,
      weeks: measuredWeeks,
    });
    setDrawn(prev => nextWindow(prev, shown, weekCount));
  }, [rtl, weekCount, week]);
  const note = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    seen.current = {
      offset: fromLeft(contentOffset.x, maxOffset(contentSize.width, layoutMeasurement.width), rtl, Platform.OS === 'web'),
      viewport: layoutMeasurement.width,
      content: contentSize.width,
      measured: true,
    };
    look();
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    note(e);
    scroll.onScroll(e);
  };
  const onScrollBeginDrag = () => {
    touched.current = true;
    scroll.onScrollBeginDrag();
  };
  // Where a drag and a glide END is always sent, which the scroll events
  // between are not (see `look`): the last of those can be throttled away,
  // and the strip would go on drawing the weeks of the one before.
  const onSettled = (e: NativeSyntheticEvent<NativeScrollEvent>) => note(e);
  const onLayout = (e: LayoutChangeEvent) => {
    seen.current.viewport = e.nativeEvent.layout.width;
    setWidth(e.nativeEvent.layout.width);
    scroll.onLayout(e);
  };
  const onContentSizeChange = (w: number, h: number) => {
    seen.current.content = w;
    scroll.onContentSizeChange(w);
    void h;
  };

  const rowLabels = useMemo(
    () => [
      ...STRIP_PRAYERS.map(p => t(`prayer.${p}`)),
      t('log.fastRow', 'Fast'),
      t('log.sunnahRow', 'Sunnah'),
    ],
    [t],
  );

  /** The fill of a prayer's cell. */
  const prayerCell = (status: StripStatus, day: StripDay) => {
    if (day.future) return styles.cellNone;
    switch (status) {
      case 'on-time':
        return { backgroundColor: withAlpha(ink, 0.85) };
      case 'late':
        return { backgroundColor: withAlpha(ink, 0.38) };
      case 'qadha':
        return { borderWidth: HOLLOW, borderColor: withAlpha(ink, 0.85) };
      case 'missed':
        return { backgroundColor: withAlpha(danger, 0.8) };
      default:
        return { backgroundColor: withAlpha(ink, 0.07) };
    }
  };
  const faint = { backgroundColor: withAlpha(ink, 0.07) };

  const statusWord = (s: StripStatus) => (s ? t(`journal.status.${s}`) : '');

  return (
    <View style={styles.strip}>
      <View style={styles.labels}>
        <View style={styles.monthSpacer} />
        {rowLabels.map((label, i) => (
          <View key={i} style={[styles.labelCell, { height: row }]}>
            <Text
              style={[styles.labelText, { color: palette.muted }]}
              numberOfLines={1}
              // The labels stand beside rows of a fixed height, one each:
              // at the tables' 1.3 an 11pt label is 14.3 on a 13dp row, and
              // "Maghrib" ran into "Isha" under it. The row is as tall as the label now.
              maxFontSizeMultiplier={ROW_LABEL_MAX_FONT_SCALE}>
              {label}
            </Text>
          </View>
        ))}
      </View>
      <KeepsSideways>
      <ScrollView
        ref={stripRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={onContentSizeChange}
        onLayout={onLayout}
        scrollEventThrottle={32}
        onScrollBeginDrag={onScrollBeginDrag}
        onScrollEndDrag={onSettled}
        onMomentumScrollEnd={onSettled}
        onScroll={onScroll}
        directionalLockEnabled
        nestedScrollEnabled
        // Comes to rest on whole weeks.
        snapToInterval={width > 0 ? week : undefined}
        decelerationRate="fast"
        style={styles.scroller}>
        <View style={styles.columns}>
          {weeks.map((week, w) => {
            if (!weekIsDrawn(drawn, w, weekCount)) {
              // A week not on show: its width, and nothing in it.
              return <View key={`blank-${week[0]?.key}`} style={sized.blankWeek} />;
            }
            return week.map((day, d) => {
            const selected = !day.future && day.key === selectedKey;
            const dim = emphasise !== undefined && !emphasise.has(day.key) && !day.future && !selected;
            const endOfWeek = day.weekday === 6;
            const a11y = [
              day.key,
              ...STRIP_PRAYERS.map((p, i) =>
                day.prayers[i] ? `${t(`prayer.${p}`)} ${statusWord(day.prayers[i])}` : '',
              ).filter(Boolean),
              day.fasted ? t('log.fasted', 'fasted') : '',
              day.sunnah >= 1 ? t('sunnah.a11yAll', 'all sunnah') : '',
              day.qiyam ? t('sunnah.qiyam', 'Qiyam al-Layl') : '',
              // Not on a day still to come: an open period runs on, but a
              // day that has not happened is not yet excused (the cells say so).
              !day.future && day.excused?.some(Boolean) ? t('log.excusedLegend', 'Excused') : '',
              day.unaccounted ? t('log.unlogged') : '',
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <Pressable
                key={day.key}
                testID={day.key}
                disabled={day.future || !onSelectDay}
                onPress={() => onSelectDay?.(day.key)}
                accessibilityRole={onSelectDay ? 'button' : 'image'}
                accessibilityState={{ selected }}
                accessibilityLabel={a11y}
                style={[styles.column, sized.column, endOfWeek && sized.weekEnd, dim && styles.dim]}>
                <View style={styles.monthCell}>
                  {day.monthStart ? (
                    <Text
                      style={[styles.monthText, namePlace(w * 7 + d), { color: palette.muted }]}
                      maxFontSizeMultiplier={ROW_LABEL_MAX_FONT_SCALE}
                      numberOfLines={1}
                      // A browser holds a line to its parent's width, and this one runs past its column.
                      ellipsizeMode={Platform.OS === 'web' ? 'clip' : undefined}>
                      {monthLabelFor(day.key, i18n.language)}
                    </Text>
                  ) : null}
                </View>
                {/* The lit column: where you are, behind the cells, with
                    nothing drawn on the cells themselves. */}
                {selected ? (
                  <View pointerEvents="none" style={[styles.lit, sized.lit, litFoot, { backgroundColor: solidColor(palette, 'accentBg') }]} />
                ) : null}
                {day.prayers.map((status, i) =>
                  !day.future && day.excused?.[i] ? (
                    <View key={i} style={[styles.cell, sized.cell, cellGap, faint, styles.excusedCell]}>
                      <View style={[styles.excusedDot, { backgroundColor: withAlpha(ink, 0.4) }]} />
                    </View>
                  ) : (
                    <View key={i} style={[styles.cell, sized.cell, cellGap, prayerCell(status, day)]} />
                  ),
                )}
                <View
                  style={[
                    styles.cell,
                    sized.cell,
                    cellGap,
                    day.future
                      ? styles.cellNone
                      : day.fasted
                        ? { backgroundColor: accent }
                        : faint,
                  ]}
                />
                <View style={[styles.cell, sized.cell, cellGap, day.future ? styles.cellNone : faint]}>
                  {!day.future && day.sunnah > 0 ? (
                    <View
                      style={[
                        styles.sunnahBar,
                        {
                          height: Math.max(2, Math.round(CELL * Math.min(1, day.sunnah))),
                          backgroundColor: day.qiyam ? accent : withAlpha(ink, 0.6),
                        },
                      ]}
                    />
                  ) : null}
                </View>
              </Pressable>
            );
            });
          })}
        </View>
      </ScrollView>
      </KeepsSideways>
    </View>
  );
}

export const PracticeStrip = memo(PracticeStripImpl);

/** What the cells mean, in words — for the options sheet's key. */
export function StripLegend({ showExcused = false }: { showExcused?: boolean } = {}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const ink = String(palette.textSolid);
  const items: Array<[object, string, boolean?]> = [
    [{ backgroundColor: withAlpha(ink, 0.85) }, t('journal.status.on-time')],
    [{ backgroundColor: withAlpha(ink, 0.38) }, t('journal.status.late')],
    [{ borderWidth: HOLLOW, borderColor: withAlpha(ink, 0.85) }, t('journal.status.qadha')],
    [{ backgroundColor: withAlpha(solidColor(palette, 'danger'), 0.8) }, t('journal.status.missed')],
    [{ backgroundColor: String(palette.accentSolid) }, t('log.fastRow', 'Fast')],
    // Only once the feature is switched on: the key must not announce it.
    ...(showExcused
      ? [[{ backgroundColor: withAlpha(ink, 0.07) }, t('log.excusedLegend', 'Excused'), true] as [object, string, boolean]]
      : []),
  ];
  return (
    <View style={styles.legend}>
      {items.map(([style, label, dot], i) => (
        <View key={i} style={styles.legendItem}>
          <View style={[styles.cell, style, dot && styles.excusedCell]}>
            {dot ? <View style={[styles.excusedDot, { backgroundColor: withAlpha(ink, 0.4) }]} /> : null}
          </View>
          <Text style={[styles.labelText, { color: palette.muted }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'flex-start' },
  labels: { marginEnd: SPACING.sm },
  monthSpacer: { height: MONTH_ROW },
  labelCell: { height: ROW, justifyContent: 'center' },
  labelText: { fontSize: TYPE.caption.fontSize, lineHeight: ROW },
  // What the names of the prayers leave: the weeks are fitted to it.
  scroller: { flex: 1 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { width: DAY, alignItems: 'flex-start' },
  dim: { opacity: 0.3 },
  monthCell: { height: MONTH_ROW, alignSelf: 'stretch' },
  monthText: {
    position: 'absolute',
    top: 0,
    width: 48,
    fontSize: TYPE.caption.fontSize,
    lineHeight: MONTH_ROW,
  },
  nameEnds: { insetInlineEnd: 0, textAlign: 'right' }, // rtl-safe: React Native mirrors it, so it is the end
  lit: {
    position: 'absolute',
    top: MONTH_ROW - 2,
    bottom: GAP - 2,
    insetInlineStart: -2,
    width: CELL + 4,
    borderRadius: 4,
  },
  cell: {
    width: CELL,
    height: CELL,
    borderRadius: 3,
    marginBottom: GAP,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  cellNone: { backgroundColor: 'transparent' },
  sunnahBar: { width: '100%' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md, marginTop: SPACING.sm },
  excusedCell: { alignItems: 'center', justifyContent: 'center' },
  excusedDot: { width: 3, height: 3, borderRadius: 1.5 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
});
