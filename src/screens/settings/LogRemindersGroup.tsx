/**
 * Settings → Notifications: the end-of-day log prompt, and how a log made
 * from a notification is timed.
 *
 * Both sat on the Additional times page. That page went to Prayer times,
 * where it belongs; these two are about notifications and stayed. The
 * end-of-day switch also lives on the Log screen, beside what it affects.
 *
 * And the opt-in for excused days (docs/ramadan-excused-plan.md §4.6, T13),
 * the same switch as in the Log's options; it lives in the encrypted
 * excused store, not in settings.
 */
import { useTranslation } from 'react-i18next';
import { useNotificationsSettings } from '../../context/PrayerSettingsContext';
import { ensureNotifPermission } from '../../notifications/ensureNotifPermission';
import { SettingsGroup, SettingsToggleRow } from './SettingsGroup';
import { usePracticeHistory } from '../../practice/practiceStore';
import { setExcusedPreferences } from '../../excused/excusedStore';

export function LogRemindersGroup() {
  const { t } = useTranslation();
  const { slice: settings, update: updateSettings } = useNotificationsSettings();
  const practice = usePracticeHistory();

  const onToggleEndOfDayLog = async (value: boolean) => {
    if (!value) {
      updateSettings({ endOfDayLogReminderEnabled: false });
      return;
    }
    if (!(await ensureNotifPermission())) return;
    updateSettings({ endOfDayLogReminderEnabled: true });
  };

  return (
    <SettingsGroup>
      <SettingsToggleRow
        title={t('settings.endOfDayLog')}
        help={t('settings.endOfDayLogHelp')}
        value={settings.endOfDayLogReminderEnabled}
        onValueChange={onToggleEndOfDayLog}
      />
      {/* Issue #74, off by default: a log made from outside the app
          takes the clock's answer — see journal/logTiming. */}
      <SettingsToggleRow
        title={t('settings.logLateByClock')}
        help={t('settings.logLateByClockHelp')}
        value={settings.logLateByClock}
        onValueChange={v => updateSettings({ logLateByClock: v })}
      />
      {/* On by default: a prayer logged as prayed takes its snoozed
          reminder, its iqamah alert and its quiet with it
          (notifications/prayedLeftovers). */}
      <SettingsToggleRow
        title={t('settings.clearAlertsWhenPrayed')}
        help={t('settings.clearAlertsWhenPrayedHelp')}
        value={settings.clearAlertsWhenPrayed}
        onValueChange={v => updateSettings({ clearAlertsWhenPrayed: v })}
      />
      {/* On by default: a small notice with a dua, or the reward, for what
          was just logged (moments/). The check's own animation is not this
          switch's: it follows the system's Reduce Motion. */}
      <SettingsToggleRow
        title={t('settings.duaWhenLogged')}
        help={t('settings.duaWhenLoggedHelp')}
        value={settings.duaWhenLogged}
        onValueChange={v => updateSettings({ duaWhenLogged: v })}
      />
      {practice.hydrated ? (
        <SettingsToggleRow
          title={t('excused.optIn', 'Excused days')}
          help={t('excused.optInHelp')}
          value={practice.excused.enabled}
          onValueChange={v => void setExcusedPreferences({ enabled: v })}
        />
      ) : null}
    </SettingsGroup>
  );
}
