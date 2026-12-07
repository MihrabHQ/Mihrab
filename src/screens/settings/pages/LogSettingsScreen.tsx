import { LogRemindersGroup } from '../LogRemindersGroup';
import { SettingsPage } from '../SettingsPage';

/**
 * Settings → Log. How the Log counts — a late log, an excused day — and its
 * one reminder.
 *
 * These were a group at the foot of Notifications, where two of the three
 * do not belong: they change what the Log records, and announce nothing.
 * The Log has a tab; now it has a page here as the Qur'an and the Hadith do.
 */
export function LogSettingsScreen() {
  return (
    <SettingsPage>
      <LogRemindersGroup />
    </SettingsPage>
  );
}
