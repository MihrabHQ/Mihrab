/**
 * The month's table: a day to a row, with its Hijri date, and a time to a
 * column. The month's own screen and the card under Today are both this.
 *
 * The day stands still at the side and the times scroll beside it where they
 * do not all fit (monthLayout.ts says when, and how wide each is). The two are
 * separate panes of rows of one height, not a day drawn over the scrolling
 * times: nothing has to be moved to hold it in place. On the month's screen the
 * names of the columns stay at the top as well, and go along sideways.
 *
 * Every row is laid out. There are thirty-one, and a list that drew them as
 * they came could not have a pane that scrolls the other way.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AppPalette } from '../../theme/appPalette';
import { hijriDayMonth, islamicEventOn } from '../../hijri/formatHijriLabel';
import { useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { useClockFormatter } from '../../hooks/useClockFormatter';
import { useConst } from '../../hooks/useConst';
import { useFontScale } from '../../hooks/useFontScale';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { KeepsSideways } from '../../navigation/KeepsSideways';
import { isMacCatalyst } from '../../responsive/breakpoints';
import { scrollBarRoom } from '../../responsive/scrollBar';
import type { MonthDayEntry } from '../../prayer/loadMonthPrayerTimes';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { OPTIONAL_TIME_KEYS, TABLE_COLUMNS, type DisplayPrayerKey } from '../../types/prayer';
import { formatLocalDate } from '../../utils/date';
import { weekdayNames } from '../../utils/shortWeekdays';
import { MonthDayBlock } from './MonthDays';
import { bareTime, DAY_START, EDGE, endsView, monthLayout, scrolledTo, scrollX, type MonthLayout } from './monthLayout';
import { EdgeFade } from '../../components/EdgeFade';
import { ChevronIcon } from '../../theme/icons';

const WEB = Platform.OS === 'web';
/** Arrows over the days are for a mouse, which cannot push the columns along; a finger can. */
const ARROWS = WEB || isMacCatalyst;
const COLUMNS = TABLE_COLUMNS as readonly DisplayPrayerKey[];
/** The table grows with the reader's text to here; past it no width would hold a day. */
const MAX_FONT_SCALE = 1.4;

/**
 * The five, and everything else: the derived times and sunrise sit back, so
 * the eye finds the prayers it came for.
 */
const isSalah = (key: string) => !(OPTIONAL_TIME_KEYS as readonly string[]).includes(key);

export const MONTH_ROW_HEIGHT = 50;
/**
 * How tall a row is once the Mālikī second times are on — issue #19: a second
 * line under three of the times.
 */
export const MONTH_ROW_HEIGHT_DARURI = 58;

export function monthRowHeight(showDaruri: boolean): number {
  return showDaruri ? MONTH_ROW_HEIGHT_DARURI : MONTH_ROW_HEIGHT;
}

/**
 * Which cells carry a second line, and which do not — issue #19.
 *
 * Only three of the five boundaries are new information here. Ẓuhr's
 * first time ends where ʿAṣr begins and Maghrib's where Ishāʾ does
 * (fn. 656, 659), and both of those are already columns of this table:
 * printing them again under Ẓuhr and Maghrib would be the same number
 * twice on one row, which is how a grid stops being read. The legend
 * under the table says so in words instead.
 */
const DARURI_CELL: Partial<Record<DisplayPrayerKey, string>> = {
  Fajr: 'FajrDaruri',
  Asr: 'AsrDaruri',
  Isha: 'IshaDaruri',
};

type RowLook = { palette: AppPalette; layout: MonthLayout; height: number; isToday: boolean; isFriday: boolean; ground: AppPalette['card'] };

const rowGround = ({ palette, isToday, isFriday, ground, height }: RowLook) => [
  styles.row,
  { height, borderBottomColor: palette.border },
  isFriday && { backgroundColor: ground },
  isToday && { backgroundColor: palette.accentBg },
];

/**
 * The day, in the pane that stays: its name and number, and its Hijri date under them.
 *
 * `event` is the Islamic date the day is, when it is one (Eid, ʿArafah…):
 * its Hijri date is then written in the accent colour, and the legend under
 * the table says which day it is. Colour and weight only — the column is
 * measured for the widest Hijri date, and a mark with a width of its own
 * would cut that date short on the narrowest phones.
 */
const DayCell = memo(function DayCell({ date, name, hijri, newMonth, event, ...look }: RowLook & { date: Date; name: string; hijri: string; newMonth: boolean; event?: string }) {
  const { palette, layout, isToday, isFriday } = look;
  return (
    <View
      testID={`month-day-${date.getDate()}`}
      accessible
      accessibilityLabel={`${name} ${date.getDate()}, ${hijri}${event ? `, ${event}` : ''}`}
      style={[...rowGround(look), styles.day, { width: layout.day }]}>
      {isToday ? <View style={[styles.todayBar, { backgroundColor: palette.accent }]} /> : null}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={{
          fontSize: layout.sizes.time,
          color: isToday ? palette.accent : palette.text,
          fontWeight: isFriday || isToday ? '600' : '400',
        }}>
        {name} {date.getDate()}
      </Text>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={{ fontSize: layout.sizes.hijri, color: event ? palette.accent : newMonth ? palette.text : palette.muted, fontWeight: event ? '600' : newMonth ? '500' : '400' }}>
        {layout.bareHijri ? hijri.split(' ')[0] : hijri}
      </Text>
    </View>
  );
});

const TimesRow = memo(function TimesRow({
  timings,
  labels,
  showDaruri,
  ...look
}: RowLook & { timings: MonthDayEntry['timings']; labels: readonly string[]; showDaruri: boolean }) {
  const clock = useClockFormatter();
  const { palette, layout, isToday } = look;
  return (
    <View style={rowGround(look)}>
      {COLUMNS.map((key, i) => {
        const raw = timings[key];
        const said = raw ? clock(raw) : '—';
        const time = layout.bareTimes ? bareTime(said) : said;
        const salah = isSalah(key);
        const daruriKey = showDaruri ? DARURI_CELL[key] : undefined;
        const daruri = daruriKey ? timings[daruriKey] : undefined;
        return (
          <View key={key} style={[styles.cell, { width: layout.columns[i] }, layout.scrolls && endsView(key) && styles.edge]}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              accessibilityLabel={`${labels[i]} ${said}`}
              style={[
                styles.time,
                {
                  fontSize: salah ? layout.sizes.time : layout.sizes.time - 1,
                  color: isToday ? palette.accent : salah ? palette.text : palette.muted,
                  fontWeight: isToday && salah ? '600' : '400',
                },
              ]}>
              {time}
            </Text>
            {/* Beside the cells that have a boundary, an empty line on those
                that have none, so the times keep one baseline across the row.
                "·" where the sky produced nothing (`daruriTimes.ts`). */}
            {showDaruri ? (
              <Text numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.daruri, { color: palette.muted }]}>
                {daruriKey ? (daruri ? (layout.bareTimes ? bareTime(clock(daruri)) : clock(daruri)) : '·') : ''}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
});

function Headings({ palette, layout, labels }: { palette: AppPalette; layout: MonthLayout; labels: readonly string[] }) {
  return (
    <View style={styles.headings}>
      {COLUMNS.map((key, i) => (
        <Text
          key={key}
          accessibilityRole="header"
          numberOfLines={2}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[
            styles.heading,
            {
              width: layout.columns[i],
              fontSize: layout.sizes.label,
              lineHeight: Math.round(layout.sizes.label * 1.25),
              color: isSalah(key) ? palette.accent : palette.muted,
              fontWeight: isSalah(key) ? '600' : '400',
            },
            layout.scrolls && endsView(key) && { paddingEnd: EDGE + 2 },
          ]}>
          {labels[i]}
        </Text>
      ))}
    </View>
  );
}

type Props = {
  palette: AppPalette;
  rows: MonthDayEntry[] | null;
  isCurrentMonth: boolean;
  todayDay: number;
  /** Draw the Mālikī first-time ends under Fajr, ʿAṣr and Ishāʾ. */
  showDaruri?: boolean;
  /** The table is the page: its headings stay at the top and it scrolls by itself, opening on today. */
  page?: boolean;
  /** Under the last row, when it is the page. */
  bottom?: number;
  footer?: ReactNode;
  /** Fridays' ground, where the table is on a card and the card's colour would not show. */
  fridayGround?: AppPalette['card'];
  /** The width before it is known: the window's. */
  guess: number;
};

function MonthTableImpl({
  palette,
  rows,
  isCurrentMonth,
  todayDay,
  showDaruri = false,
  page = false,
  bottom = 0,
  footer: given,
  fridayGround = palette.card,
  guess,
}: Props) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — hijriDayMonth() (the calendar in use; hijriVersion)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const clock = useClockFormatter();
  const rtl = useLayoutRtl();
  const readerScale = Math.max(1, useFontScale());
  const fontScale = Math.min(MAX_FONT_SCALE, readerScale);
  const hijriVersion = useHijriCalendarVersion();
  // Where the table is the page, its rows are beside a scroll bar and its headings are not: both keep clear of it.
  const bar = page ? scrollBarRoom() : 0;
  const [width, setWidth] = useState(guess - bar);
  const onLayout = useCallback((e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width) - bar), [bar]);

  const labels = useMemo(() => COLUMNS.map(key => t(`prayer.${key}`)), [t]);
  const shortLabels = useMemo(() => COLUMNS.map(key => (key === 'Sunrise' ? t('month.sunriseShort') : t(`prayer.${key}`))), [t]);
  const days = useMemo(
    () => (rows ?? []).map(r => ({ ...r, key: formatLocalDate(r.date), hijri: hijriDayMonth(r.date), event: islamicEventOn(r.date) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, hijriVersion, i18n.language],
  );
  const short = weekdayNames(i18n.language, 'short');
  const long = weekdayNames(i18n.language, 'long');
  const layout = useMemo(
    () =>
      monthLayout({
        width,
        keys: COLUMNS,
        labels,
        shortLabels,
        times: ['10:58', '12:58', '22:58'].map(clock),
        days: short.map(d => `${d} 28`),
        longDays: long.map(d => `${d} 28`),
        hijri: days.length ? [...new Set(days.map(d => `28 ${d.hijri.month}`))] : ["28 Dhul-Qa'dah"],
        fontScale,
      }),
    [width, labels, shortLabels, clock, short, long, days, fontScale],
  );
  const height = Math.round(monthRowHeight(showDaruri) * fontScale);

  // ── Sideways ────────────────────────────────────────────────────────
  const max = Math.max(0, layout.body - layout.pane);
  /** Where today's block stands, once laid out: they are not all of one height. */
  const [todayAt, setTodayAt] = useState(0);
  const sideways = useRef<ScrollViewInstance>(null);
  const x = useConst(() => new Animated.Value(0));
  const at = useRef(layout.rest);
  const [ends, setEnds] = useState({ start: false, end: false });
  const noteAt = useCallback(
    (to: number) => {
      at.current = to;
      const start = to <= 2;
      const end = to >= max - 2;
      setEnds(e => (e.start === start && e.end === end ? e : { start, end }));
    },
    [max],
  );
  const onSideways = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x } } }], {
        useNativeDriver: !WEB,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => noteAt(scrolledTo(e.nativeEvent.contentOffset.x, max, rtl, WEB)),
      }),
    [x, noteAt, max, rtl],
  );
  /** On Fajr, once the columns are there to scroll and whenever they are other columns. */
  const open = useCallback(() => {
    const to = Math.min(layout.rest, max);
    x.setValue(scrollX(to, max, rtl, WEB));
    sideways.current?.scrollTo({ x: scrollX(to, max, rtl, WEB), animated: false });
    noteAt(to);
  }, [layout.rest, max, rtl, x, noteAt]);
  useEffect(() => {
    open();
    // And once the columns of a turned screen are drawn (see Page).
    const later = requestAnimationFrame(open);
    return () => cancelAnimationFrame(later);
  }, [open]);
  const step = (way: 1 | -1) => {
    // To Fajr on the way past it: the prayers are the view most come back to.
    const from = at.current;
    let to = Math.max(0, Math.min(max, from + way * layout.pane * 0.8));
    if ((from < layout.rest - 2 && to > layout.rest) || (from > layout.rest + 2 && to < layout.rest)) to = layout.rest;
    sideways.current?.scrollTo({ x: scrollX(to, max, rtl, WEB), animated: true });
  };
  const slide = useMemo(() => {
    if (rtl && !WEB) return Animated.subtract(max, x);
    return Animated.multiply(x, -1);
  }, [x, max, rtl]);

  const look = (date: Date) => ({
    palette,
    layout,
    height,
    ground: fridayGround,
    isToday: isCurrentMonth && date.getDate() === todayDay,
    isFriday: date.getDay() === 5,
  });

  const corner = (
    <View style={[styles.corner, { width: layout.day }]}>
      {layout.scrolls && ARROWS ? (
        <>
          <Way to="back" label={t('month.earlierTimes', 'Earlier times')} off={ends.start} palette={palette} onPress={() => step(-1)} testID="month-earlier" />
          <Way to="forward" label={t('month.laterTimes', 'Later times')} off={ends.end} palette={palette} onPress={() => step(1)} testID="month-later" />
        </>
      ) : (
        <Text numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.dayHeading, { color: palette.muted, fontSize: layout.sizes.label }]}>
          {t('month.dayOfWeek', 'Day')}
        </Text>
      )}
    </View>
  );
  const headings = (
    <View style={[styles.header, { backgroundColor: page ? palette.card : 'transparent', borderBottomColor: palette.accent }]}>
      {corner}
      <View style={[styles.clip, { width: layout.pane }]}>
        <Animated.View style={[{ width: layout.body }, layout.scrolls ? { transform: [{ translateX: slide }] } : null]}>
          <Headings palette={palette} layout={layout} labels={layout.shortNames ? shortLabels : labels} />
        </Animated.View>
      </View>
    </View>
  );
  // Android moves a right-to-left scroller to its right edge once its columns
  // are laid out, and that can come after open(): the times then stand under
  // other columns' names. So the scroller itself runs left to right, where
  // Android leaves it alone, and only its columns run right to left. The
  // offsets are the same: both count from the left edge (scrollX).
  const pinned = rtl && Platform.OS === 'android';
  const times = days.map(d => <TimesRow key={d.key} timings={d.timings} labels={labels} showDaruri={showDaruri} {...look(d.date)} />);
  const scroller = (
    <Animated.ScrollView
      ref={sideways as never}
      testID="month-sideways"
      horizontal
      scrollEnabled={layout.scrolls}
      showsHorizontalScrollIndicator={layout.scrolls}
      directionalLockEnabled
      nestedScrollEnabled
      bounces={false}
      overScrollMode="never"
      scrollEventThrottle={16}
      onScroll={onSideways}
      onContentSizeChange={open}
      style={[{ width: layout.pane, flexGrow: 0 }, pinned ? styles.leftToRight : null]}>
      <View style={[{ width: layout.body }, pinned ? styles.rightToLeft : null]}>{times}</View>
    </Animated.ScrollView>
  );
  // The Islamic dates in the month shown, under the table: the mark in the
  // day's cell is a colour, and a colour does not say which day it is.
  const eventName = (e: { id: string; englishLabel: string }) => t(`events.${e.id}`, { defaultValue: e.englishLabel });
  const marked = days.filter(d => d.event);
  const footer = (
    <>
      {marked.length ? (
        <View testID="month-events" style={styles.events}>
          {marked.map(d => (
            <Text key={d.key} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[typeStyle('caption'), { color: palette.muted }]}>
              <Text style={{ color: palette.accent, fontWeight: '600' }}>{d.hijri.text}</Text>
              {'  '}
              {eventName(d.event!)}
            </Text>
          ))}
        </View>
      ) : null}
      {given}
    </>
  );
  const body = (
    <View style={styles.panes}>
      <View style={layout.scrolls ? [styles.stays, { borderEndColor: palette.border }] : null}>
        {days.map(d => (
          <DayCell
            key={d.key}
            date={d.date}
            name={(layout.longDays ? long : short)[d.date.getDay()] ?? ''}
            hijri={d.hijri.text}
            newMonth={d.hijri.day === 1}
            event={d.event ? eventName(d.event) : undefined}
            {...look(d.date)}
          />
        ))}
      </View>
      <View style={{ width: layout.pane }}>
        {page ? scroller : <KeepsSideways>{scroller}</KeepsSideways>}
        {/* More that way: the columns fade out at an edge there is more behind. */}
        {layout.scrolls && !ends.start ? <EdgeFade side="start" color={page ? palette.bg : palette.card} /> : null}
        {layout.scrolls && !ends.end ? <EdgeFade side="end" color={page ? palette.bg : palette.card} /> : null}
      </View>
    </View>
  );

  if (layout.blocks) {
    const blocks = days.map(d => (
      <View key={d.key} onLayout={look(d.date).isToday ? e => setTodayAt(e.nativeEvent.layout.y) : undefined}>
        <MonthDayBlock
          palette={palette}
          date={d.date}
          title={`${long[d.date.getDay()] ?? ''} ${d.date.getDate()}`}
          hijri={d.hijri.text}
          event={d.event ? eventName(d.event) : undefined}
          timings={d.timings}
          labels={labels}
          daruri={key => (showDaruri && DARURI_CELL[key] ? d.timings[DARURI_CELL[key]] : undefined)}
          isToday={look(d.date).isToday}
          width={width}
          fontScale={readerScale}
        />
      </View>
    ));
    return (
      <View style={page ? styles.fill : null} onLayout={onLayout}>
        {page && days.length ? (
          <Page month={`${days[0]?.key ?? ''} ${isCurrentMonth ? todayAt : 0}`} top={isCurrentMonth ? todayAt : 0} bottom={bottom}>
            {blocks}
            {given}
          </Page>
        ) : (
          <>
            {blocks}
            {given}
          </>
        )}
      </View>
    );
  }

  return (
    <View style={page ? styles.fill : null} onLayout={onLayout}>
      {headings}
      {page ? (
        days.length ? (
          <Page month={days[0]?.key ?? ''} top={isCurrentMonth ? Math.max(0, todayDay - 3) * height : 0} bottom={bottom}>
            {body}
            {footer}
          </Page>
        ) : (
          footer
        )
      ) : (
        <>
          {body}
          {footer}
        </>
      )}
    </View>
  );
}

export const MonthTable = memo(MonthTableImpl);

/**
 * The page the rows scroll up and down in: on today, or at the top of another
 * month. It is there only with the rows, and is made where it opens: Android
 * carries out a scroll before the rows asked for with it, and stays at the top.
 */
function Page({ month, top, bottom, children }: { month: string; top: number; bottom: number; children: ReactNode }) {
  const ref = useRef<ScrollViewInstance>(null);
  const [start] = useState({ x: 0, y: top });
  const shown = useRef(WEB ? null : month);
  useEffect(() => {
    if (shown.current === month) return;
    shown.current = month;
    ref.current?.scrollTo({ y: top, animated: false });
  }, [month, top]);
  return (
    <ScrollView ref={ref} contentOffset={start} style={styles.fill} contentContainerStyle={{ paddingBottom: bottom }} contentInsetAdjustmentBehavior="never">
      {children}
    </ScrollView>
  );
}

/** An arrow over the days: to the columns out of sight, for a mouse, a keyboard and a screen reader too. */
function Way({ to, label, off, palette, onPress, testID }: { to: 'back' | 'forward'; label: string; off: boolean; palette: AppPalette; onPress: () => void; testID: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => [styles.way, { backgroundColor: pressed ? palette.accentBg : palette.controlBg }, off && styles.wayOff]}>
      <ChevronIcon to={to} size={16} color={palette.accentSolid} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  leftToRight: { direction: 'ltr' },
  rightToLeft: { direction: 'rtl' },
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1.5 },
  corner: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, paddingStart: DAY_START - 4 },
  dayHeading: { fontWeight: '500', paddingStart: 4 },
  clip: { overflow: 'hidden' },
  headings: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: SPACING.xs },
  heading: { textAlign: 'center', paddingHorizontal: 2 },
  panes: { flexDirection: 'row' },
  events: { gap: SPACING.xs, paddingHorizontal: DAY_START, paddingTop: SPACING.md },
  stays: { borderEndWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  day: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 1, paddingStart: DAY_START },
  todayBar: { position: 'absolute', start: 0, top: 0, bottom: 0, width: 3 },
  cell: { alignItems: 'center', justifyContent: 'center' },
  edge: { paddingEnd: EDGE },
  time: { textAlign: 'center', fontVariant: ['tabular-nums'] },
  // Smaller than the time above it on purpose: it is the deadline for that
  // prayer, not a second prayer.
  daruri: { ...typeStyle('caption'), textAlign: 'center', opacity: 0.8 },
  way: { width: 30, height: 28, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  wayOff: { opacity: 0.35 },
});
