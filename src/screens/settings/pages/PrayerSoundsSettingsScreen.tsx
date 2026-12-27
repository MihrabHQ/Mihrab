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
 * Above the prayers are "Every day", which is the choice described above,
 * and the seven days. Days are picked, several at a time: ʿAṣr silent on
 * Fridays is one day and one tap, and quiet prayers at an office are Monday
 * to Friday and one tap for each prayer, not five. The rows then say what
 * the picked days have, and none of the three where they differ. A prayer
 * left alone follows every day's, and choosing every day's again puts it
 * back to following. On "Every day" each prayer names the days it differs
 * on, so a choice made months ago is read and not looked for.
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
  dayExceptions,
  dayModeOf,
  modeOnDays,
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
  /** The weekdays being set; none: every day. */
  const [days, setDays] = useState<readonly number[]>([]);
  const some = days.length > 0;
  const { settings, updateSettings } = useAllPrayerSettings();
  const { palette } = useAppPalette();
  const adhanChosen = settings.notificationSound !== 'default';

  const choose = (key: string, mode: PrayerAlertMode) => {
    updateSettings({
      prayerAlertModes:
        some
          ? days.reduce((modes, d) => withDayMode(key, d, mode, modes, adhanChosen), settings.prayerAlertModes)
          : { ...settings.prayerAlertModes, [key]: mode },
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

  const short = weekdayNames(i18n.language, 'short');
  const long = weekdayNames(i18n.language, 'long');
  const own = (d: number) =>
    SALAH_KEYS.some(key => dayModeOf(key, settings.prayerAlertModes, d) != null);

  const renderRow = (key: string) => {
    const shown =
      some && settings.notificationsEnabled
        ? modeOnDays(key, days, settings.prayerAlertModes, adhanChosen)
        : shownAlertMode(
            key,
            settings.prayerAlertModes,
            adhanChosen,
            settings.notificationsEnabled,
          );
    // On "Every day" the days it differs on; on picked days, which of them
    // has what, where they are not all the same.
    const differs =
      !settings.notificationsEnabled || (some && shown != null)
        ? []
        : dayExceptions(key, settings.prayerAlertModes, adhanChosen, some ? days : WEEK);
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
        {differs.map(e => (
          <Text
            key={e.mode}
            testID={`prayer-sounds-differs-${key}`}
            style={[styles.differs, { color: palette.muted }]}
          >
            {`${e.days.map(d => short[d]).join(' · ')}: ${t(MODE_LABEL[e.mode])}`}
          </Text>
        ))}
      </View>
    );
  };

  const everyDay = t('dhikr.everyDay');
  // Tinted, as the days of a reminder are: the solid accent below is the sound's.
  const picked = { backgroundColor: palette.accentBg, borderColor: palette.accentSolid };
  const toggleDay = (d: number) =>
    setDays(was => WEEK.filter(x => (x === d ? !was.includes(d) : was.includes(x))));

  return (
    <SettingsPage>
      <View style={styles.pick}>
        <Pressable
          testID="prayer-sounds-day-every"
          onPress={() => setDays([])}
          accessibilityRole="button"
          accessibilityState={{ selected: !some }}
          accessibilityLabel={everyDay}
          style={[styles.day, some ? { borderColor: palette.border } : picked]}
        >
          <Text style={[styles.dayText, { color: some ? palette.text : palette.accentSolid }]}>{everyDay}</Text>
        </Pressable>
        <View style={styles.week}>
          {WEEK.map(d => {
            const on = days.includes(d);
            const name = long[d] ?? '';
            return (
              <Pressable
                key={d}
                testID={`prayer-sounds-day-${d}`}
                onPress={() => toggleDay(d)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={own(d) ? `${name}, ${t('settings.prayerSoundsDayOwn')}` : name}
                style={[
                  styles.day,
                  styles.weekday,
                  on ? picked : { borderColor: palette.border },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.dayText, { color: on ? palette.accentSolid : palette.text }]}
                >
                  {short[d]}
                </Text>
                {own(d) ? <View style={[styles.dot, { backgroundColor: palette.accentSolid }]} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
      <SettingsGroup
        footer={t(some ? 'settings.prayerSoundsDayFooter' : 'settings.prayerSoundsFooter')}
      >
        {SALAH_KEYS.map(renderRow)}
        {days.some(own) ? (
          <Pressable
            key="follow"
            testID="prayer-sounds-day-follow"
            accessibilityRole="button"
            onPress={() =>
              updateSettings({
                prayerAlertModes: days.reduce((modes, d) => withoutDayModes(d, modes), settings.prayerAlertModes),
              })
            }
            style={styles.follow}
          >
            <Text style={[styles.name, { color: palette.accentSolid }]}>{t('settings.prayerSoundsDayFollow')}</Text>
          </Pressable>
        ) : null}
      </SettingsGroup>
      {!some && extraKeys.length > 0 && (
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
  pick: { gap: SPACING.sm, marginBottom: SPACING.lg },
  // One line where the seven fit; a second, never a shortened name, where
  // they do not (Arabic's whole names, large text).
  week: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  day: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  weekday: { flexGrow: 1, minWidth: 42 },
  dayText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  // Under the name and out of its way: the name stays where the others' are.
  dot: { position: 'absolute', bottom: 5, width: 5, height: 5, borderRadius: RADIUS.full },
  differs: { fontSize: TYPE.footnote.fontSize },
  follow: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACING.lg },
  segmentText: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
});
