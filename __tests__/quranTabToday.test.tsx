/**
 * The head of the Qur'an tab, in each of the states a khatmah and hifz can be
 * in together: none, running and done; not begun, due and done. The card has
 * a row for what there is, one line once all of it is done, and nothing of
 * what has not been begun, which is a card of the shelf instead.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestInstance } from '../jest/tree';

const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
let mockParams: { khatmah?: 'start' } | undefined;

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    // The default string, with its {{slots}} filled — enough to read the
    // labels the tests look for.
    t: (k: string, d?: unknown) => {
      if (typeof d === 'string') return d;
      const o = (d ?? {}) as Record<string, unknown>;
      const s = typeof o.defaultValue === 'string' ? o.defaultValue : k;
      return s.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => String(o[name] ?? ''));
    },
    i18n: { language: 'en' },
  }),
}));

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      bg: '#fff',
      card: '#eee',
      text: '#000',
      muted: '#666',
      accent: '#0a0',
      accentBg: '#efe',
      border: '#ddd',
      danger: '#a00',
    },
  }),
}));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, setParams: mockSetParams }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('../src/navigation/tabBarInset', () => ({ useTabBarInset: () => 0, useMinimalUi: () => false }));
jest.mock('../src/responsive/breakpoints', () => ({ useBreakpoint: () => 'compact' }));
jest.mock('../src/hooks/useKeyboardInset', () => ({ useKeyboardInset: () => 0 }));
jest.mock('../src/responsive/sheetSides', () => ({ useSheetSides: () => ({ left: 0, right: 0 }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));


import { QuranDoors } from '../src/screens/quran/QuranDoors';
import { TodayCard } from '../src/screens/quran/TodayCard';
import { QuranShelf, shelfTileWidth } from '../src/screens/quran/QuranShelf';
import { dockUntilFor } from '../src/screens/quran/useQuranTabTop';
import { finishKhatmahPortion, startKhatmah } from '../src/quran/khatmahActions';
import { dayOf, markSurah } from '../src/quran/hifz';
import { selectQuranCardState } from '../src/quran/quranCardState';
import { __resetQuranStateForTests, getQuranState, updateHifz } from '../src/quran/quranState';

const texts = (root: ReactTestInstance): string[] =>
  root
    .findAllByType('Text' as never, { deep: true })
    .map(n => (Array.isArray(n.props.children) ? n.props.children : [n.props.children]).filter((c: unknown) => typeof c === 'string' || typeof c === 'number').join(''))
    .filter(Boolean);
const byLabel = (root: ReactTestInstance, label: string | RegExp) =>
  root.findAll(
    n =>
      typeof n.props.onPress === 'function' &&
      (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel ?? '')),
  )[0];

const mounted: ReturnType<typeof create>[] = [];
function render(el: React.ReactElement) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(el);
  });
  mounted.push(tree);
  return tree;
}
const onOpen = jest.fn();
const card = () => render(<TodayCard khatmah={selectQuranCardState(getQuranState()).khatmah} onOpenKhatmah={onOpen} />);

const khatmah = { none: () => {}, running: () => startKhatmah(30), done: () => { startKhatmah(30); finishKhatmahPortion(); } };
const hifz = {
  none: () => {},
  due: () => {
    const now = Date.now();
    updateHifz(prev => markSurah(prev, 113, dayOf(now), now));
    updateHifz(prev => ({ ...prev, portions: prev.portions.map(p => ({ ...p, due: dayOf(now) })) }));
  },
  // Just marked: due tomorrow, and nothing today.
  done: () => { const now = Date.now(); updateHifz(prev => markSurah(prev, 113, dayOf(now), now)); },
};

beforeEach(() => {
  __resetQuranStateForTests();
  mockNavigate.mockReset();
  mockSetParams.mockReset();
  onOpen.mockReset();
  mockParams = undefined;
});
afterEach(() => {
  act(() => {
    while (mounted.length) mounted.pop()!.unmount();
  });
});

describe('today, in every state', () => {
  it.each([
    ['none', 'none', []],
    ['none', 'due', ['Al-Falaq']],
    ['none', 'done', ['Nothing to revise today']],
    ['running', 'none', ['Continue khatmah']],
    ['running', 'due', ['Continue khatmah', 'Al-Falaq']],
    ['running', 'done', ['Continue khatmah', 'Nothing to revise today']],
    ['done', 'none', ["Today's reading done"]],
    ['done', 'due', ["Today's reading done", 'Al-Falaq']],
    ['done', 'done', ['Done for today']],
  ] as const)('khatmah %s, hifz %s', (k, h, rows) => {
    act(() => {
      khatmah[k]();
      hifz[h]();
    });
    const shown = texts(card().root);
    const all = ['Done for today', 'Continue khatmah', "Today's reading done", 'Al-Falaq', 'Nothing to revise today'];
    expect(all.filter(x => shown.includes(x))).toEqual(rows);

    // The doors stand still: begun or not, the khatmah and hifz are where they were.
    const doors = render(<QuranDoors onRecite={jest.fn()} />).root;
    expect(texts(doors)).toEqual(expect.arrayContaining(['Khatmah', 'Hifz', 'Tajweed', 'Riwayat']));
  });

  it('done, it opens to what was done, and closes again', () => {
    act(() => {
      khatmah.done();
      hifz.done();
    });
    const tree = card();
    act(() => byLabel(tree.root, /^Done for today/).props.onPress());
    expect(texts(tree.root)).toEqual(expect.arrayContaining(['Done for today', "Today's reading done", 'Nothing to revise today']));
    act(() => byLabel(tree.root, /^Done for today/).props.onPress());
    expect(texts(tree.root)).not.toContain("Today's reading done");
  });
});

describe('the shelf', () => {
  // Asked for 28 Dec 2026: with one of the two running, a recommendation came
  // before the other, and before the hifz to practise.
  it.each([
    ['none', 'none', ['read']],
    ['none', 'due', ['practise', 'read']],
    ['none', 'done', ['practise', 'read']],
    ['running', 'none', ['read']],
    ['running', 'due', ['practise', 'read']],
    ['running', 'done', ['practise', 'read']],
    ['done', 'none', ['read']],
    ['done', 'done', ['practise', 'read']],
  ] as const)('khatmah %s, hifz %s: what to practise first, always', (k, h, order) => {
    act(() => {
      khatmah[k]();
      hifz[h]();
    });
    const shelf = render(<QuranShelf onRead={jest.fn()} onPractise={jest.fn()} />).root;
    const cards = shelf
      .findAll(n => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string')
      .map(n => String(n.props.accessibilityLabel))
      .map(l => (l.startsWith('Practise') ? 'practise' : l.startsWith('Recommended') ? 'read' : l));
    expect(cards.filter((c, i) => c !== cards[i - 1])).toEqual(order);
  });
});

describe('the khatmah row', () => {
  it('opens the plan at its page, and its ✓ finishes the day', () => {
    act(() => startKhatmah(30, { page: 200, riwayah: 'hafs' }));
    const tree = card();
    expect(texts(tree.root).some(x => / pages left today · page 200$/.test(x))).toBe(true);
    act(() => byLabel(tree.root, /^Continue khatmah/).props.onPress());
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ page: 200 }));
    act(() => byLabel(tree.root, "Mark day 1's reading done").props.onPress());
    expect(selectQuranCardState(getQuranState()).khatmah?.done).toBe(true);
  });

  it('keeps the account of the plan, and the day after, behind ⋯', () => {
    act(() => khatmah.done());
    const tree = card();
    expect(texts(tree.root).some(x => /pages left · day/.test(x))).toBe(false);
    act(() => byLabel(tree.root, 'More khatmah options').props.onPress());
    const shown = texts(tree.root);
    expect(shown.some(x => /pages left · day \d+ of 30/.test(x))).toBe(true);
    expect(shown.some(x => /^Finish day 2 /.test(x))).toBe(true);
    expect(shown).toContain('Delete the khatmah');
  });
});

describe('mihrab://khatmah', () => {
  it('opens the sheet once, and nothing over a running plan', () => {
    mockParams = { khatmah: 'start' };
    const tree = render(<QuranDoors onRecite={jest.fn()} />);
    expect(texts(tree.root).some(x => x.startsWith('A khatmah is a reading'))).toBe(true);
    expect(mockSetParams).toHaveBeenCalledWith({ khatmah: undefined });
    __resetQuranStateForTests();
    act(() => khatmah.running());
    const again = render(<QuranDoors onRecite={jest.fn()} />);
    expect(texts(again.root).some(x => x.startsWith('A khatmah is a reading'))).toBe(false);
    // The door leads to the plan that runs.
    act(() => byLabel(again.root, /^Khatmah/).props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('SettingsQuranKhatmah');
  });
});

describe('the way to the surahs', () => {
  it('docks the selector only while its own place is below the fold', () => {
    // A tall phone, a short day: in view as the page opens.
    expect(dockUntilFor(420, 780)).toBe(0);
    // A small phone, a long day: until the list has gone this far.
    expect(dockUntilFor(640, 548)).toBe(92);
    // Not before both have been measured.
    expect([dockUntilFor(0, 548), dockUntilFor(640, 0)]).toEqual([0, 0]);
  });

  it('never fills the row with one card of the shelf: the next one shows', () => {
    for (const window of [320, 360, 393, 430, 700, 1200]) {
      expect(shelfTileWidth(window)).toBeLessThan(window - 48);
    }
  });
});
