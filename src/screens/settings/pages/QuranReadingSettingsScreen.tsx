import { QuranWhileReadingCard } from '../QuranWhileReadingCard';
import { SettingsPage } from '../SettingsPage';

/** Settings → Quran → While you read. */
export function QuranReadingSettingsScreen() {
  return (
    <SettingsPage>
      <QuranWhileReadingCard />
    </SettingsPage>
  );
}
