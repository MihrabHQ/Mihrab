/**
 * Arabic stays against the right edge when the app itself is right to left
 * (issue #176).
 *
 * A dua's Arabic was set `textAlign: 'right'`. In English that is the right
 * edge; with the app in Arabic or Urdu it was the left one, because React
 * Native mirrors the word with the layout on both phones: iOS in
 * `RCTResolveTextAlignment`, Android in `TextLayoutManager.getTextAlignment`,
 * where Arabic in a right-to-left paragraph set `right` is ALIGN_OPPOSITE.
 * `ownSideAlign` (i18n/foreignText.ts) says the word that lands on the
 * text's own side.
 */
import * as React from 'react';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { StyleSheet } from 'react-native';
import { renderApp, screen } from '../jest/render';
import { sourceOf } from '../jest/sourceOf';
import { duasByCategory } from '../src/duas/duas';
import { ArabicUiScope } from '../src/i18n/ArabicUiScope';
import { DuasScreen } from '../src/screens/DuasScreen';

// No navigator is mounted here.
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useScrollToTop: () => {},
  useNavigation: () => ({ navigate: () => {} }),
}));
jest.mock('../src/navigation/useAndroidSubScreenBack', () => ({ useAndroidSubScreenBack: () => {} }));
jest.mock('../src/navigation/tabBarInset', () => ({ useTabBarInset: () => 0, useMinimalUi: () => false }));

/** The edge a phone puts an Arabic line on: the two words trade places in a right-to-left layout. */
const edgeOnPhone = (align: unknown, layoutRtl: boolean) =>
  layoutRtl ? { left: 'right', right: 'left' }[align as 'left' | 'right'] : align;

const dua = duasByCategory('morning').find(d => !d.parts)!;
const duaAlign = () => StyleSheet.flatten(screen.getByLabelText(dua.arabic).props.style).textAlign;
const page = <DuasScreen route={{ params: { category: 'morning' } }} />;

describe('a dua’s Arabic is against the right edge', () => {
  it.each([
    ['en', false],
    ['ar', true],
    ['ur', true],
  ] as const)('with the app in %s', async (language, layoutRtl) => {
    await renderApp(page, { settings: { language } });
    expect(edgeOnPhone(duaAlign(), layoutRtl)).toBe('right');
  });

  it('on the Dhikr pages in Arabic over an app in English', async () => {
    await renderApp(<ArabicUiScope on>{page}</ArabicUiScope>);
    expect(edgeOnPhone(duaAlign(), true)).toBe('right');
  });
});

describe('everywhere else', () => {
  const SRC = path.join(__dirname, '..', 'src');
  const files = (readdirSync(SRC, { recursive: true }) as string[])
    .filter(f => /\.tsx?$/.test(f) && !f.startsWith('dev'));

  it('no style that runs right to left names a fixed side', () => {
    const fixed = files.flatMap(f =>
      (readFileSync(path.join(SRC, f), 'utf8').match(/\w+: \{[^{}]*\}/g) ?? [])
        .filter(s => /writingDirection: 'rtl'/.test(s) && /textAlign: '(left|right)'/.test(s))
        .map(s => `${f}: ${s.slice(0, s.indexOf(':'))}`),
    );
    expect(fixed).toEqual([]);
  });

  // Left out altogether, the line would follow the layout instead.
  it.each([
    'src/screens/DuasScreen.tsx',
    'src/screens/QuranScreen.tsx',
    'src/screens/home/AyahOfDayCard.tsx',
    'src/screens/quran/HifzTestScreen.tsx',
    'src/quran/CompanionTextControls.tsx',
    'src/quran/mushaf/AyahActionSheet.tsx',
    'src/quran/tajweed/TajweedAyahSection.tsx',
  ])('%s asks for the text’s own side', file => {
    expect(sourceOf(file)).toMatch(/ownSideAlign\(true, /);
  });
});
