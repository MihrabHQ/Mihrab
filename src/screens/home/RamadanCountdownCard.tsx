import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useClockFormatter } from '../../hooks/useClockFormatter';
import { cardEdgeStyle } from '../../theme/chrome';
import { CrescentIcon } from '../../theme/icons';
import {
  TABULAR_MAX_FONT_SCALE,
  tabularNumeralStyle,
} from '../../theme/textScale';
import {
  getNextRamadanEvent,
  type RamadanCountdownEvent,
} from '../../ramadan/countdown';
import { ramadanToday } from '../../ramadan/ramadanYear';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import type { TimingsMap } from '../../types/prayer';
import {
  combineLocalDateAndTime,
  eventAt,
  formatCountdown,
  startOfLocalDay,
} from '../../utils/prayerTimes';
import { HOME_CARD_PADDING, HOME_CARD_RADIUS, HOME_SCREEN_PADDING } from './tokens';
import { useIsActive } from '../../hooks/useIsActive';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE, labelLineHeight } from '../../theme/typography';
import { inCalendar, useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { ramadanRows } from '../../ramadan/ramadanSettings';

/**
 * Suhoor / Iftar countdown — visible only during Ramadan.
 *
 * The component is gated by `computeSeasonalTreatment().ramadan` (Hijri-based
 * detection from `src/hijri/`), so it's a no-op for the other ~11 months of
 * the year. During Ramadan it shows:
 *
 *   • before Imsak: "Suhoor ends in HH:MM" — countdown to Imsak.
 *   • between Imsak and Maghrib: "Iftar in HH:MM" — countdown to Maghrib.
 *   • between Maghrib and tomorrow's Imsak: "Suhoor in HH:MM" using tomorrow's Imsak.
 *
 * Like NextPrayerCard, the 30-second tick lives inside this component so the
 * surrounding HomeScreen does not re-render every minute. The card honours
 * the same tabular numerals + font-scale clamping conventions as the hero.
 *
 * Returns null silently when:
 *   • not Ramadan (gated by seasonal treatment).
 *   • Imsak / Maghrib data is missing (provider hasn't returned them yet).
 *   • after Maghrib without tomorrow's data (caller should re-fetch).
 */
type RamadanCountdownCardProps = {
  today: TimingsMap;
  tomorrow: TimingsMap | undefined;
  /**
   * No card: a row of the page, under a hairline and edge to edge, in the
   * grammar of the Quran door above it — the phone's full-bleed Today
   * (docs/home-layout-plan.md §5.6). There the page is rows on the page's
   * own ground, and a tall rounded card with a 26-point "Suhoor" and a
   * filled pill was the one thing on it drawn as something else. The
   * dashboard and the book are pages of cards and keep the card.
   */
  bare?: boolean;
};

function RamadanCountdownCardImpl({
  today,
  tomorrow,
  bare = false,
}: RamadanCountdownCardProps) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const clock = useClockFormatter();
  const active = useIsActive();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!active) return undefined;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, [active]);

  // Gate: the Ramadan core (`ramadan/ramadanYear.ts`), by the month the
  // user confirmed — read from the settings themselves, so an answer to
  // "has Ramadan been announced?" moves the card on the same render
  // rather than at the next tick. From Maghrib on the eve to Maghrib on
  // the last day; never on the day after the 29th while it is undecided
  // whether that day is the 30th or Eid.
  const hijriVersion = useHijriCalendarVersion();
  const { settings } = usePrayerSettings();
  const r = useMemo(() => {
    const dayStart = startOfLocalDay(now);
    // `inCalendar`: this file is compiled, and the version has to be read
    // for the compiler to keep it (see `useHijriCalendarVersion.ts`).
    return inCalendar(hijriVersion, () =>
      ramadanToday(
        now,
        {
          maghrib: today.Maghrib ? eventAt('Maghrib', today, dayStart) : null,
          fajr: today.Fajr ? combineLocalDateAndTime(dayStart, today.Fajr) : null,
        },
        { confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRows(settings.hijriUserMonthStarts) },
      ),
    );
  }, [today, now, hijriVersion, settings.ramadanConfirmEdges, settings.hijriUserMonthStarts]);
  const shown = r.ramadanIslamicDay && r.phase !== 'pending-end';

  const event: RamadanCountdownEvent | null = useMemo(
    () => (shown ? getNextRamadanEvent(today, tomorrow, now) : null),
    [shown, today, tomorrow, now],
  );

  if (!shown || !event) return null;

  const remainingSeconds = Math.max(
    0,
    Math.floor((event.at.getTime() - now.getTime()) / 1000),
  );
  const labelKey =
    event.type === 'suhoor' ? 'ramadan.suhoorIn' : 'ramadan.iftarIn';
  const eventNameKey =
    event.type === 'suhoor' ? 'ramadan.suhoor' : 'ramadan.iftar';

  const a11yLabel = `${t(eventNameKey)} ${clock.fromDate(event.at)} — ${t(labelKey, { time: formatCountdown(remainingSeconds) })}`;
  if (bare) {
    // One row: the crescent where the door has its dot, the meal's name,
    // the countdown as the quiet second line (and the odd-night label with
    // it), the time at the row's end in the times' own numerals.
    const second = [
      t(labelKey, { time: formatCountdown(remainingSeconds) }),
      r.oddNight ? t('ramadan.oddNight', 'An odd night of the last ten nights') : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel={r.oddNight ? `${a11yLabel}. ${t('ramadan.oddNight', 'An odd night of the last ten nights')}` : a11yLabel}
        style={[styles.bare, { borderTopColor: palette.border ?? palette.muted }]}>
        <View style={styles.checkColumn}>
          <CrescentIcon color={palette.accentSolid} size={16} />
        </View>
        <View style={styles.bareBody}>
          <Text style={[styles.bareName, { color: palette.text }]} numberOfLines={1}>
            {t(eventNameKey)}
          </Text>
          <Text style={[styles.bareSecond, tabularNumeralStyle, { color: palette.muted }]} numberOfLines={2}>
            {second}
          </Text>
        </View>
        <Text
          style={[styles.bareTime, tabularNumeralStyle, { color: palette.accent }]}
          maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
          {clock.fromDate(event.at)}
        </Text>
      </View>
    );
  }

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={a11yLabel}
      style={[
        styles.card,
        {
          backgroundColor: palette.card,
          borderRadius: HOME_CARD_RADIUS,
          padding: HOME_CARD_PADDING,
          ...cardEdgeStyle(palette),
        },
      ]}>
      <View style={styles.headerRow}>
        <CrescentIcon color={palette.accentSolid} size={18} />
        <Text style={[styles.label, { color: palette.muted }]}>
          {t('ramadan.title')}
        </Text>
        {/* From Maghrib before each odd night of the last ten until its
            Fajr. A plain label: which night is the one is not the app's to
            say (docs/ramadan-excused-plan.md §4.9). */}
        {r.oddNight ? (
          <Text style={[styles.label, { color: palette.muted }]} numberOfLines={1}>
            {`· ${t('ramadan.oddNight', 'An odd night of the last ten nights')}`}
          </Text>
        ) : null}
      </View>
      <View style={styles.row}>
        <Text
          style={[styles.name, { color: palette.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit>
          {t(eventNameKey)}
        </Text>
        <Text
          style={[styles.time, tabularNumeralStyle, { color: palette.accent }]}
          maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
          {clock.fromDate(event.at)}
        </Text>
      </View>
      <View style={styles.countdownRow}>
        <View style={[styles.pill, { backgroundColor: palette.accentBg }]}>
          <Text
            style={[
              styles.countdown,
              tabularNumeralStyle,
              { color: palette.accent },
            ]}
            maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
            {t(labelKey, { time: formatCountdown(remainingSeconds) })}
          </Text>
        </View>
      </View>
    </View>
  );
}

export const RamadanCountdownCard = memo(RamadanCountdownCardImpl);

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  // The page's row: out to its edges past the column's padding, with the
  // table's own hairline over it, and the door's paddings and type.
  bare: {
    marginHorizontal: -HOME_SCREEN_PADDING,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    // The prayer rows' own inset, so the crescent sits in the column of
    // their checks and the name under theirs, the time under their times.
    paddingHorizontal: HOME_SCREEN_PADDING + SPACING.sm,
    paddingVertical: SPACING.md,
  },
  checkColumn: { width: 24, alignItems: 'center' },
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  label: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  name: { fontSize: 26, fontWeight: '500', flex: 1 }, // tokens-ok-line: display or Arabic scale, sized by hand
  time: { fontSize: TYPE.title2.fontSize, fontWeight: '500' },
  countdownRow: { marginTop: SPACING.md, flexDirection: 'row' },
  pill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.xl,
  },
  countdown: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
});
