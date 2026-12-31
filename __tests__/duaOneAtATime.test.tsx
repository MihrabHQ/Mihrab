/**
 * A group of duas read one at a time, and what a card offers beside the
 * Arabic: the hadith button, and no buttons at all where the reader wants none.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestInstance } from '../jest/tree';
import type { PrayerAppSettings } from '../src/settings/types';

let mockSettings: Partial<PrayerAppSettings> = {};
const mockShown = new Set<() => void>();
jest.mock('../src/context/PrayerSettingsContext', () => {
  const useSettings = () => {
    const { useEffect, useState } = jest.requireActual<typeof import('react')>('react');
    const [, tick] = useState(0);
    useEffect(() => {
      const again = () => tick(n => n + 1);
      mockShown.add(again);
      return () => void mockShown.delete(again);
    }, []);
    return {
      settings: { ...jest.requireActual('../src/settings/types').DEFAULT_SETTINGS, ...mockSettings },
      hydrated: true,
      updateSettings: (patch: Partial<PrayerAppSettings>) => {
        mockSettings = { ...mockSettings, ...patch };
        mockShown.forEach(again => again());
      },
    };
  };
  return { usePrayerSettingsOrDefaults: useSettings, usePrayerSettings: useSettings };
});
jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (k: string, d?: unknown) =>
      k === 'hadith.position'
        ? `${(d as { n: number }).n} of ${(d as { total: number }).total}`
        : typeof d === 'string'
          ? d
          : (d as { defaultValue?: string })?.defaultValue ?? k,
    i18n: { language: 'en', dir: () => 'ltr' },
  }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useScrollToTop: () => {},
  useNavigation: () => ({ navigate: () => {} }),
}));
jest.mock('../src/navigation/useAndroidSubScreenBack', () => ({ useAndroidSubScreenBack: () => {} }));
jest.mock('../src/navigation/tabBarInset', () => ({ useTabBarInset: () => 0 }));
jest.mock('../src/navigation/useTabPageTop', () => ({ useTabPageTop: () => 12 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { DuasScreen } from '../src/screens/DuasScreen';
import { DUAS, duasByCategory } from '../src/duas/duas';
import { arrange, moved } from '../src/duas/duaOrder';
import { partsOf } from '../src/duas/duaParts';
import { updateHadithRecord } from '../src/hadith/hadithStore';
import { EMPTY_HADITH_RECORD } from '../src/hadith/hadithRecord';
import DUA_ENTRIES from '../src/duas/duaEntries.json';
import WITHHELD from '../src/hadith/withheld.json';

const words = (n: ReactTestInstance): string => n.children.map(c => (typeof c === 'string' ? c : words(c))).join('');
const button = (root: ReactTestInstance, label: string) =>
  root.findAll(n => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || words(n) === label))[0];
const press = (root: ReactTestInstance, label: string) => {
  const b = button(root, label);
  if (!b) throw new Error(`no button "${label}"`);
  act(() => b.props.onPress());
};
const open = (category: string) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<DuasScreen route={{ params: { category } }} />);
  });
  return tree.root;
};
const morning = duasByCategory('morning');

beforeEach(() => {
  mockSettings = {};
});

test('one dua is on the page, the bar says which, and Next goes on', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  expect(words(root)).toContain(`1 of ${morning.length}`);
  expect(words(root)).toContain(morning[0]!.titleEn);
  expect(words(root)).not.toContain(morning[1]!.titleEn);
  press(root, 'duas.next');
  expect(words(root)).toContain(`2 of ${morning.length}`);
  expect(words(root)).toContain(morning[1]!.titleEn);
  expect(words(root)).not.toContain(morning[0]!.titleEn);
  press(root, 'Previous');
  expect(words(root)).toContain(`1 of ${morning.length}`);
});

test('the list is one tap away, and the way back to it is kept', () => {
  const root = open('morning');
  expect(words(root)).toContain(morning[1]!.titleEn);
  press(root, 'duas.oneAtATime');
  expect(mockSettings.duaOneAtATime).toBe(true);
  expect(words(root)).not.toContain(morning[1]!.titleEn);
  press(root, 'duas.asList');
  expect(mockSettings.duaOneAtATime).toBe(false);
  expect(words(root)).toContain(morning[1]!.titleEn);
});

test('the count is the dua on the page, and a finished group begins again uncounted', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  const at = morning.findIndex(d => (d.repeat ?? 0) > 1 && !d.parts);
  for (let i = 0; i < at; i++) press(root, 'duas.next');
  press(root, 'Tap to count');
  expect(words(button(root, 'Tap to count')!)).toBe(`1/ ${morning[at]!.repeat}`);
  for (let i = at; i < morning.length - 1; i++) press(root, 'duas.next');
  press(root, 'common.done');
  press(root, 'duas.cat.morning');
  expect(words(root)).toContain(`1 of ${morning.length}`);
  for (let i = 0; i < at; i++) press(root, 'duas.next');
  expect(words(button(root, 'Tap to count')!)).toBe(`0/ ${morning[at]!.repeat}`);
});

test('a part of a long group is gone to, one at a time as well', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('prayer');
  press(root, 'duas.part.bowing');
  expect(words(root)).toContain('11 of ');
});

test('a hadith button only where there is a hadith, and none where buttons are hidden', () => {
  const root = open('morning');
  const chips = () => root.findAll(n => typeof n.props.onPress === 'function' && /^dua-hadith-/.test(String(n.props.testID)));
  const ids = new Set(chips().map(n => String(n.props.testID).slice('dua-hadith-'.length)));
  expect([...ids].sort()).toEqual(morning.filter(d => d.id in DUA_ENTRIES).map(d => d.id).sort());
  press(root, 'duas.hideButtons');
  expect(chips()).toHaveLength(0);
  expect(root.findAll(n => /^dua-(say|mean)-/.test(String(n.props.testID)))).toHaveLength(0);
});

test('every entry is of a dua there is, and is not one the app withholds', () => {
  const duas = new Set(DUAS.map(d => d.id));
  for (const [id, entries] of Object.entries(DUA_ENTRIES)) {
    expect(duas).toContain(id);
    expect(new Set(entries).size).toBe(entries.length);
    for (const e of entries) expect(WITHHELD.henc).not.toContain(e);
  }
});

const of = (...ids: string[]) => ids.map(id => ({ id }));
const ids = (duas: { id: string }[]) => duas.map(d => d.id).join('');

test('an order holds what is there: a dua it does not name comes after the one it follows', () => {
  expect(ids(arrange(of('a', 'b', 'c'), undefined))).toBe('abc');
  expect(ids(arrange(of('a', 'b', 'c'), ['c', 'a', 'b']))).toBe('cab');
  expect(ids(arrange(of('a', 'x', 'b', 'c'), ['c', 'a', 'b', 'gone', 'a']))).toBe('caxb');
  expect(ids(arrange(of('new', 'a', 'b'), ['b', 'a']))).toBe('newba');
  expect(moved(['a', 'b', 'c'], 'c', 'top')).toEqual(['c', 'a', 'b']);
  expect(moved(['a', 'b', 'c'], 'b', 'up')).toEqual(['b', 'a', 'c']);
  expect(moved(['a', 'b', 'c'], 'b', 'down')).toEqual(['a', 'c', 'b']);
  expect(moved(['a', 'b'], 'a', 'up')).toEqual(['a', 'b']);
  expect(moved(['a', 'b'], 'b', 'down')).toEqual(['a', 'b']);
});

describe('the reader’s own order', () => {
  const tap = async (root: ReactTestInstance, id: string) => {
    const b = root.findAll(n => n.props.testID === id && typeof n.props.onPress === 'function')[0]!;
    await act(async () => b.props.onPress());
  };
  const rows = (root: ReactTestInstance) => {
    const seen = root.findAll(n => /^dua-top-/.test(String(n.props.testID))).map(n => String(n.props.testID).slice('dua-top-'.length));
    return [...new Set(seen)];
  };
  beforeEach(async () => {
    await act(async () => void (await updateHadithRecord(() => EMPTY_HADITH_RECORD)));
  });

  test('is the order it is read in, one at a time as well, until it is put back', async () => {
    mockSettings = { duaOneAtATime: true };
    const root = open('morning');
    press(root, 'duas.next');
    press(root, 'duas.asList');
    press(root, 'duas.changeOrder');
    const third = morning[2]!;
    await tap(root, `dua-top-${third.id}`);
    expect(rows(root).slice(0, 3)).toEqual([third.id, morning[0]!.id, morning[1]!.id]);
    press(root, 'common.done');
    press(root, 'duas.oneAtATime');
    expect(words(root)).toContain(third.titleEn);
    expect(words(root)).not.toContain(morning[0]!.titleEn);
    press(root, 'duas.asList');
    press(root, 'duas.changeOrder');
    await act(async () => button(root, 'duas.standardOrder')!.props.onPress());
    expect(rows(root)).toEqual(morning.map(d => d.id));
  });

  test('keeps a long group’s parts, and moves a dua within its own', async () => {
    const root = open('prayer');
    press(root, 'duas.changeOrder');
    const parts = partsOf('prayer')!;
    const bowing = parts.find(p => p.id === 'bowing')!.duas;
    await tap(root, `dua-top-${bowing[1]!.id}`);
    const flat = parts.flatMap(p => (p.id === 'bowing' ? moved(p.duas.map(d => d.id), bowing[1]!.id, 'top') : p.duas.map(d => d.id)));
    expect(rows(root)).toEqual(flat);
  });
});
