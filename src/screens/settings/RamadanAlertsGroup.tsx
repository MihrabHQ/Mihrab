/**
 * Settings → Notifications → Ramadan (docs/ramadan-excused-plan.md T8).
 *
 * The two questions are on by default and never ask for permission (D14):
 * they are sent only where notifications are already allowed, and the help
 * line says so. Every other switch asks for permission when it is turned
 * on, like the end-of-day prompt (`LogRemindersGroup`).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNotificationsSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ensureNotifPermission } from '../../notifications/ensureNotifPermission';
import { SUHOOR_LEAD_OPTIONS, coerceSuhoorLead } from '../../ramadan/ramadanAlertPlan';
import type { PrayerAppSettings } from '../../settings/types';
import { MinutesPickerModal } from './MinutesPickerModal';
import { SettingsGroup, SettingsNavRow, SettingsToggleRow } from './SettingsGroup';

type Switch = 'ramadanFastLogAlert' | 'ramadanSuhoorAlert' | 'ramadanOddNightAlert' | 'fastMakeUpReminder';

export function RamadanAlertsGroup() {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { slice: settings, update } = useNotificationsSettings();
  const [leadOpen, setLeadOpen] = useState(false);

  const onToggle = async (key: Switch, value: boolean) => {
    if (value && !(await ensureNotifPermission())) return;
    update({ [key]: value } as Partial<PrayerAppSettings>);
  };
  const lead = coerceSuhoorLead(settings.ramadanSuhoorLeadMinutes);

  return (
    <SettingsGroup title={t('settings.ramadanAlerts', 'Ramadan')}>
      <SettingsToggleRow
        title={t('settings.ramadanAskNotify', 'Ramadan questions')}
        help={t('settings.ramadanAskNotifyHelp')}
        value={settings.ramadanAskNotify}
        onValueChange={v => update({ ramadanAskNotify: v })}
      />
      <SettingsToggleRow
        title={t('settings.ramadanFastLogAlert', 'Log the day’s fast')}
        help={t('settings.ramadanFastLogAlertHelp')}
        value={settings.ramadanFastLogAlert}
        onValueChange={v => onToggle('ramadanFastLogAlert', v)}
      />
      <SettingsToggleRow
        title={t('settings.ramadanSuhoorAlert', 'Suhoor')}
        help={t('settings.ramadanSuhoorAlertHelp')}
        value={settings.ramadanSuhoorAlert}
        onValueChange={v => onToggle('ramadanSuhoorAlert', v)}
      />
      {settings.ramadanSuhoorAlert ? (
        <SettingsNavRow
          title={t('settings.ramadanSuhoorLead', 'Before Imsak')}
          subtitle={t('settings.ramadanSuhoorLeadValue', { minutes: lead })}
          onPress={() => setLeadOpen(true)}
        />
      ) : null}
      <SettingsToggleRow
        title={t('settings.ramadanOddNightAlert', 'Odd nights')}
        help={t('settings.ramadanOddNightAlertHelp')}
        value={settings.ramadanOddNightAlert}
        onValueChange={v => onToggle('ramadanOddNightAlert', v)}
      />
      <SettingsToggleRow
        title={t('settings.fastMakeUpReminder', 'Fasts to make up')}
        help={t('settings.fastMakeUpReminderHelp')}
        value={settings.fastMakeUpReminder}
        onValueChange={v => onToggle('fastMakeUpReminder', v)}
      />
      {leadOpen ? (
        <MinutesPickerModal
          visible
          title={t('settings.ramadanSuhoorLead', 'Before Imsak')}
          options={SUHOOR_LEAD_OPTIONS}
          current={lead}
          palette={palette}
          onSelect={minutes => update({ ramadanSuhoorLeadMinutes: minutes })}
          onClose={() => setLeadOpen(false)}
        />
      ) : null}
    </SettingsGroup>
  );
}
