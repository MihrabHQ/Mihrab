import { readFileSync } from 'fs';
import path from 'path';

/** Files a large one was split into, for the tests that read a screen's code whole. */
const PARTS: Record<string, readonly string[]> = {
  'src/quran/MushafPhoneReader.tsx': ['src/quran/PhonePageItem.tsx'],
  'src/quran/mushafReaderCore.tsx': ['src/quran/mushafReaderBars.tsx'],
  'src/screens/LogScreen.tsx': ['src/screens/log/logScreenParts.ts'],
  'src/screens/QuranScreen.tsx': ['src/screens/quran/quranScreenParts.tsx'],
  'src/screens/quran/TranslationSurahScreen.tsx': ['src/screens/quran/translationSurahParts.tsx'],
  'src/quran/mushaf/AyahActionSheet.tsx': ['src/quran/mushaf/ayahActionSheetParts.tsx'],
  'src/hooks/usePrayerDay.ts': ['src/hooks/prayerDayState.ts'],
  'src/screens/home/TodayCard.tsx': ['src/screens/home/todayCardParts.tsx'],
};

/** A file's code, and that of the files split off it, by its path from the project's root. */
export const sourceOf = (file: string): string =>
  [file, ...(PARTS[file] ?? [])].map(f => readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
