/**
 * Mihrab Web offers no picture to share (`PICTURE_SHARING`): a page cannot
 * take one of itself, and each button that said it could ended in an error
 * or in nothing. The words are still shared.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { getStateFromPath } from '@react-navigation/native';

jest.mock('../src/config/webApp', () => ({ ...jest.requireActual('../src/config/webApp'), IS_WEB_APP: true }));
// The month's arrows ask for the whole of the settings; what is under test is beside them.
jest.mock('../src/components/ui/Stepper', () => ({ Stepper: () => null }));

import { PICTURE_SHARING } from '../src/config/features';
import { linking } from '../src/navigation/linking';
import { resolveThemePaletteForMode } from '../src/theme/appPalette';
import { MonthControls } from '../src/screens/month/MonthControls';

const src = (p: string) => fs.readFileSync(path.join(__dirname, '../src', p), 'utf8');

describe('in the browser', () => {
  it('there is no picture sharing', () => expect(PICTURE_SHARING).toBe(false));

  it('no address opens the card editor', () => {
    const state = getStateFromPath('card/4-4', linking.config as never);
    expect(JSON.stringify(state ?? null)).not.toContain('CardEditor');
  });

  it('the month has no shareable sheet to turn to', () => {
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(<MonthControls {...({ palette: resolveThemePaletteForMode({ appearance: 'light', useSystemDynamicTheme: false, pureBlackDark: false, appAccentId: 'green', appAccentCustomHex: '#22c55e' }, false), viewYear: 2026, viewMonth: 11, onPrev() {}, onNext() {}, onThisMonth() {}, onRefreshCache() {}, onToggleShareView() {} } as never as React.ComponentProps<typeof MonthControls>)} />);
    });
    const labels = r.root.findAll(n => n.props.accessibilityRole === 'button').map(n => n.props.accessibilityLabel);
    expect(labels).toContain('Refresh stored data');
    expect(labels).not.toContain('Shareable');
  });
});

describe('every way to a picture asks first', () => {
  // A new caller of the editor or the sheet has to say what the browser does.
  it.each([
    ['quran/mushaf/AyahActionSheet.tsx', "...(PICTURE_SHARING\n            ? ["],
    ['screens/QuranScreen.tsx', '...(DAILY_CARDS && PICTURE_SHARING'],
    ['screens/home/AyahOfDayCard.tsx', '{DAILY_CARDS && PICTURE_SHARING ? ('],
    ['screens/home/HadithOfDayCard.tsx', '{DAILY_CARDS && PICTURE_SHARING ? ('],
    ['screens/hadith/HadithReaderScreen.tsx', "const canPicture = !!item && Platform.OS !== 'web'"],
    ['screens/settings/pages/HelpMihrabSettingsScreen.tsx', '{PICTURE_SHARING ? ('],
    ['screens/MonthTimesScreen.tsx', 'useState(PICTURE_SHARING && route.params?.share === true)'],
  ])('%s', (file, gate) => expect(src(file)).toContain(gate));

  it('and there is no other', () => {
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name) && /(navigate|push)\(\s*'(CardEditor|ShareMonth)'|navigate\('MonthTimes', \{ share/.test(fs.readFileSync(p, 'utf8'))) found.push(path.relative(path.join(__dirname, '../src'), p));
      }
    };
    walk(path.join(__dirname, '../src'));
    expect(found.sort()).toEqual([
      'quran/mushaf/AyahActionSheet.tsx',
      'screens/QuranScreen.tsx',
      'screens/hadith/HadithReaderScreen.tsx',
      'screens/home/AyahOfDayCard.tsx',
      'screens/home/HadithOfDayCard.tsx',
      'screens/settings/pages/HelpMihrabSettingsScreen.tsx',
    ]);
  });
});
