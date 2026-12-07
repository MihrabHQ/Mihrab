import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useClockFormatter } from '../../hooks/useClockFormatter';
import { useIsActive } from '../../hooks/useIsActive';
import {
  currentIqamah,
  iqamahWindows,
  type IqamahKey,
  type IqamahMinutes,
  type IqamahWindow,
} from '../../prayer/iqamah';
import { cardEdgeStyle } from '../../theme/chrome';
import { TABULAR_MAX_FONT_SCALE, tabularNumeralStyle } from '../../theme/textScale';
import { SPACING } from '../../theme/tokens';
import { TYPE, labelLineHeight } from '../../theme/typography';
import type { TimingsMap } from '../../types/prayer';
import { addDays, startOfLocalDay, wallClockDate } from '../../utils/prayerTimes';
import { HOME_CARD_PADDING, HOME_CARD_RADIUS, HOME_SCREEN_PADDING } from './tokens';

/**
 * The wait for the iqamah — issue #149. Opt-in (`iqamahEnabled`), and
 * drawn only in the minutes it is about: from a prayer's adhan until its
 * iqamah, "Dhuhr iqamah · in 12 m 40 s" with the iqamah's clock time at
 * the row's end. Before the adhan and after the iqamah there is no row.
 *
 * ── WHY A ROW OF ITS OWN, AND ONLY THEN ───────────────────────────────
 *
 * The hero counts to the NEXT prayer and goes on doing so: an iqamah is
 * not a prayer time, and a countdown that changed what it meant for
 * fifteen minutes five times a day would have to be read every time
 * before it could be trusted. So the wait has its own line, in the
 * grammar of the Ramadan row beside it (`RamadanCountdownCard`): a row of
 * the page on the phone, a card on the dashboard and the book.
 *
 * And only inside the wait, because the phone's Today is built to fit the
 * screen: a row that stood there all day to say "15 minutes after the
 * adhan" would cost the page its fit to repeat a number the reader typed
 * in themselves.
 *
 * The tick is this component's own — every second, since a wait of ten
 * minutes is read in seconds — and exists only while the screen is looked
 * at and a wait is on; otherwise it looks again at the next adhan, or in
 * half a minute, whichever is sooner.
 */
type IqamahRowProps = {
  /** The days on the phone's clock, as the alerts read them. */
  today: TimingsMap;
  tomorrow?: TimingsMap;
  /** Last night's Isha can still be waited for past midnight. */
  yesterday?: TimingsMap;
  /** The date `today` is the day of. */
  baseDate: Date;
  /**
   * The clock the card's times are written on, when it is not the phone's
   * (a saved place abroad): the iqamah's time is written on it too, under
   * rows that say 14:31 and not the phone's 23:31.
   */
  dayClock?: string | null;
  /** A row of the phone's page; otherwise a card. */
  bare?: boolean;
};

/** Yesterday's, today's and tomorrow's iqamahs, `today` being the day on `baseDate`. */
function waitsAround(
  yesterday: TimingsMap | undefined,
  today: TimingsMap,
  tomorrow: TimingsMap | undefined,
  baseDate: Date,
  minutes: IqamahMinutes,
): IqamahWindow[] {
  return iqamahWindows([yesterday, today, tomorrow], addDays(startOfLocalDay(baseDate), -1), minutes);
}

/** The wait as the row draws it: whose, the iqamah on the card's clock, the seconds left. */
type Wait = { key: IqamahKey; atWall: Date; left: number };

/** How soon to look again when no iqamah is being waited for, ms: at the next adhan, or in half a minute. */
function untilNextAdhan(windows: readonly IqamahWindow[], nowMs: number): number {
  let next = 30_000;
  for (const w of windows) {
    const d = w.adhanAt.getTime() - nowMs;
    if (d > 0 && d < next) next = d;
  }
  return Math.max(250, next);
}

function IqamahRowImpl({ today, tomorrow, yesterday, baseDate, dayClock, bare = false }: IqamahRowProps) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const clock = useClockFormatter();
  const { settings } = usePrayerSettings();
  const active = useIsActive();
  const enabled = settings.iqamahEnabled;
  const minutes = settings.iqamahMinutes;

  // Everything that reads the clock happens in the tick, not in a render:
  // the row draws what the last look found.
  const [wait, setWait] = useState<Wait | null>(null);
  useEffect(() => {
    if (!enabled) {
      setWait(null);
      return undefined;
    }
    if (!active) return undefined;
    const windows = waitsAround(yesterday, today, tomorrow, baseDate, minutes);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      const now = new Date();
      const w = currentIqamah(windows, now);
      setWait(
        w
          ? {
              key: w.key,
              atWall: wallClockDate(w.at, dayClock),
              left: Math.max(0, Math.ceil((w.at.getTime() - now.getTime()) / 1000)),
            }
          : null,
      );
      timer = setTimeout(look, w ? 1000 : untilNextAdhan(windows, now.getTime()));
    };
    look();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [enabled, active, yesterday, today, tomorrow, baseDate, minutes, dayClock]);

  if (!wait) return null;

  const m = Math.floor(wait.left / 60);
  const sec = wait.left % 60;
  // Minutes and seconds in the reader's own unit letters, as the hero
  // writes them, isolated so a Latin unit inside a right-to-left line
  // keeps its order (RamadanCountdownCard has the case).
  const figures = `\u2068${m > 0 ? `${m}\u200a${t('home.countdownUnitMinute', 'm')} ` : ''}${sec}\u200a${t(
    'home.countdownUnitSecond',
    's',
  )}\u2069`;
  const at = clock.fromDate(wait.atWall);
  const name = t('iqamah.rowName', { prayer: t(`prayer.${wait.key}`) });
  const second = t('iqamah.in', { time: figures });
  const a11yLabel = `${name} ${at} — ${second.replace(/[\u2068\u2069]/g, '')}`;

  if (bare) {
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel={a11yLabel}
        testID="iqamah-row"
        style={[styles.bare, { borderTopColor: palette.border ?? palette.muted }]}>
        <View style={styles.checkColumn}>
          <View style={[styles.dot, { backgroundColor: palette.accentSolid }]} />
        </View>
        <View style={styles.bareBody}>
          <Text style={[styles.bareName, { color: palette.text }]} numberOfLines={1}>
            {name}
          </Text>
          <Text
            style={[styles.bareSecond, tabularNumeralStyle, { color: palette.muted }]}
            numberOfLines={1}
            maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
            {second}
          </Text>
        </View>
        <Text
          style={[styles.bareTime, tabularNumeralStyle, { color: palette.accent }]}
          maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
          {at}
        </Text>
      </View>
    );
  }

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={a11yLabel}
      testID="iqamah-row"
      style={[
        styles.card,
        {
          backgroundColor: palette.card,
          borderRadius: HOME_CARD_RADIUS,
          padding: HOME_CARD_PADDING,
          ...cardEdgeStyle(palette),
        },
      ]}>
      <View style={styles.cardRow}>
        <View style={styles.bareBody}>
          <Text style={[styles.cardName, { color: palette.text }]} numberOfLines={1}>
            {name}
          </Text>
          <Text
            style={[styles.cardSecond, tabularNumeralStyle, { color: palette.muted }]}
            numberOfLines={1}
            maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
            {second}
          </Text>
        </View>
        <Text
          style={[styles.cardTime, tabularNumeralStyle, { color: palette.accent }]}
          maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
          {at}
        </Text>
      </View>
    </View>
  );
}

export const IqamahRow = memo(IqamahRowImpl);

const styles = StyleSheet.create({
  // The page's row, in the Ramadan row's own measures: out to the page's
  // edges under the table's hairline, the mark in the checks' column.
  bare: {
    marginHorizontal: -HOME_SCREEN_PADDING,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: HOME_SCREEN_PADDING + SPACING.sm,
    paddingVertical: SPACING.md,
  },
  checkColumn: { width: 24, alignItems: 'center' },
  dot: { width: SPACING.sm, height: SPACING.sm, borderRadius: SPACING.sm / 2 },
  bareBody: { flex: 1, minWidth: 0 },
  bareName: {
    fontSize: TYPE.callout.fontSize,
    lineHeight: labelLineHeight(TYPE.callout.fontSize),
    fontWeight: '400',
  },
  bareSecond: {
    fontSize: TYPE.caption.fontSize,
    lineHeight: labelLineHeight(TYPE.caption.fontSize),
    marginTop: 1,
  },
  bareTime: { fontSize: TYPE.title3.fontSize, fontWeight: '400' },
  card: { overflow: 'hidden' },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  cardName: { fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  cardSecond: { fontSize: TYPE.callout.fontSize, marginTop: SPACING.xs },
  cardTime: { fontSize: TYPE.title2.fontSize, fontWeight: '500' },
});
