import { HijriCalendarCard } from '../HijriCalendarCard';
import { RamadanDatesCard } from '../RamadanDatesCard';
import { SettingsPage } from '../SettingsPage';

/**
 * Settings → Prayer times → Calendar & Ramadan: which day of the Hijri
 * month it is, and when Ramadan begins and ends.
 *
 * Both were at the foot of the Prayer times page, under the source, the
 * method and the offsets — a page about where the clock times come from.
 * These are about the DATE. What Ramadan announces is under Notifications.
 */
export function CalendarSettingsScreen() {
  return (
    <SettingsPage>
      <HijriCalendarCard />
      <RamadanDatesCard />
    </SettingsPage>
  );
}
