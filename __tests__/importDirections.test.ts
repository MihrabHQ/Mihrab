/**
 * WHICH WAY AN IMPORT MAY POINT: a screen may use a component, a component may
 * use the logic, and never the other way. A piece of logic that imports a
 * screen drags it into the widgets, the car and the headless alert task, and
 * a component that imports one cannot be used without it.
 *
 * What pointed the wrong way on the day this was written (December 2026) is
 * listed by name. Take a line out when it is mended; a new one is a sign that
 * what is shared belongs in a file of its own, beside neither.
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'fs';
import path from 'path';

const SRC = path.join(__dirname, '..', 'src');
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : [],
  );

/** Where a relative import lands, from src/, without its ending. */
function target(from: string, spec: string): string {
  const p = path.join(path.dirname(from), spec);
  return existsSync(p) && statSync(p).isDirectory() ? path.join(p, 'index') : p;
}

type Layer = 'logic' | 'component' | 'screen' | 'navigation';
const RANK: Record<Layer, number> = { logic: 0, component: 1, screen: 2, navigation: 3 };

/** `file` is from src/ and may be without its ending. */
function layerOf(file: string): Layer {
  if (/^(navigation\/|AppNavigationRoot)/.test(file)) return 'navigation';
  if (/^screens\//.test(file) || /Screen(\.tsx)?$/.test(file)) return 'screen';
  if (/^components\//.test(file) || file.endsWith('.tsx')) return 'component';
  return 'logic';
}

/** The imports of `file` that point up, as "from > to". Types carry no code. */
function pointingUp(file: string, text: string): string[] {
  const out: string[] = [];
  const re = /(?:import|export)\s+(type\s+)?(?:[^;'"]*?from\s+)?'(\.[^']+)'|(?:require|import)\('(\.[^']+)'\)/g;
  for (const m of text.matchAll(re)) {
    if (m[1]) continue;
    const to = path.relative(SRC, target(path.join(SRC, file), m[2] ?? m[3]));
    const [a, b] = [layerOf(file), layerOf(to)];
    // Screens and the navigation around them know each other both ways: the
    // header, the tab bar's height, the way back.
    if (a === 'screen' && b === 'navigation') continue;
    if (b !== 'component' && RANK[b] > RANK[a]) out.push(`${file} > ${to}`);
    if (b === 'component' && a === 'logic' && !file.endsWith('/index.ts')) out.push(`${file} > ${to}`);
  }
  return out;
}

const KNOWN = `
components/ColorPickerModal.tsx > navigation/tabBarInset
components/ColorPickerModal.tsx > screens/settings/modalStyles
components/HeroLookPicker.tsx > screens/home/skyPaint
components/LayoutPicker.tsx > screens/home/skyPaint
components/ProviderPickerModal.tsx > navigation/tabBarInset
components/SkyMoodStrip.tsx > screens/home/skyPaint
context/PrayerSettingsContext.tsx > screens/home/dayWordsMemory
context/PrayerSettingsContext.tsx > screens/home/todayLayoutMemory
daily/BackgroundDownloadsSection.tsx > screens/settings/SettingsGroup
hadith/HadithDownloadsSection.tsx > screens/settings/SettingsGroup
notifications/adhanSafetyControls.ts > navigation/linking
notifications/fullScreenAlarm.ts > screens/home/moon
notifications/fullScreenAlarm.ts > screens/home/skyModel
notifications/notificationRoute.ts > navigation/linking
onboarding/OnboardingFlow.tsx > onboarding/screens/AlertsScreen
onboarding/OnboardingFlow.tsx > onboarding/screens/LocationScreen
onboarding/OnboardingFlow.tsx > onboarding/screens/MadhabScreen
onboarding/OnboardingFlow.tsx > onboarding/screens/PersonaliseScreen
onboarding/OnboardingFlow.tsx > onboarding/screens/ReadyScreen
onboarding/OnboardingFlow.tsx > onboarding/screens/SalamScreen
practice/PracticeStrip.tsx > navigation/KeepsSideways
quran/CompanionTextControls.tsx > navigation/tabBarInset
quran/MushafReader.tsx > navigation/TopActivity
quran/OngoingDownloads.tsx > screens/settings/SettingsGroup
quran/RiwayahDownloadSection.tsx > screens/settings/SettingsGroup
quran/audio/ReciterPickerSheet.tsx > navigation/tabBarInset
quran/mushafReaderCore.tsx > navigation/systemBarSurface
quran/readerMarks.ts > navigation/resumeWhereLeft
quran/recite/mushafReview.tsx > screens/quran/HifzEntry
quran/useFootRoom.ts > navigation/tabBarInset
theme/skyTheme.ts > screens/home/skyModel
widget/widgetSkySchedule.ts > screens/home/skyModel
`.trim().split('\n');

describe('imports point one way', () => {
  it('nothing new points from the logic up to a component, or from either to a screen', () => {
    const now = [...new Set(walk(SRC).flatMap(f => pointingUp(path.relative(SRC, f), readFileSync(f, 'utf8'))))].sort();
    expect(now.filter(x => !KNOWN.includes(x))).toEqual([]);
    // One that was mended leaves the list, so that it cannot come back.
    expect(KNOWN.filter(x => !now.includes(x))).toEqual([]);
  });

  it('sees each kind', () => {
    expect(pointingUp('components/Bad.tsx', "import { a } from '../screens/HomeScreen';")).toEqual([
      'components/Bad.tsx > screens/HomeScreen',
    ]);
    expect(pointingUp('prayer/bad.ts', "const x = require('../components/ui/Card');")).toEqual([
      'prayer/bad.ts > components/ui/Card',
    ]);
    expect(pointingUp('prayer/fine.ts', "import type { A } from '../screens/HomeScreen';")).toEqual([]);
    expect(pointingUp('screens/Fine.tsx', "import { Card } from '../components/ui';")).toEqual([]);
  });
});
