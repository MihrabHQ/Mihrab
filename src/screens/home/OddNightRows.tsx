/**
 * The odd nights of the last ten, on Today (`ramadan/oddNights.ts`).
 *
 * Two rows, each only in its moment:
 *
 *  - on the 19th and 20th, to someone who has the reminder off and has not
 *    been asked this year: "The last ten nights are near — Answer", which
 *    opens the app's own choice sheet (never an Alert). Yes turns the
 *    existing notice on (after the notification permission); either answer
 *    is remembered for the year on this device.
 *  - from Maghrib before each odd night until its Fajr: the night, named
 *    ("Night 23 of Ramadan"), that Laylat al-Qadr is sought in these
 *    nights, and a door to the dua of the night in Dhikr.
 *
 * One small eight-point star, the accent only: the motif the principles
 * keep for these nights (docs/design/principles.md §2), on the row and
 * nowhere else. The app does not say which night it is (D5).
 *
 * `bare`: a row of the phone's page under a hairline, like the Ramadan row
 * under it; a card on the dashboard and the book.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useIsActive } from '../../hooks/useIsActive';
import { inCalendar, useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { ensureNotifPermission } from '../../notifications/ensureNotifPermission';
import { oddNightAskDue, oddNightNumber } from '../../ramadan/oddNights';
import { readRamadanAsked, updateRamadanAsked } from '../../ramadan/ramadanAsked';
import { ramadanRows } from '../../ramadan/ramadanSettings';
import { ramadanToday } from '../../ramadan/ramadanYear';
import { cardEdgeStyle } from '../../theme/chrome';
import { EightPointStarIcon } from '../../theme/icons';
import { tabularNumeralStyle } from '../../theme/textScale';
import { SPACING } from '../../theme/tokens';
import { TYPE, labelLineHeight, typeStyle } from '../../theme/typography';
import type { TimingsMap } from '../../types/prayer';
import { combineLocalDateAndTime, eventAt, startOfLocalDay } from '../../utils/prayerTimes';
import { RamadanChoiceSheet } from '../ramadan/RamadanChoiceSheet';
import { HOME_CARD_PADDING, HOME_CARD_RADIUS, HOME_SCREEN_PADDING } from './tokens';

type Answer = 'yes' | 'no';

function OddNightRowsImpl({
  today,
  bare = false,
  notice,
}: {
  today: TimingsMap | undefined;
  bare?: boolean;
  /**
   * The phone: the offer is a notice over the page (PermissionBanners,
   * `oddNightNote`), as Ramadan's two questions are, and not a row of it.
   * Given the way to open the sheet while the offer is due, and null when
   * it is not; nothing is drawn here but the sheet.
   */
  notice?: (open: (() => void) | null) => void;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation();
  const { settings, updateSettings } = usePrayerSettings('ramadanConfirmEdges', 'hijriUserMonthStarts', 'ramadanOddNightAlert');
  const active = useIsActive();
  const hijriVersion = useHijriCalendarVersion();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, [active]);

  const r = useMemo(() => {
    const dayStart = startOfLocalDay(now);
    return inCalendar(hijriVersion, () =>
      ramadanToday(
        now,
        {
          maghrib: today?.Maghrib ? eventAt('Maghrib', today, dayStart) : null,
          fajr: today?.Fajr ? combineLocalDateAndTime(dayStart, today.Fajr) : null,
        },
        { confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRows(settings.hijriUserMonthStarts) },
      ),
    );
  }, [today, now, hijriVersion, settings.ramadanConfirmEdges, settings.hijriUserMonthStarts]);

  // The years already asked: read once, and after an answer.
  const [asked, setAsked] = useState<number[] | null>(null);
  useEffect(() => {
    let live = true;
    void readRamadanAsked().then(a => live && setAsked(a.oddAsked));
    return () => {
      live = false;
    };
  }, []);
  const [open, setOpen] = useState(false);

  // On the phone's page the night shares the Suhoor row (RamadanCountdownCard,
  // `bare`): its own row is for the dashboard and the book.
  const night = bare || notice ? null : oddNightNumber(r);
  const askDue = asked != null && oddNightAskDue(r, settings.ramadanOddNightAlert, asked);

  const answer = (id: Answer) => {
    setOpen(false);
    const year = r.year?.hijriYear;
    if (year != null) {
      void updateRamadanAsked(a => ({ ...a, oddAsked: [...a.oddAsked, year] })).then(a => setAsked(a.oddAsked));
    }
    if (id === 'yes') {
      void ensureNotifPermission().then(ok => {
        if (ok) updateSettings({ ramadanOddNightAlert: true });
      });
    }
  };
  const openDua = () =>
    (navigation as { navigate: (name: string, params: object) => void }).navigate('DhikrTab', {
      view: 'duas',
      category: 'forgiveness',
    });

  useEffect(() => {
    if (!notice) return undefined;
    notice(askDue ? () => setOpen(true) : null);
    return () => notice(null);
  }, [notice, askDue]);

  if (!askDue && night == null) return null;

  const surface = (pressed: boolean) =>
    bare
      ? [
          styles.row,
          styles.bare,
          {
            borderTopColor: palette.border ?? palette.muted,
            backgroundColor: pressed ? palette.controlBg : undefined,
          },
        ]
      : [
          styles.row,
          styles.card,
          {
            backgroundColor: pressed ? palette.controlBg : palette.card,
            borderRadius: HOME_CARD_RADIUS,
            ...cardEdgeStyle(palette),
          },
        ];
  const star = (
    <View style={styles.checkColumn}>
      <EightPointStarIcon color={palette.accentSolid} size={16} />
    </View>
  );

  return (
    <>
      {askDue && !notice ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('ramadan.oddAskTitle', 'The last ten nights are near')} ${t('ramadan.rowAnswer', 'Answer')}`}
          onPress={() => setOpen(true)}
          style={({ pressed }) => surface(pressed)}>
          {star}
          <View style={styles.body}>
            <Text style={[styles.name, { color: palette.text }]} numberOfLines={2}>
              {t('ramadan.oddAskTitle', 'The last ten nights are near')}
            </Text>
          </View>
          <Text style={[typeStyle('callout'), { color: palette.accent }]}>{t('ramadan.rowAnswer', 'Answer')}</Text>
        </Pressable>
      ) : null}
      {night != null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('ramadan.nightOf', { night, defaultValue: 'Night {{night}} of Ramadan' })}. ${t(
            'ramadan.oddNightSought',
            'Laylat al-Qadr is sought in the odd nights of the last ten.',
          )} ${t('ramadan.oddNightDua', 'Dua')}`}
          onPress={openDua}
          style={({ pressed }) => surface(pressed)}>
          {star}
          <View style={styles.body}>
            <Text style={[styles.name, tabularNumeralStyle, { color: palette.text }]} numberOfLines={1}>
              {t('ramadan.nightOf', { night, defaultValue: 'Night {{night}} of Ramadan' })}
            </Text>
            <Text style={[styles.second, { color: palette.muted }]} numberOfLines={2}>
              {t('ramadan.oddNightSought', 'Laylat al-Qadr is sought in the odd nights of the last ten.')}
            </Text>
          </View>
          <Text style={[typeStyle('callout'), { color: palette.accent }]}>{`${t('ramadan.oddNightDua', 'Dua')} →`}</Text>
        </Pressable>
      ) : null}
      <RamadanChoiceSheet<Answer>
        question={
          open
            ? {
                title: t('ramadan.oddAskTitle', 'The last ten nights are near'),
                body: t(
                  'ramadan.oddAskBody',
                  'Would you like a reminder at Maghrib before each odd night? Laylat al-Qadr is sought in them.',
                ),
                answers: [
                  { id: 'yes', label: t('ramadan.oddAskYes', 'Yes, remind me') },
                  { id: 'no', label: t('ramadan.oddAskNo', 'No, thanks') },
                ],
              }
            : null
        }
        onAnswer={answer}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

export const OddNightRows = memo(OddNightRowsImpl);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, minHeight: 44 },
  card: { paddingHorizontal: HOME_CARD_PADDING, paddingVertical: SPACING.md },
  // The prayer rows' own inset: the star in the column of their checks.
  bare: {
    marginHorizontal: -HOME_SCREEN_PADDING,
    paddingHorizontal: HOME_SCREEN_PADDING + SPACING.sm,
    paddingVertical: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  checkColumn: { width: 24, alignItems: 'center' },
  body: { flex: 1, minWidth: 0 },
  name: {
    fontSize: TYPE.callout.fontSize,
    lineHeight: labelLineHeight(TYPE.callout.fontSize),
    fontWeight: '400',
  },
  second: {
    fontSize: TYPE.caption.fontSize,
    lineHeight: labelLineHeight(TYPE.caption.fontSize),
    marginTop: 1,
  },
});
