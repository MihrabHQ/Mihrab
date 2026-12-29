/**
 * Prayer alerts: the master switch and the four questions that only
 * matter once it is on — which sound, which stream, how far ahead, and
 * whether the platform is going to let any of it through.
 *
 * This used to be the whole Notifications page: four unrelated families
 * in one scroll, seven hundred lines, and by the fourth heading nobody
 * had read the second. The extra times and the daily Qur'an reminders
 * now live on their own pages, reached from rows this page's screen
 * draws. What is left is one family, and it fits on a screen.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import notifee, { AndroidNotificationSetting } from '../../native/Alerts';
import { useNotificationsSettings, usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { getNotificationSoundOption } from '../../notifications/notificationSounds';
import { alertStayLabel } from './AlertStayModal';
import { requestNotificationPermission } from '../../notifications/requestNotificationAccess';
import { useAlertAccess } from '../../notifications/alertAccess';
import { openFullScreenAlarmSettings } from '../../native/FullScreenAlarm';
import { useFullScreenAlarmSwitch } from '../../notifications/useFullScreenAlarmSwitch';
import {
  SettingsGroup,
  SettingsLinkRow,
  SettingsToggleRow,
} from './SettingsGroup';
import { TYPE } from '../../theme/typography';
import { DAY_MODE_KEYS, SALAH_KEYS } from '../../settings/alertModes';
import { adhanVoiceOf } from '../../settings/adhanVoice';

type NotificationsCardProps = {
  onOpenSoundPicker: () => void;
  onOpenPreReminderPicker: () => void;
  onOpenAlertStayPicker: () => void;
  onOpenReminderSoundPicker: () => void;
  /**
   * The name of the reader's own reminder sound while it is the one in
   * use; null for the phone's tone (also when the file has gone).
   */
  reminderSoundName: string | null;
};

/**
 * The master toggle is async: it asks for the platform's permissions —
 * iOS notifications, Android POST_NOTIFICATIONS, and Android's exact
 * alarm settings page, which the adhan's AlarmManager schedule needs —
 * before flipping `notificationsEnabled` to true.
 */
function NotificationsCardImpl({
  onOpenSoundPicker,
  onOpenPreReminderPicker,
  onOpenAlertStayPicker,
  onOpenReminderSoundPicker,
  reminderSoundName,
}: NotificationsCardProps) {
  const { t } = useTranslation();
  // Subscribes only to the notifications slice (task #11).
  const { slice: settings, update: updateSettings } = useNotificationsSettings();
  const { palette } = useAppPalette();

  // Android: battery optimization defers or drops the AlarmManager alarms
  // the adhan rides on once nothing (e.g. the Live Activity's foreground
  // service) keeps the app exempt — "adhan never fires" on aggressive
  // shells (v2.7.40). Surface a fix-it row while the app is still
  // optimized, re-checked on foreground so it disappears right after the
  // user excludes the app.
  const [batteryOptimized, setBatteryOptimized] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let alive = true;
    const check = () => {
      notifee
        .isBatteryOptimizationEnabled()
        .then(v => {
          if (alive) setBatteryOptimized(v);
        })
        .catch(() => {});
    };
    check();
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  const fullScreenOn = settings.prayerAlertFullScreen;
  const {
    offered: alarmsOffered,
    blocked: fullScreenBlocked,
    toggle: onToggleFullScreen,
  } = useFullScreenAlarmSwitch(fullScreenOn, v =>
    updateSettings({ prayerAlertFullScreen: v }),
  );

  const selectedNotificationSound = useMemo(
    // The adhan in force: the chosen one, or the one a prayer set to Adhan
    // plays where none has been (settings/adhanVoice.ts).
    () => getNotificationSoundOption(adhanVoiceOf(settings.notificationSound)),
    [settings.notificationSound],
  );

  const onToggle = async (value: boolean) => {
    if (!value) {
      updateSettings({ notificationsEnabled: false });
      return;
    }
    // Shared with the onboarding step, which used to ask the same question
    // its own way and then throw the answer away — see
    // notifications/requestNotificationAccess.ts for what that cost.
    if (!(await requestNotificationPermission())) return;
    if (
      Platform.OS === 'android' &&
      typeof Platform.Version === 'number' &&
      Platform.Version >= 31
    ) {
      const nSettings = await notifee.getNotificationSettings();
      if (nSettings.android.alarm === AndroidNotificationSetting.DISABLED) {
        await notifee.openAlarmPermissionSettings();
      }
    }
    updateSettings({ notificationsEnabled: true });
  };

  const on = settings.notificationsEnabled;
  const refused = useAlertAccess(on) === 'off';
  const { prayerAlertModes } = usePrayerSettings('prayerAlertModes').settings;
  const adhanIsUsed = [...SALAH_KEYS, ...DAY_MODE_KEYS].some(key => prayerAlertModes[key] === 'adhan');

  // No heading on this group: the page is already called Notifications,
  // and a "NOTIFICATIONS" label under a "Notifications" title is a word
  // spent saying nothing. The groups that follow are the ones that need
  // naming.
  return (
    <SettingsGroup>
      <SettingsToggleRow
        title={t('settings.prayerAlerts')}
        help={t(Platform.OS === 'android' ? 'settings.prayerAlertsHelpAndroid' : 'settings.prayerAlertsHelp')}
        value={on}
        onValueChange={onToggle}
      />

      {/* The switch above is the reader's wish; this is the phone's answer,
          and with it no the wish does nothing. The first thing under it. */}
      {refused ? (
        <SettingsLinkRow
          testID="alerts-refused"
          title={t('settings.laNoNotifTitle')}
          help={t('settings.alertsRefusedHelp')}
          destructive
          onPress={() => void Linking.openSettings().catch(() => {})}
          accessory={
            <Text style={[styles.change, { color: palette.accentSolid }]}>
              {t('common.openSettings')}
            </Text>
          }
        />
      ) : null}

      {on && !refused && Platform.OS === 'android' && batteryOptimized ? (
        <SettingsLinkRow
          title={t('settings.batteryWarning', 'Alerts may be unreliable')}
          help={t(
            'settings.batteryWarningHelp',
            'Battery optimization can delay or silence adhan alerts while the app is closed. Tap to exclude Mihrab.',
          )}
          onPress={() => {
            notifee.openBatteryOptimizationSettings().catch(() => {});
          }}
          accessory={
            <Text style={[styles.change, { color: palette.accentSolid }]}>
              {t('common.change')}
            </Text>
          }
        />
      ) : null}

      {on ? (
        <SettingsLinkRow
          // WHICH adhan — whether a prayer plays it is the prayer's own
          // row (Prayer sounds). It was "Alert sound", with "Default
          // notification" in the list, and the two could disagree (#129).
          title={t('settings.alertModeAdhan', 'Adhan')}
          value={t(selectedNotificationSound.labelKey)}
          // It named an adhan while every prayer was on the plain alert, as if it would be heard.
          help={
            selectedNotificationSound.id !== 'default' && !adhanIsUsed
              ? t('settings.adhanUnused')
              : selectedNotificationSound.helpKey
                ? t(selectedNotificationSound.helpKey)
                : undefined
          }
          onPress={onOpenSoundPicker}
        />
      ) : null}

      {/* ANDROID ONLY, and deliberately so. iOS notification sounds obey
          the physical silent switch, and only Apple's Critical Alerts
          entitlement overrides that — granted to health and public-safety
          apps, not to us. A toggle here that did nothing on iPhone would
          be worse than its absence. See settings/types.ts. */}
      {on && Platform.OS === 'android' ? (
        <SettingsToggleRow
          title={t('settings.adhanAlarmStream')}
          help={t('settings.adhanAlarmStreamHelp')}
          value={settings.adhanUsesAlarmStream}
          onValueChange={v => updateSettings({ adhanUsesAlarmStream: v })}
        />
      ) : null}

      {/* ANDROID ONLY: there the adhan is the alert's own sound, and Log
          prayer, Snooze and a tap took the alert, and the adhan, away
          (keepAdhan.ts). iOS's notification sound is not the app's to hold. */}
      {on && Platform.OS === 'android' ? (
        <SettingsToggleRow
          testID="adhan-keeps-playing"
          title={t('settings.adhanKeepsPlaying', 'Keep the adhan playing')}
          help={t(
            'settings.adhanKeepsPlayingHelp',
            'Logging the prayer, snoozing it or opening the alert lets the adhan play on. The alert stays until you swipe it away, which stops the adhan.',
          )}
          value={settings.adhanKeepsPlaying}
          onValueChange={v => updateSettings({ adhanKeepsPlaying: v })}
        />
      ) : null}

      {/* ANDROID ONLY (issue #63). iOS has no full-screen notification an
          app like this may post. */}
      {on && alarmsOffered ? (
        <SettingsToggleRow
          title={t('settings.prayerAlertFullScreen')}
          help={t(
            Platform.OS === 'ios'
              ? 'settings.prayerAlertFullScreenHelpIos'
              : 'settings.prayerAlertFullScreenHelp',
          )}
          value={fullScreenOn}
          onValueChange={v => void onToggleFullScreen(v)}
        />
      ) : null}
      {/* Android's own page; an iPhone's alarm is the system's (#180). */}
      {on && alarmsOffered && fullScreenOn && Platform.OS === 'android' ? (
        <SettingsLinkRow
          testID="alert-stay"
          title={t('settings.prayerAlertStay')}
          value={alertStayLabel(t, settings.prayerAlertStay)}
          help={t('settings.prayerAlertStayHelp')}
          onPress={onOpenAlertStayPicker}
        />
      ) : null}
      {on && fullScreenOn && fullScreenBlocked ? (
        <SettingsLinkRow
          title={t('settings.prayerAlertFullScreenBlocked')}
          help={t(
            Platform.OS === 'ios'
              ? 'settings.prayerAlertFullScreenBlockedHelpIos'
              : 'settings.prayerAlertFullScreenBlockedHelp',
          )}
          onPress={() =>
            void (Platform.OS === 'ios'
              ? Linking.openSettings()
              : openFullScreenAlarmSettings())
          }
          accessory={
            <Text style={[styles.change, { color: palette.accentSolid }]}>
              {t('common.change')}
            </Text>
          }
        />
      ) : null}

      {on ? (
        <SettingsLinkRow
          title={t('settings.prePrayerReminder')}
          value={
            settings.prePrayerReminderMinutes === 0
              ? t('settings.prePrayerReminderOff')
              : t('settings.prePrayerReminderOption', {
                  count: settings.prePrayerReminderMinutes,
                })
          }
          help={t('settings.prePrayerReminderHelp')}
          onPress={onOpenPreReminderPicker}
        />
      ) : null}

      {/* Its sound (issue #165), only while there is a reminder to make one. */}
      {on && settings.prePrayerReminderMinutes > 0 ? (
        <SettingsLinkRow
          title={t('settings.prePrayerReminderSound')}
          value={reminderSoundName ?? t('settings.notificationSoundDefault')}
          help={t('settings.prePrayerReminderSoundHelp')}
          onPress={onOpenReminderSoundPicker}
        />
      ) : null}
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  change: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
});

export const NotificationsCard = memo(NotificationsCardImpl);
