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
jest.mock('../src/navigation/tabBarInset', () => ({ useTabBarInset: () => 0, useMinimalUi: () => false }));
const mockRecord = jest.fn();
jest.mock('../src/practice/practiceStore', () => ({ ...jest.requireActual('../src/practice/practiceStore'), recordDhikrSet: () => mockRecord() }));
jest.mock('../src/navigation/useTabPageTop', () => ({ useTabPageTop: () => 12 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { DuasScreen } from '../src/screens/DuasScreen';
import { DUAS, duasByCategory } from '../src/duas/duas';
import { arrange, moved } from '../src/duas/duaOrder';
import { partsOf } from '../src/duas/duaParts';
import { updateHadithRecord } from '../src/hadith/hadithStore';
import { EMPTY_HADITH_RECORD } from '../src/hadith/hadithRecord';
import AsyncStorage from '../src/storage/appStorage';
import { _resetDuaProgress, coerceDuaProgress, DUA_PROGRESS_KEY, hydrateDuaProgress, KEEP_MS } from '../src/duas/duaProgress';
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

beforeEach(async () => {
  await AsyncStorage.removeItem(DUA_PROGRESS_KEY);
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  mockSettings = {};
  mockRecord.mockClear();
  _resetDuaProgress();
});
afterEach(() => jest.useRealTimers());

const byId = (root: ReactTestInstance, id: string) => root.findAll(n => n.props.testID === id && (typeof n.props.onPress === 'function' || typeof n.props.onValueChange === 'function'))[0];
const pressId = (root: ReactTestInstance, id: string) => {
  const b = byId(root, id);
  if (!b) throw new Error(`no "${id}"`);
  act(() => b.props.onPress());
};
/** Past what a tap too many is ignored for. */
const wait = (ms = 2000) => act(() => jest.advanceTimersByTime(ms));

test('one dua is on the page, the bar says which, and the button goes on', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  expect(words(root)).toContain(`1 of ${morning.length}`);
  expect(words(root)).toContain(morning[0]!.titleEn);
  expect(words(root)).not.toContain(morning[1]!.titleEn);
  pressId(root, 'duas-main');
  expect(words(root)).toContain(`2 of ${morning.length}`);
  expect(words(root)).toContain(morning[1]!.titleEn);
  expect(words(root)).not.toContain(morning[0]!.titleEn);
  pressId(root, 'duas-back');
  expect(words(root)).toContain(`1 of ${morning.length}`);
});

test('the list is one tap away, and the way back goes on where it was left', () => {
  const root = open('morning');
  expect(words(root)).toContain(morning[1]!.titleEn);
  press(root, 'duas.oneAtATime');
  expect(mockSettings.duaOneAtATime).toBe(true);
  expect(words(root)).not.toContain(morning[1]!.titleEn);
  pressId(root, 'duas-forward');
  pressId(root, 'duas-as-list');
  expect(words(root)).toContain(morning[2]!.titleEn);
  press(root, 'duas.continueAt');
  expect(words(root)).toContain(`2 of ${morning.length}`);
});

/** The first dua that is counted, and is not of surahs: the bismillah said three times. */
const at = morning.findIndex(d => (d.repeat ?? 0) > 1 && !d.parts);
const times = morning[at]!.repeat!;
const goTo = (root: ReactTestInstance, to: number) => {
  for (let i = 0; i < to; i++) pressId(root, 'duas-forward');
};
const shows = (root: ReactTestInstance, n: number) => expect(words(root)).toContain(`${n} of ${morning.length}`);

test('counted out, it goes on by itself, and a tap too many is nothing', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  goTo(root, at);
  for (let i = 0; i < times; i++) pressId(root, 'duas-main');
  shows(root, at + 1);
  // The thumb was quicker than the page.
  pressId(root, 'duas-main');
  shows(root, at + 1);
  wait(700);
  shows(root, at + 2);
  pressId(root, 'duas-main');
  expect(words(byId(root, 'duas-main')!)).toBe(`0/ ${morning[at + 1]!.repeat}`);
  wait();
  pressId(root, 'duas-main');
  expect(words(byId(root, 'duas-main')!)).toBe(`1/ ${morning[at + 1]!.repeat}`);
});

const to = (tree: ReturnType<typeof create>, category: string) => act(() => tree.update(<DuasScreen route={{ params: { category } }} />));
const opened = (category: string) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<DuasScreen route={{ params: { category } }} />);
  });
  return tree;
};
const readToTheEnd = (root: ReactTestInstance) => {
  goTo(root, morning.length - 1);
  for (let i = 0; i < morning[morning.length - 1]!.repeat!; i++) pressId(root, 'duas-main');
  wait();
};

test('about to go on, another group is opened: that one stays at its first', () => {
  mockSettings = { duaOneAtATime: true };
  const tree = opened('morning');
  goTo(tree.root, at);
  for (let i = 0; i < times; i++) pressId(tree.root, 'duas-main');
  to(tree, 'evening');
  wait();
  expect(words(tree.root)).toContain(`1 of ${duasByCategory('evening').length}`);
});

test('the last is left counted or not, and is not left by skipping too quickly', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  goTo(root, morning.length);
  shows(root, morning.length);
  wait();
  pressId(root, 'duas-forward');
  expect(words(root)).toContain('duas.finished');
  expect(mockRecord).toHaveBeenCalledTimes(1);
});

test('said to be read only while it is: not to the next reminder, and not the morning after', () => {
  mockSettings = { duaOneAtATime: true };
  const tree = opened('morning');
  readToTheEnd(tree.root);
  expect(words(tree.root)).toContain('duas.finished');
  to(tree, 'evening');
  to(tree, 'morning');
  shows(tree.root, 1);
  readToTheEnd(tree.root);
  expect(words(tree.root)).toContain('duas.finished');
  // The page is left open, and the app never goes to the back.
  wait(KEEP_MS + 5000);
  shows(tree.root, 1);
});

test('left while it is being put in order, a group opens to be read', () => {
  const tree = opened('morning');
  pressId(tree.root, 'duas-options');
  pressId(tree.root, 'duas-change-order');
  expect(byId(tree.root, `dua-top-${morning[1]!.id}`)).toBeDefined();
  // Its own reminder, too.
  act(() => tree.update(<DuasScreen route={{ params: {} }} />));
  to(tree, 'morning');
  expect(byId(tree.root, `dua-top-${morning[1]!.id}`)).toBeUndefined();
  pressId(tree.root, 'duas-options');
  pressId(tree.root, 'duas-change-order');
  to(tree, 'evening');
  to(tree, 'morning');
  expect(byId(tree.root, `dua-top-${morning[1]!.id}`)).toBeUndefined();
});

test('two taps before the page is drawn again are two', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  goTo(root, at);
  const tap = byId(root, 'duas-main')!.props.onPress;
  act(() => {
    tap();
    tap();
  });
  expect(words(byId(root, 'duas-main')!)).toBe(`2/ ${times}`);
});

test('and waits to be told where the reader wants it to', () => {
  mockSettings = { duaOneAtATime: true, duaAutoNext: false };
  const root = open('morning');
  goTo(root, at);
  for (let i = 0; i < times; i++) pressId(root, 'duas-main');
  wait();
  shows(root, at + 1);
  expect(words(byId(root, 'duas-main')!)).toBe('duas.next');
  pressId(root, 'duas-main');
  shows(root, at + 2);
});

test('a step back while it is about to go on is a step back', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  goTo(root, at);
  for (let i = 0; i < times; i++) pressId(root, 'duas-main');
  pressId(root, 'duas-back');
  wait();
  shows(root, at);
});

test('read to the end: said, written down as dhikr, and the next reading begins at the first, uncounted', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  goTo(root, at);
  pressId(root, 'duas-main');
  goTo(root, morning.length - 1 - at);
  for (let i = 0; i < morning[morning.length - 1]!.repeat!; i++) pressId(root, 'duas-main');
  wait();
  expect(words(root)).toContain('duas.finished');
  expect(mockRecord).toHaveBeenCalledTimes(1);
  expect(byId(root, 'duas-main')).toBeUndefined();
  // The reminder for this time of day is offered where it is off.
  expect(byId(root, 'duas-remind-morning')).toBeDefined();
  press(root, 'duas.again');
  shows(root, 1);
  goTo(root, at);
  expect(words(byId(root, 'duas-main')!)).toBe(`0/ ${times}`);
});

test('a group that is looked up and not recited is finished, and is no dhikr', () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('lavatory');
  pressId(root, 'duas-main');
  pressId(root, 'duas-main');
  expect(words(root)).toContain('duas.finished');
  expect(mockRecord).not.toHaveBeenCalled();
  expect(byId(root, 'duas-remind-morning')).toBeUndefined();
});

test('the app closed half way costs nothing for the day, and is forgotten by the next', () => {
  const now = Date.parse('2027-01-01T06:00:00Z');
  const kept = { counts: { a: [3, now - 60_000], b: [0, now], c: ['x', now] }, at: { morning: ['a', now - KEEP_MS + 1], evening: ['z', now - KEEP_MS] }, done: { sleep: [1, now] } };
  expect(coerceDuaProgress(kept, now)).toEqual({ counts: { a: [3, now - 60_000] }, at: { morning: ['a', now - KEEP_MS + 1] }, done: { sleep: [1, now] } });
  expect(coerceDuaProgress('no', now)).toEqual({ counts: {}, at: {}, done: {} });
});

test('it is there again after a start', async () => {
  mockSettings = { duaOneAtATime: true };
  const root = open('morning');
  goTo(root, at);
  pressId(root, 'duas-main');
  wait();
  await act(async () => undefined);
  _resetDuaProgress();
  await act(async () => void (await hydrateDuaProgress()));
  const again = open('morning');
  shows(again, at + 1);
  expect(words(byId(again, 'duas-main')!)).toBe(`1/ ${times}`);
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
  pressId(root, 'duas-options');
  act(() => byId(root, 'duas-hide-buttons')!.props.onValueChange(true));
  expect(chips()).toHaveLength(0);
  expect(root.findAll(n => /^dua-(say|mean)-/.test(String(n.props.testID)))).toHaveLength(0);
});

test('what is the Quran’s can be heard, and only that', () => {
  const root = open('morning');
  const heard = new Set(root.findAll(n => /^dua-listen-/.test(String(n.props.testID))).map(n => n.props.testID));
  // Ayat al-Kursi, the first of the three Quls, and at-Tawbah's last ayah.
  expect([...heard]).toEqual(['dua-listen-2-255', 'dua-listen-112-1', 'dua-listen-9-129']);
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
    pressId(root, 'duas-forward');
    pressId(root, 'duas-options');
    pressId(root, 'duas-change-order');
    const third = morning[2]!;
    await tap(root, `dua-top-${third.id}`);
    expect(rows(root).slice(0, 3)).toEqual([third.id, morning[0]!.id, morning[1]!.id]);
    press(root, 'common.done');
    expect(words(root)).toContain(third.titleEn);
    expect(words(root)).not.toContain(morning[0]!.titleEn);
    pressId(root, 'duas-options');
    pressId(root, 'duas-change-order');
    await act(async () => button(root, 'duas.standardOrder')!.props.onPress());
    expect(rows(root)).toEqual(morning.map(d => d.id));
  });

  test('keeps a long group’s parts, and moves a dua within its own', async () => {
    const root = open('prayer');
    pressId(root, 'duas-options');
    pressId(root, 'duas-change-order');
    const parts = partsOf('prayer')!;
    const bowing = parts.find(p => p.id === 'bowing')!.duas;
    await tap(root, `dua-top-${bowing[1]!.id}`);
    const flat = parts.flatMap(p => (p.id === 'bowing' ? moved(p.duas.map(d => d.id), bowing[1]!.id, 'top') : p.duas.map(d => d.id)));
    expect(rows(root)).toEqual(flat);
  });
});
