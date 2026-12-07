import { QuranKhatmahCard } from '../QuranKhatmahCard';
import { SettingsPage } from '../SettingsPage';

/** Settings → Quran → Khatmah & bookmarks. */
export function QuranKhatmahSettingsScreen() {
  return (
    <SettingsPage>
      <QuranKhatmahCard />
    </SettingsPage>
  );
}
