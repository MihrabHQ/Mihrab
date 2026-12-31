/** The switch of Settings › Daily reminders for the morning's or the evening's duas, where those duas are. */
import { useTranslation } from 'react-i18next';
import { usePrayerSettingsOrDefaults } from '../../context/PrayerSettingsContext';
import type { DuaReminderKind } from '../../notifications/duaReminders';
import { ensureNotifPermission } from '../../notifications/ensureNotifPermission';
import { SettingsToggleRow } from '../settings/SettingsGroup';

const KEY = { morning: 'morningDuaReminderEnabled', evening: 'eveningDuaReminderEnabled' } as const;

export const hasDuaReminder = (group: string): group is DuaReminderKind => group in KEY;

export function DuaReminderRow({ kind }: { kind: DuaReminderKind }) {
  const { t } = useTranslation();
  const { settings, updateSettings } = usePrayerSettingsOrDefaults();
  return (
    <SettingsToggleRow
      title={t(`duas.remind.${kind}`)}
      help={t(`duaReminders.${kind}Help`)}
      value={settings[KEY[kind]]}
      onValueChange={async on => {
        // Asked for only as it is turned on, and no promise made without it.
        if (on && !(await ensureNotifPermission())) return;
        updateSettings({ [KEY[kind]]: on });
      }}
      testID={`duas-remind-${kind}`}
    />
  );
}
