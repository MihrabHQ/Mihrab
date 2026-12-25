/**
 * "Eid Mubarak" — once a year, on the first look at Today on one of the
 * days of Eid, when 1 Shawwal is confirmed (docs/ramadan-excused-plan.md
 * T9, `ramadan/eid.ts`).
 *
 * Owned by Today and drawn only while Today is in front, so it never
 * covers onboarding (pushed over Today), the launch-crash screen (which
 * replaces the whole app) or a screen a notification opened: it waits for
 * the next time Today is shown.
 *
 * For everyone: the greeting, the Hijri date, the Companions' greeting in
 * its Arabic (the Duas page's own entry, with its source there), a line
 * that the month is complete and the day is for joy, and a door to what is
 * said on Eid — the takbir and the greeting, in Dhikr.
 *
 * For someone who logged: "Your Ramadan" — what they recorded of it, as
 * plain counts (`ramadanEffort`), each line only when there is something
 * on it, and a prayer that it be accepted. Never a total to be measured
 * against, never what was left undone, and no balance: that is the Log's.
 * Someone who logged nothing gets the same greeting without the block;
 * the app has nothing of theirs to recite and does not pretend to.
 *
 * Calm (principles 1, 2, 4): one accent, no motif beyond the crescent, a
 * fade or nothing under reduce-motion.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useRenderClock } from '../../hooks/useRenderClock';
import { useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { formatHijriLabel } from '../../hijri/formatHijriLabel';
import { civilDayKey } from '../../hijri/islamicDay';
import { usePracticeHistory } from '../../practice/practiceStore';
import { eidScreenDue, ramadanEffort } from '../../ramadan/eid';
import { findDua } from '../../duas/duas';
import {
  readRamadanAsked,
  updateRamadanAsked,
} from '../../ramadan/ramadanAsked';
import type { RamadanYear } from '../../ramadan/ramadanYear';
import { useSheetPadding } from '../../responsive/sheetSides';
import { CrescentIcon } from '../../theme/icons';
import { RADIUS, SPACING } from '../../theme/tokens';
import { tabularNumeralStyle } from '../../theme/textScale';
import { arabicTextStyle, typeStyle } from '../../theme/typography';
import { ramadanRows } from '../../ramadan/ramadanSettings';

function EidScreenHostImpl() {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const { palette } = useAppPalette();
  const { settings, hydrated } = usePrayerSettings('ramadanConfirmEdges', 'hijriUserMonthStarts', 'onboardingComplete');
  const store = usePracticeHistory();
  const focused = useIsFocused();
  const reduceMotion = useReduceMotion();
  const hijriVersion = useHijriCalendarVersion();
  const renderClock = useRenderClock();
  const today = civilDayKey(new Date(renderClock));
  const opts = useMemo(
    () => ({
      confirmEdges: settings.ramadanConfirmEdges,
      rows: ramadanRows(settings.hijriUserMonthStarts),
    }),
    // hijriVersion: an announcement that arrives moves the rows in force.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, hijriVersion],
  );

  const [showing, setShowing] = useState<RamadanYear | null>(null);
  // Clear of the iPhone Duo's vertical bar, and to the middle on a wide
  // screen, like the app's sheets.
  const sheetPad = useSheetPadding();

  useEffect(() => {
    if (!focused || !hydrated || !settings.onboardingComplete || showing)
      return undefined;
    let live = true;
    void readRamadanAsked().then(asked => {
      if (!live) return;
      const year = eidScreenDue(today, opts, asked.eidShownAt);
      if (!year) return;
      // Marked as shown when it is shown: once, even if the app is closed
      // with the screen up.
      void updateRamadanAsked(a => ({
        ...a,
        eidShownAt: {
          ...a.eidShownAt,
          [String(year.hijriYear)]: new Date().toISOString(),
        },
      }));
      setShowing(year);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    focused,
    hydrated,
    settings.onboardingComplete,
    today,
    opts,
    hijriVersion,
  ]);

  if (!showing) return null;
  const effort = ramadanEffort(store, showing);
  const [y = NaN, m = NaN, d] = today.split('-').map(Number);
  const close = () => setShowing(null);
  const openDuas = () => {
    setShowing(null);
    (navigation as { navigate: (name: string, params: object) => void }).navigate('DhikrTab', {
      view: 'duas',
      category: 'eid',
    });
  };
  const greeting = findDua('eid_taqabbal');
  const rows: Array<[string, number]> = (
    [
      [t('ramadan.eidRowFasted', 'Days fasted'), effort.fasted],
      [t('ramadan.eidRowPrayers', 'Prayers logged'), effort.prayed],
      [t('ramadan.eidRowOnTime', 'Prayed on time'), effort.onTime],
      [t('ramadan.eidRowQiyam', 'Nights with Qiyam'), effort.qiyamNights],
    ] as Array<[string, number]>
  ).filter(([, n]) => n > 0);
  const personal = store.hydrated && effort.logged;

  return (
    <Modal
      visible
      transparent={false}
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={close}
    >
      <View style={[styles.fill, { backgroundColor: palette.bg }, sheetPad]}>
        <ScrollView contentContainerStyle={styles.root} showsVerticalScrollIndicator={false}>
          <View style={styles.body} accessible accessibilityRole="header">
            <CrescentIcon color={palette.accentSolid} size={28} />
            <Text style={[typeStyle('title1'), styles.center, { color: palette.text }]}>
              {t('ramadan.eidTitle', 'Eid Mubarak')}
            </Text>
            <Text style={[typeStyle('callout'), styles.center, { color: palette.muted }]}>
              {formatHijriLabel(new Date(y, m - 1, d, 12))}
            </Text>
          </View>

          {greeting ? (
            <View style={styles.body}>
              <Text style={[styles.arabic, arabicTextStyle('body'), styles.center, { color: palette.text }]}>
                {greeting.arabic}
              </Text>
              {/* In Arabic the line above has already said it. */}
              {i18n.language.startsWith('ar') ? null : (
                <Text style={[typeStyle('footnote'), styles.center, { color: palette.muted }]}>
                  {t('ramadan.eidGreetingMeaning', 'May Allah accept from us and from you.')}
                </Text>
              )}
            </View>
          ) : null}

          <Text style={[typeStyle('callout'), styles.center, { color: palette.text }]}>
            {t(
              'ramadan.eidMessage',
              'Ramadan is complete. Today is a day of joy and thanks — celebrate it with the people around you.',
            )}
          </Text>

          {personal ? (
            <View style={[styles.yours, { borderColor: palette.border }]}>
              <Text style={[typeStyle('label'), { color: palette.muted }]}>
                {t('ramadan.eidYours', 'Your Ramadan')}
              </Text>
              {rows.map(([label, n]) => (
                <View key={label} style={styles.row} accessible accessibilityLabel={`${label}: ${n}`}>
                  <Text style={[typeStyle('callout'), styles.rowLabel, { color: palette.text }]}>{label}</Text>
                  <Text style={[typeStyle('title3'), tabularNumeralStyle, { color: palette.accent }]}>{n}</Text>
                </View>
              ))}
              <Text style={[typeStyle('footnote'), { color: palette.muted }]}>
                {t('ramadan.eidAccept', 'From what you logged this month. May Allah accept it from you.')}
              </Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('ramadan.eidWhatToSay', 'What to say on Eid')}
              onPress={openDuas}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: pressed ? palette.controlBg : palette.accentBg, borderColor: palette.border },
              ]}
            >
              <Text style={[typeStyle('callout'), { color: palette.accent }]}>
                {t('ramadan.eidWhatToSay', 'What to say on Eid')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close', 'Close')}
              onPress={close}
              hitSlop={8}
              style={styles.closeLink}
            >
              <Text style={[typeStyle('callout'), { color: palette.muted }]}>{t('common.close', 'Close')}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

export const EidScreenHost = memo(EidScreenHostImpl);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  root: {
    flexGrow: 1,
    paddingVertical: SPACING.xxxl,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.xl,
  },
  // Full width, it and its lines: Android measures centred Arabic in a
  // shrink-to-fit box too narrow, and «عيد مبارك» broke onto two lines.
  body: { alignSelf: 'stretch', alignItems: 'center', gap: SPACING.md },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  arabic: { fontSize: 26, lineHeight: 44 }, // tokens-ok-line: display or Arabic scale, sized by hand
  yours: {
    alignSelf: 'stretch',
    gap: SPACING.sm,
    paddingVertical: SPACING.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACING.md },
  rowLabel: { flex: 1 },
  actions: { alignSelf: 'stretch', alignItems: 'center', gap: SPACING.md },
  closeLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACING.xl },
  button: {
    alignSelf: 'stretch',
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xxxl,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
