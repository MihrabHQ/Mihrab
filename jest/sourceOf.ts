import { readFileSync } from 'fs';
import path from 'path';

/** Files a large one was split into, for the tests that read a screen's code whole. */
const PARTS: Record<string, readonly string[]> = {
  'src/quran/MushafPhoneReader.tsx': [
    'src/quran/PhonePageItem.tsx',
    'src/quran/phoneReaderRooms.ts',
    'src/quran/useTouchLock.tsx',
  ],
  'src/quran/mushafReaderCore.tsx': [
    'src/quran/mushafReaderBars.tsx',
  ],
  'src/screens/LogScreen.tsx': [
    'src/screens/log/logScreenParts.ts',
    'src/screens/log/useDaySwipe.ts',
    'src/screens/log/useLogRecords.ts',
    'src/screens/log/useSunnahTaps.ts',
    'src/screens/log/useLogStats.ts',
    'src/screens/log/useLogDayTimes.ts',
    'src/screens/log/useBackfill.ts',
  ],
  'src/screens/QuranScreen.tsx': [
    'src/screens/quran/quranScreenParts.tsx',
    'src/screens/quran/useQuranTabTexts.ts',
    'src/screens/quran/useQuranTabRows.ts',
    'src/screens/quran/useQuranTabTop.ts',
  ],
  'src/screens/quran/TranslationSurahScreen.tsx': [
    'src/screens/quran/translationSurahParts.tsx',
    'src/screens/quran/useOwnRiwayah.ts',
    'src/screens/quran/useReviewGrade.ts',
    'src/screens/quran/useRowWindow.ts',
  ],
  'src/quran/mushaf/AyahActionSheet.tsx': [
    'src/quran/mushaf/ayahActionSheetParts.tsx',
  ],
  'src/hooks/usePrayerDay.ts': [
    'src/hooks/prayerDayState.ts',
  ],
  'src/screens/home/TodayCard.tsx': [
    'src/screens/home/todayCardParts.tsx',
    'src/screens/home/useSpentDay.ts',
    'src/screens/home/useTableHeight.ts',
    'src/screens/home/useDayPager.ts',
    'src/screens/home/useAlertModes.ts',
    'src/screens/home/useRowLog.ts',
    'src/screens/home/useSwipeUp.ts',
  ],
  'src/screens/HomeScreen.tsx': [
    'src/screens/home/homeScreenStyles.ts',
    'src/screens/home/useHomeRefresh.ts',
    'src/screens/home/useHomeNotes.ts',
    'src/screens/home/useTodayView.ts',
    'src/screens/home/useHeroNotes.ts',
    'src/screens/home/useDayWords.ts',
    'src/screens/home/useHomeDoors.ts',
    'src/screens/home/ramadanLead.ts',
  ],
  'src/screens/home/HeroToday.tsx': [
    'src/screens/home/heroTodayParts.tsx',
    'src/screens/home/useLaunchRun.ts',
    'src/screens/home/useHeroInks.ts',
  ],
  'src/screens/quran/TilawahScreen.tsx': [
    'src/screens/quran/useTilawahPlayer.ts',
    'src/screens/quran/SurahListenRow.tsx',
    'src/screens/quran/tilawahParts.tsx',
    'src/screens/quran/useSleepTimer.ts',
    'src/screens/quran/useSurahBar.ts',
  ],
};

/** A file's code, and that of the files split off it, by its path from the project's root. */
export const sourceOf = (file: string): string =>
  [file, ...(PARTS[file] ?? [])].map(f => readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
