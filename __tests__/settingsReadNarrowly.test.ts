import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const grep = (what: string) => {
  try {
    return execFileSync('git', ['grep', '-l', '--untracked', '-F', what, '--', 'src'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  } catch {
    return [];
  }
};

/**
 * Who reads every setting, and so draws again for each of them. The list may
 * only get shorter: a new reader names what it reads
 * (`usePrayerSettings('language')`), or asks at the press
 * (`usePrayerSettingsNow`).
 */
const WIDE = [
  'src/AppNavigationRoot.tsx',
  'src/screens/HomeScreen.tsx',
  'src/screens/LogScreen.tsx',
  'src/screens/month/useMonthTable.ts',
  'src/screens/settings/CalculationCard.tsx',
  'src/screens/settings/HijriCalendarCard.tsx',
  'src/screens/settings/pages/NotificationSettingsScreen.tsx',
  'src/screens/settings/pages/PrayerSoundsSettingsScreen.tsx',
  'src/screens/settings/pages/PrayerTimesSettingsScreen.tsx',
  'src/widget/syncWidgetUiHints.ts',
];

it('nobody new reads all the settings', () => {
  const now = grep('useAllPrayerSettings(').filter(f => f !== 'src/context/PrayerSettingsContext.tsx');
  expect(now.sort()).toEqual([...WIDE].sort());
});

it('no page is frozen while another is in front: React goes round in it without end (MainTabs.tsx)', () => {
  expect(grep('freezeOnBlur: true')).toEqual([]);
  expect(grep('react-freeze')).toEqual([]);
  expect(fs.readFileSync(path.join(ROOT, 'index.js'), 'utf8')).toContain('enableFreeze(false)');
});
