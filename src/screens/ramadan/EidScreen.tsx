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
 * Calm (principles 1, 2, 4): the greeting, the Hijri date, the one number
 * the app already holds — days fasted this Ramadan — and one button. No
 * balance here; that is the Log's. A fade, or nothing under reduce-motion.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useIsFocused } from '@react-navigation/native';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useRenderClock } from '../../hooks/useRenderClock';
import { useHijriCalendarVersion } from '../../hijri/useHijriCalendarVersion';
import { formatHijriLabel } from '../../hijri/formatHijriLabel';
import { civilDayKey } from '../../hijri/islamicDay';
import { usePracticeHistory } from '../../practice/practiceStore';
import { eidScreenDue, ramadanCounts } from '../../ramadan/eid';
import {
  readRamadanAsked,
  updateRamadanAsked,
} from '../../ramadan/ramadanAsked';
import type { RamadanYear } from '../../ramadan/ramadanYear';
import { useSheetPadding } from '../../responsive/sheetSides';
import { CrescentIcon } from '../../theme/icons';
import { RADIUS, SPACING } from '../../theme/tokens';
import { tabularNumeralStyle } from '../../theme/textScale';
import { typeStyle } from '../../theme/typography';
import { ramadanRows } from '../../ramadan/ramadanSettings';

function EidScreenHostImpl() {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { settings, hydrated } = usePrayerSettings();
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
  const { fasted } = ramadanCounts(store.fasts, showing, opts, today);
  const [y, m, d] = today.split('-').map(Number);
  const close = () => setShowing(null);

  return (
    <Modal
      visible
      transparent={false}
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={close}
    >
      <View style={[styles.fill, { backgroundColor: palette.bg }, sheetPad]}>
        <View style={styles.root}>
          <View style={styles.body} accessible accessibilityRole="header">
            <CrescentIcon color={palette.accentSolid} size={28} />
            <Text
              style={[
                typeStyle('title1'),
                styles.center,
                { color: palette.text },
              ]}
            >
              {t('ramadan.eidTitle', 'Eid Mubarak')}
            </Text>
            <Text
              style={[
                typeStyle('callout'),
                styles.center,
                { color: palette.muted },
              ]}
            >
              {formatHijriLabel(new Date(y, m - 1, d, 12))}
            </Text>
            {fasted > 0 && store.hydrated ? (
              <Text
                style={[
                  typeStyle('callout'),
                  tabularNumeralStyle,
                  styles.center,
                  styles.count,
                  { color: palette.text },
                ]}
              >
                {t('ramadan.eidDaysFasted', {
                  count: fasted,
                  defaultValue: 'Days fasted this Ramadan: {{count}}',
                })}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close', 'Close')}
            onPress={close}
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: pressed ? palette.controlBg : palette.card,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[typeStyle('callout'), { color: palette.accent }]}>
              {t('common.close', 'Close')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export const EidScreenHost = memo(EidScreenHostImpl);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.xl,
  },
  // Full width, it and its lines: Android measures centred Arabic in a
  // shrink-to-fit box too narrow, and «عيد مبارك» broke onto two lines.
  body: { alignSelf: 'stretch', alignItems: 'center', gap: SPACING.md },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  count: { marginTop: SPACING.sm },
  button: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xxxl,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
