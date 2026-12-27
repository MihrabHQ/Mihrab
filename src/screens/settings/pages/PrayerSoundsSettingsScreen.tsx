/**
 * Settings → Notifications → Prayer sounds.
 *
 * The same per-prayer choice the home screen's bell/mosque button cycles
 * — adhan, default notification, or silent — laid out for all five at
 * once, for the person who wants Fajr quiet and Maghrib loud and would
 * rather set it in one sitting than tap five rows.
 *
 * It is NOT a second copy of the state. It reads and writes
 * `prayerAlertModes` through the same helpers the home row uses
 * (`shownAlertMode` / `alertModeFor`, `PrayerAlertMode`), so the two can
 * never disagree: changing one changes the other.
 *
 * ── AND BY DAY OF THE WEEK ──
 *
 * The strip of days above the prayers is on "Every day", which is the choice
 * described above. On a weekday the same five rows say what each prayer does
 * on that day alone: ʿAṣr silent on Fridays for someone who prays it at the
 * mosque after Jumuʿah, or quiet prayers on the days at an office. A prayer
 * left alone follows every day's, and choosing every day's again puts it
 * back to following. A dot marks a day with a choice of its own, so one made
 * months ago can be found.
 *
 * There is no volume here, and that is deliberate. Android fixes a
 * notification's sound and volume when its channel is created and gives
 * an app no per-notification volume, so a loudness setting per prayer is
 * not something it can honestly offer. iOS is the same: a notification
 * plays at the phone's volume, and only critical alerts carry their own,
 * which needs an entitlement Apple does not give prayer apps. What a
 * prayer can reliably be is the adhan, the ordinary alert, or nothing.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAllPrayerSettings } from '../../../context/PrayerSettingsContext';
import { useAppPalette } from '../../../hooks/useAppPalette';
import {
  dayModeOf,
  modesFor,
  SALAH_KEYS,
  shownAlertMode,
  withDayMode,
  withoutDayModes,
  type PrayerAlertMode,
} from '../../../settings/alertModes';
import { weekdayNames } from '../../../utils/shortWeekdays';
import { RADIUS, SPACING } from '../../../theme/tokens';
import { TYPE } from '../../../theme/typography';
import { SettingsGroup } from '../SettingsGroup';
import { SettingsPage } from '../SettingsPage';
import { keyUnder, type TextKey } from '../../../i18n/textKey';

/** Sunrise and the night marks, shown only while they are switched on —
 *  the same rule the home screen uses for which rows exist. */
const EXTRA_ROWS = [
  ['Sunrise', 'sunriseEnabled'],
  ['Ishraq', 'ishraqEnabled'],
  ['Midnight', 'islamicMidnightEnabled'],
  ['Firstthird', 'firstThirdEnabled'],
  ['Lastthird', 'lastThirdEnabled'],
] as const;

/** Monday first, as the Hifz page's days are. */
const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;

const MODE_LABEL: Record<PrayerAlertMode, TextKey> = {
  adhan: 'settings.alertModeAdhan',
  notification: 'settings.alertModeNotification',
  silent: 'settings.alertModeSilent',
};

export function PrayerSoundsSettingsScreen() {
  const { t, i18n } = useTranslation();
  /** The weekday being set, or null for every day. */
  const [day, setDay] = useState<number | null>(null);
  const { settings, updateSettings } = useAllPrayerSettings();
  const { palette } = useAppPalette();
  const adhanChosen = settings.notificationSound !== 'default';

  const choose = (key: string, mode: PrayerAlertMode) => {
    updateSettings({
      prayerAlertModes:
        day == null
          ? { ...settings.prayerAlertModes, [key]: mode }
          : withDayMode(key, day, mode, settings.prayerAlertModes, adhanChosen),
      // Picking a sound for a prayer while the master switch is off turns
      // it back on, exactly as the home row does; picking silent does not
      // switch off the other four.
      ...(!settings.notificationsEnabled && mode !== 'silent'
        ? { notificationsEnabled: true }
        : {}),
    });
  };

  const extraKeys = EXTRA_ROWS.filter(([, flag]) => settings[flag]).map(
    ([key]) => key,
  );

  const renderRow = (key: string) => {
    const shown = shownAlertMode(
      key,
      settings.prayerAlertModes,
      adhanChosen,
      settings.notificationsEnabled,
      day ?? undefined,
    );
    return (
      <View key={key} style={styles.row}>
        <Text style={[styles.name, { color: palette.text }]}>
          {t(keyUnder('prayer', key))}
        </Text>
        <View
          style={[styles.segments, { backgroundColor: palette.bg }]}
          accessibilityRole="radiogroup"
        >
          {modesFor(key).map(mode => {
            const on = mode === shown;
            return (
              <Pressable
                key={mode}
                onPress={() => choose(key, mode)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${t(keyUnder('prayer', key))}: ${t(
                  MODE_LABEL[mode],
                )}`}
                style={[
                  styles.segment,
                  on && { backgroundColor: palette.accent },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.segmentText,
                    { color: on ? palette.onAccent : palette.muted },
                  ]}
                >
                  {t(MODE_LABEL[mode])}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  };

  const short = weekdayNames(i18n.language, 'short');
  const long = weekdayNames(i18n.language, 'long');
  const hasOwn = (d: number) =>
    SALAH_KEYS.some(key => dayModeOf(key, settings.prayerAlertModes, d) != null);

  const renderDay = (d: number | null) => {
    const on = d === day;
    const own = d != null && hasOwn(d);
    const name = d == null ? t('dhikr.everyDay') : (long[d] ?? '');
    return (
      <Pressable
        key={d ?? 'every'}
        testID={`prayer-sounds-day-${d ?? 'every'}`}
        onPress={() => setDay(d)}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={own ? `${name}, ${t('settings.prayerSoundsDayOwn')}` : name}
        style={[
          styles.day,
          {
            backgroundColor: on ? palette.accentBg : 'transparent',
            borderColor: on ? palette.accentSolid : palette.border,
          },
        ]}
      >
        <Text style={[styles.dayText, { color: on ? palette.accentSolid : palette.text }]}>
          {d == null ? name : short[d]}
        </Text>
        {own ? <View style={[styles.dot, { backgroundColor: palette.accentSolid }]} /> : null}
      </Pressable>
    );
  };

  return (
    <SettingsPage>
      <View style={styles.days} accessibilityRole="radiogroup">
        {[null, ...WEEK].map(renderDay)}
      </View>
      <SettingsGroup footer={t(day == null ? 'settings.prayerSoundsFooter' : 'settings.prayerSoundsDayFooter')}>
        {SALAH_KEYS.map(renderRow)}
        {day != null && hasOwn(day) ? (
          <Pressable
            key="follow"
            testID="prayer-sounds-day-follow"
            accessibilityRole="button"
            onPress={() => updateSettings({ prayerAlertModes: withoutDayModes(day, settings.prayerAlertModes) })}
            style={styles.follow}
          >
            <Text style={[styles.name, { color: palette.accentSolid }]}>{t('settings.prayerSoundsDayFollow')}</Text>
          </Pressable>
        ) : null}
      </SettingsGroup>
      {day == null && extraKeys.length > 0 && (
        <SettingsGroup footer={t('settings.prayerSoundsExtrasFooter')}>
          {extraKeys.map(renderRow)}
        </SettingsGroup>
      )}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  name: { fontSize: TYPE.body.fontSize, fontWeight: '400' },
  segments: { flexDirection: 'row', borderRadius: 10, padding: 3 },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
  },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginBottom: SPACING.md },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  dayText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  follow: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACING.lg },
  segmentText: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
});
