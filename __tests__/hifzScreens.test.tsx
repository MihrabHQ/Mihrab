/**
 * Hifz on screen (#121): the row on the Qur'an tab and the page.
 *
 * The arithmetic is pinned in `hifz.test.ts`; this is the thinner claim
 * that the two surfaces draw it: a door before anything is marked, the
 * day's portions once something is, a tick that records a recitation and
 * moves the portion on, and a page where a surah is marked and unmarked.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestInstance } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

const mockNavigate = jest.fn();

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
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('../src/navigation/tabBarInset', () => ({ useTabBarInset: () => 0 }));
jest.mock('../src/responsive/breakpoints', () => ({ useBreakpoint: () => 'compact' }));
jest.mock('../src/hooks/useKeyboardInset', () => ({ useKeyboardInset: () => 0 }));
jest.mock('../src/responsive/sheetSides', () => ({ useSheetSides: () => ({ left: 0, right: 0 }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { HifzEntry } from '../src/screens/quran/HifzEntry';
import { HifzScreen } from '../src/screens/quran/HifzScreen';
import { dayOf, hifzStock, markAyahs, markSurah, surahRanges } from '../src/quran/hifz';
import { ayahIndexOf } from '../src/quran/ayahIndex';
import {
  __resetQuranStateForTests,
  getQuranState,
  updateHifz,
} from '../src/quran/quranState';

const texts = (root: ReactTestInstance): string[] =>
  root
    .findAllByType('Text' as never, { deep: true })
    .flatMap(n =>
      (Array.isArray(n.props.children) ? n.props.children : [n.props.children])
        .filter((c: unknown) => typeof c === 'string' || typeof c === 'number')
        .map(String),
    );

const byLabel = (root: ReactTestInstance, label: string) =>
  root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];

function render(el: React.ReactElement) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(el);
  });
  return tree;
}

beforeEach(() => {
  __resetQuranStateForTests();
  mockNavigate.mockReset();
});

describe('the row on the Qur\'an tab', () => {
  it('is a door until something is by heart', () => {
    const tree = render(<HifzEntry />);
    expect(texts(tree.root)).toContain('What you know by heart');
    act(() => {
      byLabel(tree.root, 'Hifz — What you know by heart').props.onPress();
    });
    expect(mockNavigate).toHaveBeenCalledWith('Hifz');
  });

  it('shows the day\'s portions, and a tick records a recitation', () => {
    const now = Date.now();
    act(() => {
      // Two surahs that do not follow one another: two rows.
      updateHifz(prev => markSurah(markSurah(prev, 110, dayOf(now), now), 113, dayOf(now), now));
      // Just memorised: due tomorrow. Pull both to today.
      updateHifz(prev => ({ ...prev, portions: prev.portions.map(p => ({ ...p, due: dayOf(now) })) }));
    });
    const tree = render(<HifzEntry />);
    const shown = texts(tree.root);
    expect(shown).toContain('Revise today');
    expect(shown).toContain('An-Nasr');
    expect(shown).toContain('Al-Falaq');
    act(() => {
      byLabel(tree.root, 'Recited An-Nasr').props.onPress();
    });
    const nasr = getQuranState().hifz!.portions[0];
    expect(nasr.reviews).toHaveLength(1);
    expect(nasr.due > dayOf(now)).toBe(true);
    // Done with one, the other is still the day's.
    const after = texts(tree.root);
    expect(after).not.toContain('An-Nasr');
    expect(after).toContain('Al-Falaq');
  });

  it('what follows on in the muṣḥaf is one row, recited and ticked as one', () => {
    const now = Date.now();
    act(() => {
      for (const n of [112, 113, 114]) updateHifz(prev => markSurah(prev, n, dayOf(now), now));
      updateHifz(prev => ({ ...prev, portions: prev.portions.map(p => ({ ...p, due: dayOf(now) })) }));
    });
    const tree = render(<HifzEntry />);
    expect(texts(tree.root)).toContain('Al-Ikhlas – An-Nas');
    expect(texts(tree.root)).toContain('0 of 1 recited');
    const ids = getQuranState().hifz!.portions.map(p => p.id);
    mockNavigate.mockClear();
    act(() => {
      byLabel(tree.root, 'Al-Ikhlas – An-Nas — Recite from memory').props.onPress();
    });
    expect(mockNavigate).toHaveBeenCalledWith('QuranSurah', { surahNumber: 112, scrollToAyah: 1, hifzReview: ids[0], hifzReviewIds: ids });
    act(() => {
      byLabel(tree.root, 'Recited Al-Ikhlas – An-Nas').props.onPress();
    });
    expect(getQuranState().hifz!.portions.every(p => p.reviews.length === 1 && p.due > dayOf(now))).toBe(true);
    expect(texts(tree.root)).toContain("Today's revision done");
  });
});

describe('the page', () => {
  it('marks a surah from the grid and unmarks it again', () => {
    const tree = render(<HifzScreen />);
    expect(texts(tree.root)).toContain('Which surahs do you know by heart?');
    act(() => {
      byLabel(tree.root, '114 An-Nas').props.onPress();
    });
    expect(getQuranState().hifz?.portions).toHaveLength(1);
    expect(texts(tree.root)).toContain('By heart');
    act(() => {
      byLabel(tree.root, '114 An-Nas').props.onPress();
    });
    // Gone from the stock — but the removal itself stays, for the merge.
    expect(getQuranState().hifz?.portions).toHaveLength(0);
    expect(getQuranState().hifz?.removed).toHaveLength(1);
    expect(texts(tree.root)).toContain('Which surahs do you know by heart?');
  });

  describe('the ranges of a surah (#157)', () => {
    const open = (tree: ReturnType<typeof render>, label = '2 Al-Baqarah') =>
      act(() => {
        byLabel(tree.root, label).props.onLongPress();
      });
    const field = (tree: ReturnType<typeof render>, label: string) =>
      tree.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function')[0];
    const type = (tree: ReturnType<typeof render>, from: string, to: string) =>
      act(() => {
        field(tree, 'From ayah').props.onChangeText(from);
        field(tree, 'To ayah').props.onChangeText(to);
      });
    const press = (tree: ReturnType<typeof render>, label: string) =>
      act(() => {
        byLabel(tree.root, label).props.onPress();
      });
    const ranges = (surah: number) => surahRanges(getQuranState().hifz ?? { portions: [] }, surah).map(r => [r.from, r.to]);

    it('adds one range beside another: the reporter’s three, none taking another out', () => {
      const tree = render(<HifzScreen />);
      open(tree);
      expect(texts(tree.root)).toContain('Nothing of this surah is marked yet.');
      for (const [from, to] of [
        ['1', '15'],
        ['20', '30'],
        ['100', '150'],
      ]) {
        type(tree, from, to);
        press(tree, 'Add');
        // The fields are empty again, for the next one.
        expect(field(tree, 'From ayah').props.value).toBe('');
      }
      expect(ranges(2)).toEqual([
        [1, 15],
        [20, 30],
        [100, 150],
      ]);
      const shown = texts(tree.root);
      for (const row of ['Ayahs 1–15', 'Ayahs 20–30', 'Ayahs 100–150']) expect(shown).toContain(row);
      // Known for long, from this page: in the cycle, not due tomorrow as a new stretch is.
      expect(getQuranState().hifz!.portions.every(p => p.interval > 1)).toBe(true);
    });

    it('a range that meets one held grows it; one typed backwards is read forwards', () => {
      const tree = render(<HifzScreen />);
      open(tree, '78 An-Naba');
      type(tree, '1', '10');
      press(tree, 'Add');
      type(tree, '20', '11');
      press(tree, 'Add');
      expect(ranges(78)).toEqual([[1, 20]]);
    });

    it('Remove on a row takes that range and leaves the others; Undo puts it back as it was', () => {
      const tree = render(<HifzScreen />);
      open(tree, '78 An-Naba');
      type(tree, '1', '10');
      press(tree, 'Add');
      type(tree, '20', '30');
      press(tree, 'Add');
      const before = getQuranState().hifz!.portions.find(p => p.start === ayahIndexOf(78, 20))!;
      expect(tree.root.findAll(n => n.props.accessibilityLabel === 'Undo' && typeof n.props.onPress === 'function')).toHaveLength(0);
      press(tree, 'Remove: Ayahs 20–30');
      expect(ranges(78)).toEqual([[1, 10]]);
      press(tree, 'Undo');
      expect(ranges(78)).toEqual([
        [1, 10],
        [20, 30],
      ]);
      expect(getQuranState().hifz!.portions.find(p => p.id === before.id)).toMatchObject({ due: before.due, interval: before.interval });
    });

    it('Take out cuts the middle of a range and keeps both ends; a row tapped fills the fields', () => {
      const tree = render(<HifzScreen />);
      open(tree, '78 An-Naba');
      type(tree, '1', '30');
      press(tree, 'Add');
      press(tree, 'Ayahs 1–30');
      expect([field(tree, 'From ayah').props.value, field(tree, 'To ayah').props.value]).toEqual(['1', '30']);
      type(tree, '11', '20');
      press(tree, 'Take out');
      expect(ranges(78)).toEqual([
        [1, 10],
        [21, 30],
      ]);
    });

    it('offers only what would change something', () => {
      const tree = render(<HifzScreen />);
      open(tree, '78 An-Naba');
      const disabled = (label: string) => byLabel(tree.root, label).props.accessibilityState?.disabled === true;
      // Nothing typed: no range to add or take out.
      expect([disabled('Add'), disabled('Take out')]).toEqual([true, true]);
      type(tree, '1', '10');
      expect([disabled('Add'), disabled('Take out')]).toEqual([false, true]);
      press(tree, 'Add');
      type(tree, '3', '8'); // all of it held already
      expect([disabled('Add'), disabled('Take out')]).toEqual([true, false]);
      type(tree, '8', '12'); // some held, some not
      expect([disabled('Add'), disabled('Take out')]).toEqual([false, false]);
      type(tree, '20', '25'); // none of it held
      expect([disabled('Add'), disabled('Take out')]).toEqual([false, true]);
    });

    it('one end left empty is the surah’s own end; past the last ayah is the last ayah', () => {
      const tree = render(<HifzScreen />);
      open(tree, '78 An-Naba');
      type(tree, '', '5');
      press(tree, 'Add');
      type(tree, '36', '999');
      press(tree, 'Add');
      expect(ranges(78)).toEqual([
        [1, 5],
        [36, 40],
      ]);
    });

    it('asks how well it is known, and schedules the three answers three ways', () => {
      const tree = render(<HifzScreen />);
      open(tree, '78 An-Naba');
      const choose = (k: string) =>
        act(() => {
          tree.root.findByProps({ testID: `hifz-ranges-as-${k}` }).props.onPress();
        });
      const help = () => texts(tree.root.findByProps({ testID: 'hifz-ranges-as-help' })).join('');
      // Opens on "long known": this page is where a stock is entered.
      expect(tree.root.findByProps({ testID: 'hifz-ranges-as-known' }).props.accessibilityState).toEqual({ selected: true });
      expect(help()).toBe('Joins the cycle of what you have long known.');
      type(tree, '1', '5');
      press(tree, 'Add');
      choose('weak');
      expect(help()).toBe('Comes round within the week, then less often as it holds.');
      type(tree, '10', '15');
      press(tree, 'Add');
      choose('learning');
      expect(help()).toBe('Recited daily at first, then less often.');
      type(tree, '20', '25');
      press(tree, 'Add');
      const at = (ayah: number) => getQuranState().hifz!.portions.find(p => p.start === ayahIndexOf(78, ayah))!.interval;
      expect([at(1), at(10), at(20)]).toEqual([30, 7, 1]);
    });

    it('Whole surah fills it in, and is not offered once it is whole', () => {
      const tree = render(<HifzScreen />);
      open(tree, '78 An-Naba');
      type(tree, '5', '9');
      press(tree, 'Add');
      press(tree, 'Whole surah');
      expect(ranges(78)).toEqual([[1, 40]]);
      expect(byLabel(tree.root, 'Whole surah').props.accessibilityState?.disabled).toBe(true);
    });

    it('opened by the reader: on the offered range and "newly memorised", and Add marks it to be recited tomorrow', () => {
      const { NavigationRouteContext } = jest.requireActual('@react-navigation/native');
      let tree!: ReturnType<typeof render>;
      act(() => {
        tree = create(
          <NavigationRouteContext.Provider value={{ key: 'Hifz-1', name: 'Hifz', params: { ranges: { surah: 78, from: 11, to: 20, as: 'learning' } } }}>
            <HifzScreen />
          </NavigationRouteContext.Provider>,
        );
      });
      expect(tree.root.findAllByProps({ testID: 'hifz-ranges' }).length).toBeGreaterThan(0);
      expect([field(tree, 'From ayah').props.value, field(tree, 'To ayah').props.value]).toEqual(['11', '20']);
      expect(tree.root.findByProps({ testID: 'hifz-ranges-as-learning' }).props.accessibilityState).toEqual({ selected: true });
      press(tree, 'Add');
      expect(ranges(78)).toEqual([[11, 20]]);
      expect(getQuranState().hifz!.portions[0].interval).toBe(1);
      press(tree, 'Done');
      expect(tree.root.findAllByProps({ testID: 'hifz-ranges' })).toHaveLength(0);
    });

    it('draws a partly held surah as a line with its ranges where they lie, on the grid and in the dialog', () => {
      const now = Date.now();
      act(() => {
        updateHifz(prev => markAyahs(markAyahs(prev, 78, { from: 1, to: 10 }, dayOf(now), now, 'known'), 78, { from: 31, to: 40 }, dayOf(now), now, 'known'));
      });
      const tree = render(<HifzScreen />);
      const grows = (id: string) =>
        tree.root
          .findByProps({ testID: id })
          .findAll(n => typeof n.type === 'string' && n.props.style != null)
          .map(n => StyleSheet.flatten(n.props.style).flexGrow)
          .filter((g: unknown) => typeof g === 'number');
      // Held 10, a gap of 20, held 10 — of forty ayahs.
      expect(grows('hifz-cell-strip-78')).toEqual([10, 20, 10]);
      open(tree, '78 An-Naba');
      expect(grows('hifz-ranges-strip')).toEqual([10, 20, 10]);
    });

    it('lists the stock by surah: one row each, its share and ranges, and a tap opens the ranges', () => {
      const now = Date.now();
      act(() => {
        updateHifz(prev => markAyahs(markAyahs(prev, 2, { from: 1, to: 15 }, dayOf(now), now, 'known'), 2, { from: 100, to: 150 }, dayOf(now), now, 'known'));
        updateHifz(prev => markSurah(prev, 112, dayOf(now), now, 'known'));
      });
      const tree = render(<HifzScreen />);
      // By day is where it opens: the schedule's rows, a page each.
      expect(tree.root.findAllByProps({ testID: 'hifz-surah-2' })).toHaveLength(0);
      act(() => {
        tree.root.findByProps({ testID: 'hifz-stock-surah' }).props.onPress();
      });
      const row = tree.root.findAll(n => n.props.testID === 'hifz-surah-2' && typeof n.props.onPress === 'function')[0];
      expect(texts(row).join(' ')).toContain('66 of 286 ayahs · 1–15, 100–150');
      const whole = tree.root.findAll(n => n.props.testID === 'hifz-surah-112' && typeof n.props.onPress === 'function')[0];
      expect(texts(whole).join(' ')).toContain('4 of 4 ayahs');
      expect(texts(whole).join(' ')).not.toContain('1–4');
      act(() => {
        row.props.onPress();
      });
      expect(texts(tree.root)).toContain('Ayahs 100–150');
    });

    it('a tap on a juz’ partly held asks before filling it in or emptying it', () => {
      const now = Date.now();
      act(() => {
        updateHifz(prev => markSurah(prev, 114, dayOf(now), now, 'known'));
      });
      const tree = render(<HifzScreen />);
      const stock = () => hifzStock(getQuranState().hifz ?? { portions: [] }).ayahs;
      act(() => {
        byLabel(tree.root, "Juz' 30").props.onPress();
      });
      // Nothing has changed yet: it asks.
      expect(stock()).toBe(6);
      expect(texts(tree.root)).toContain("Juz' 30 is partly by heart");
      expect(texts(tree.root)).toContain('6 of 564 ayahs');
      act(() => {
        byLabel(tree.root, 'Mark all of it').props.onPress();
      });
      expect(stock()).toBe(564);
      // Whole now: a tap empties it, as it always did; and an empty one fills.
      act(() => {
        byLabel(tree.root, "Juz' 30").props.onPress();
      });
      expect(stock()).toBe(0);
    });

    it('a tap on a surah partly held opens its ranges instead of filling it in', () => {
      const now = Date.now();
      act(() => {
        updateHifz(prev => markAyahs(prev, 78, { from: 1, to: 10 }, dayOf(now), now, 'known'));
      });
      const tree = render(<HifzScreen />);
      act(() => {
        byLabel(tree.root, '78 An-Naba').props.onPress();
      });
      expect(ranges(78)).toEqual([[1, 10]]);
      expect(tree.root.findAllByProps({ testID: 'hifz-ranges' }).length).toBeGreaterThan(0);
      expect(texts(tree.root)).toContain('Ayahs 1–10');
      press(tree, 'Done');
      expect(tree.root.findAllByProps({ testID: 'hifz-ranges' })).toHaveLength(0);
      // Whole, or not held at all: a tap is still the whole surah.
      act(() => {
        byLabel(tree.root, '112 Al-Ikhlas').props.onPress();
      });
      expect(ranges(112)).toEqual([[1, 4]]);
    });
  });

  it('a row of the stock opens the portion as the Qur’an page does: practice before its day, its revision on it', () => {
    const now = Date.now();
    act(() => {
      updateHifz(prev => markSurah(prev, 112, dayOf(now), now)); // due tomorrow
    });
    const tree = render(<HifzScreen />);
    const id = getQuranState().hifz!.portions[0].id;
    mockNavigate.mockClear();
    act(() => {
      byLabel(tree.root, "Al-Ikhlas — Practise before it's due").props.onPress();
    });
    expect(mockNavigate).toHaveBeenCalledWith('QuranSurah', {
      surahNumber: 112,
      scrollToAyah: 1,
      hifzReview: id,
      hifzPractice: true,
    });
    act(() => {
      updateHifz(prev => ({ ...prev, portions: prev.portions.map(p => ({ ...p, due: dayOf(now) })) }));
    });
    mockNavigate.mockClear();
    // Due: it is in "Revise today" and in the stock, and both open its revision.
    const rows = tree.root.findAll(n => n.props.accessibilityLabel === 'Al-Ikhlas — Recite from memory' && typeof n.props.onPress === 'function');
    expect(rows.length).toBeGreaterThanOrEqual(2);
    act(() => {
      rows[rows.length - 1].props.onPress();
    });
    expect(mockNavigate).toHaveBeenCalledWith('QuranSurah', { surahNumber: 112, scrollToAyah: 1, hifzReview: id });
  });

  it('pauses and resumes; a row held says it has weakened; the week ahead is drawn', () => {
    const now = Date.now();
    act(() => {
      for (const n of [110, 113]) updateHifz(prev => markSurah(prev, n, dayOf(now), now, 'known'));
    });
    const tree = render(<HifzScreen />);
    const byId = (id: string) => tree.root.findAll(n => n.props.testID === id && (typeof n.props.onPress === 'function' || n.props.accessibilityLabel != null))[0];
    expect(byId('hifz-week')).toBeTruthy();
    act(() => {
      byId('hifz-pause').props.onPress();
    });
    expect(getQuranState().hifz!.pausedAt).toBe(dayOf(now));
    expect(texts(tree.root)).toContain('Revision is paused. Nothing is asked for, and nothing falls behind.');
    // Weeks later, still paused: nothing in the stock is "overdue".
    const later = Date.now() + 40 * 864e5;
    jest.spyOn(Date, 'now').mockReturnValue(later);
    const paused = render(<HifzScreen />);
    expect(texts(paused.root).some(x => /overdue/.test(x))).toBe(false);
    (Date.now as jest.Mock).mockRestore();
    act(() => {
      byId('hifz-resume').props.onPress();
    });
    expect(getQuranState().hifz!.pausedAt).toBeUndefined();
    // Held, a row of the stock offers the two things a grade cannot say.
    const row = tree.root.findAll(n => /^An-Nasr — /.test(n.props.accessibilityLabel ?? '') && typeof n.props.onLongPress === 'function')[0];
    act(() => {
      row.props.onLongPress();
    });
    act(() => {
      tree.root.findAll(n => n.props.accessibilityLabel === 'It has weakened' || n.props.title === 'It has weakened')[0].props.onPress();
    });
    expect(getQuranState().hifz!.portions[0].interval).toBe(7);
  });

  it("marks all of Juz' 30 in one tap", () => {
    const tree = render(<HifzScreen />);
    act(() => {
      byLabel(tree.root, "Juz' 30").props.onPress();
    });
    // Thirty-seven surahs; the long ones are a portion a page.
    const held = getQuranState().hifz!;
    expect(held.portions.length).toBeGreaterThan(37);
    expect(hifzStock(held).surahs).toBe(37);
  });
});
