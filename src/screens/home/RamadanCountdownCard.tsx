import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useClockFormatter } from '../../hooks/useClockFormatter';
import { cardEdgeStyle } from '../../theme/chrome';
import { CrescentIcon, EightPointStarIcon } from '../../theme/icons';
import { oddNightNumber } from '../../ramadan/oddNights';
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
   * (docs/archive/home-layout-plan.md §5.6). There the page is rows on the page's
   * own ground, and a tall rounded card with a 26-point "Suhoor" and a
   * filled pill was the one thing on it drawn as something else. The
   * dashboard and the book are pages of cards and keep the card.
   */
  bare?: boolean;
  /** Before the Dua link leaves the page: Minimal's sheet closes itself. */
  onNavigate?: () => void;
  /**
   * Only an odd night's row — its name and the door to the Dua. On the
   * phone's page the countdown itself is the hero's now ("Iftar · Maghrib
   * in"), and a row saying it again made the page a row longer.
   */
  nightOnly?: boolean;
};

function RamadanCountdownCardImpl({
  today,
  tomorrow,
  bare = false,
  onNavigate,
  nightOnly = false,
}: RamadanCountdownCardProps) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const clock = useClockFormatter();
  const navigation = useNavigation();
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
  const { settings } = usePrayerSettings('ramadanConfirmEdges', 'hijriUserMonthStarts');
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
  const night = oddNightNumber(r);
  if (nightOnly && night == null) return null;
  const openDua = () => {
    onNavigate?.();
    (navigation as { navigate: (name: string, params: object) => void }).navigate('DhikrTab', {
      view: 'duas',
      category: 'forgiveness',
    });
  };

  const remainingSeconds = Math.max(
    0,
    Math.floor((event.at.getTime() - now.getTime()) / 1000),
  );
  const labelKey =
    event.type === 'suhoor' ? 'ramadan.suhoorIn' : 'ramadan.iftarIn';
  // On the phone's page the hero calls the start of the fast Imsak, and the
  // odd night's row, under it, says the same word for the same moment.
  const eventNameKey =
    event.type === 'suhoor' ? (nightOnly ? 'ramadan.imsak' : 'ramadan.suhoor') : 'ramadan.iftar';

  // The countdown in the reader's own unit letters, as the hero writes it
  // ("10 س 7 د"): `formatCountdown` is "10h 7m" in every language, and in
  // Arabic that sat in Latin letters under an Arabic name.
  // Isolated (FSI … PDI): Urdu keeps the Latin "h"/"m" inside a
  // right-to-left line, and unisolated the bidi algorithm drew "10h 45m"
  // as "h 45m10". First-strong picks the direction from the unit letter,
  // so Arabic's "10 س 45 د" still reads right to left.
  const countdown = `\u2068${formatCountdown(remainingSeconds)
    .replace(/(\d)h/, `$1\u200a${t('home.countdownUnitHour', 'h')}`)
    .replace(/(\d)m/, `$1\u200a${t('home.countdownUnitMinute', 'm')}`)}\u2069`;
  const a11yLabel = `${t(eventNameKey)} ${clock.fromDate(event.at)} — ${t(labelKey, { time: countdown.replace(/[\u2068\u2069]/g, '') })}`;
  if (bare) {
    // One row: the crescent where the door has its dot, the meal's name,
    // the countdown as the quiet second line (and the odd-night label with
    // it), the time at the row's end in the times' own numerals.
    // The odd night has its own row over this one (`OddNightRows`).
    const second = t(labelKey, { time: countdown });
    // On an odd night the two are ONE row: the night is the row's name,
    // under its star, with the door to its dua at the end; Suhoor and its
    // countdown are the line under it. Two rows cost the page 77 points it
    // took from the hero — and at a larger text size pushed the second
    // under the tab bar. What is sought in these nights is said by the
    // notice, the offer and the dua's page; here it is the spoken label.
    if (night != null) {
      const nightName = t('ramadan.nightOf', { night, defaultValue: 'Night {{night}} of Ramadan' });
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${nightName}. ${t(
            'ramadan.oddNightSought',
            'Laylat al-Qadr is sought in the odd nights of the last ten.',
          )} ${t('ramadan.oddNightDua', 'Dua')}. ${a11yLabel}`}
          onPress={openDua}
          style={({ pressed }) => [
            styles.bare,
            {
              borderTopColor: palette.border ?? palette.muted,
              backgroundColor: pressed ? palette.controlBg : undefined,
            },
          ]}>
          <View style={styles.checkColumn}>
            <EightPointStarIcon color={palette.accentSolid} size={16} />
          </View>
          <View style={styles.bareBody}>
            <Text style={[styles.bareName, tabularNumeralStyle, { color: palette.text }]} numberOfLines={1}>
              {nightName}
            </Text>
            <Text style={[styles.bareSecond, tabularNumeralStyle, { color: palette.muted }]} numberOfLines={1}>
              {`${t(eventNameKey)} ${clock.fromDate(event.at)} · ${countdown}`}
            </Text>
          </View>
          <Text style={[styles.bareDoor, { color: palette.accent }]}>{`${t('ramadan.oddNightDua', 'Dua')} →`}</Text>
        </Pressable>
      );
    }
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel={a11yLabel}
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
            {t(labelKey, { time: countdown })}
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
  bareDoor: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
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
