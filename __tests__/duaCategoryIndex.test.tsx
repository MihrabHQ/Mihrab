/**
 * Nineteen categories you can see — issue #33.
 *
 * "Currently, the Duas categories use horizontal scrolling, whereas nearly
 * all other views utilize vertical scrolling. Converting Duas categories to
 * a vertical list would allow users to scan all categories at a glance."
 *
 * The strip showed about four of the nineteen at a time, on the one screen
 * in the app that scrolled sideways — so fifteen of them existed only for a
 * reader who thought to swipe a row that gives no sign there is more of it.
 *
 * The screen opens on an index now, and a category opens from it. What
 * these pin is that the index is complete, that a category still shows its
 * own duas, and that back closes the category before it leaves the tab —
 * which is what back means everywhere else in this app.
 */
import * as React from 'react';
import { act } from 'react';
import { ScrollView } from 'react-native';
import { create, type ReactTestInstance } from '../jest/tree';

let mockIntercept: (() => boolean) | undefined;

jest.mock('../src/navigation/useAndroidSubScreenBack', () => ({
  useAndroidSubScreenBack: (_defer: unknown, intercept?: () => boolean) => {
    mockIntercept = intercept;
  },
}));

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (k: string, d?: unknown) =>
      typeof d === 'string'
        ? d
        : (d as { defaultValue?: string })?.defaultValue ?? k,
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
    },
  }),
}));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useScrollToTop: () => {},
  // The header's back control asks for the navigator; none is mounted here.
  useNavigation: () => ({ navigate: () => {} }),
}));

jest.mock('../src/navigation/tabBarInset', () => ({ useTabBarInset: () => 0, useMinimalUi: () => false }));
// No title bar on a tab: the page clears the status bar itself, and the
// number it clears it by comes from a hook with no provider in this tree.
jest.mock('../src/navigation/useTabPageTop', () => ({
  useTabPageTop: () => 12,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
/** What the screen asked of the tab bar, in order. */
const mockBar: string[] = [];
jest.mock('../src/navigation/tabBarVisibility', () => ({
  useTabBarScroll: () => ({}),
  hideTabBar: () => {
    mockBar.push('hide');
  },
  showTabBar: () => {
    mockBar.push('show');
  },
}));

import { DuasScreen } from '../src/screens/DuasScreen';
import {
  DUA_CATEGORIES,
  DUA_SECTIONS,
  duasByCategory,
  sectionedCategories,
} from '../src/duas/duas';

/** Every string rendered anywhere in the tree. */
const texts = (root: ReactTestInstance): string[] =>
  root
    .findAllByType('Text' as never, { deep: true })
    .flatMap(n =>
      (Array.isArray(n.props.children) ? n.props.children : [n.props.children])
        .filter((c: unknown) => typeof c === 'string' || typeof c === 'number')
        .map(String),
    );

function render() {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<DuasScreen />);
  });
  return tree;
}

beforeEach(() => {
  mockIntercept = undefined;
  mockBar.length = 0;
});

describe('the screen opens on every category', () => {
  it('lists every one, not the four a strip could show', () => {
    const tree = render();
    const shown = texts(tree.root);
    for (const c of DUA_CATEGORIES) {
      expect(shown).toContain(`duas.cat.${c}`);
    }
    expect(DUA_CATEGORIES.length).toBeGreaterThan(15);
  });

  it('says how many duas a category holds', () => {
    // A row that only names a category says nothing about whether it is
    // worth opening.
    const tree = render();
    const shown = texts(tree.root);
    expect(shown).toContain(String(duasByCategory(DUA_CATEGORIES[0]).length));
  });

  it('shows no dua until one is chosen', () => {
    const tree = render();
    const shown = texts(tree.root);
    const first = duasByCategory('morning')[0];
    expect(shown).not.toContain(first.arabic);
  });
});

describe('a category opens, and back closes it', () => {
  const openMorning = (tree: ReturnType<typeof create>) => {
    const row = tree.root
      .findAllByProps({ accessibilityRole: 'button' })
      .find(n => n.props.accessibilityLabel === 'duas.cat.morning');
    expect(row).toBeTruthy();
    act(() => {
      row!.props.onPress();
    });
  };

  it('shows that category’s duas', () => {
    const tree = render();
    openMorning(tree);
    const shown = texts(tree.root);
    expect(shown).toContain(duasByCategory('morning')[0].arabic);
    // And not the index it came from.
    expect(shown).not.toContain('duas.cat.travel');
  });

  it('opens at its first dua, and gives the index back where it was left', () => {
    const tree = render();
    const list = () => tree.root.findAll(n => typeof n.props.onScroll === 'function')[0];
    const scrollTo = jest.spyOn(ScrollView.prototype as { scrollTo: (o: object) => void }, 'scrollTo');
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 640 } } }));
    openMorning(tree);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 90 } } }));
    act(() => {
      mockIntercept!();
    });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 640, animated: false });
    scrollTo.mockRestore();
  });

  it('keeps the way back on screen, wherever the reading has got to', () => {
    /**
     * Issue #45. The row used to be the list's first child, so on the
     * morning adhkār — twenty-odd duas, most of them recited three or
     * seven or a hundred times — the only exit was as far back up as the
     * reader had come. Someone half way through should not have to leave
     * the text to leave the screen.
     *
     * Asked as "is it inside the thing that scrolls", which is the
     * property that failed: a test renderer has no viewport, so nothing
     * here can scroll and nothing would notice if it did.
     */
    const tree = render();
    openMorning(tree);
    const back = tree.root
      .findAllByProps({ accessibilityRole: 'button' })
      .find(n => n.props.accessibilityLabel === 'All duas');
    expect(back).toBeTruthy();
    const scrolling = (node: ReactTestInstance | null): boolean => {
      for (let p = node; p; p = p.parent) {
        const type = typeof p.type === 'string' ? p.type : (p.type as { displayName?: string })?.displayName;
        if (type === 'RCTScrollView' || type === 'ScrollView') return true;
      }
      return false;
    };
    expect(scrolling(back!)).toBe(false);
    // The duas themselves are still in it — this is a pinned bar above a
    // scrolling list, not a screen that stopped scrolling.
    const firstDua = tree.root
      .findAllByType('Text' as never, { deep: true })
      .find(n => String(n.props.children) === duasByCategory('morning')[0].arabic);
    expect(scrolling(firstDua ?? null)).toBe(true);
  });

  it('offers the way back at the top of the page, and it works', () => {
    // There is no title bar on a tab any more, so the way back is the
    // page's own first row: the arrow up to the index, beside the name of
    // the category. On the index there is no such row — the tab under the
    // thumb already says "Duas".
    const tree = render();
    expect(
      texts(tree.root).some(
        s => s === 'All duas' || s === 'duas.allCategories',
      ),
    ).toBe(false);
    openMorning(tree);
    const back = tree.root
      .findAllByProps({ accessibilityRole: 'button' })
      .find(n => n.props.accessibilityLabel === 'All duas');
    expect(back).toBeTruthy();
    act(() => {
      back!.props.onPress();
    });
    expect(texts(tree.root)).toContain('duas.cat.travel');
    expect(
      tree.root
        .findAllByProps({ accessibilityRole: 'button' })
        .some(n => n.props.accessibilityLabel === 'All duas'),
    ).toBe(false);
  });

  it('takes the Android back press rather than leaving the tab', () => {
    // Deferring would hand the press to the system, and on a tab root the
    // system leaves the app — from a screen the reader navigated into.
    const tree = render();
    expect(typeof mockIntercept).toBe('function');
    // On the index there is nothing to close: the press is not ours.
    expect(mockIntercept!()).toBe(false);
    openMorning(tree);
    let handled = false;
    act(() => {
      handled = mockIntercept!();
    });
    expect(handled).toBe(true);
    expect(texts(tree.root)).toContain('duas.cat.travel');
  });
});

describe('searching the library, and saving from it — #179', () => {
  const field = (tree: ReturnType<typeof create>) => tree.root.findAll(n => n.props.testID === 'duas-search' && !!n.props.onChangeText)[0];
  const byId = (tree: ReturnType<typeof create>, id: string) => tree.root.findAll(n => n.props.testID === id && !!n.props.onPress)[0];

  it('shows the duas found in the groups’ place, and back gives the groups again', () => {
    const tree = render();
    act(() => field(tree).props.onChangeText('talbiyah'));
    expect(texts(tree.root)).toContain('The talbiyah');
    expect(texts(tree.root)).not.toContain('duas.cat.travel');
    act(() => {
      expect(mockIntercept!()).toBe(true);
    });
    expect(texts(tree.root)).toContain('duas.cat.travel');
  });

  it('says so when nothing is found', () => {
    const tree = render();
    act(() => field(tree).props.onChangeText('xylophone'));
    expect(texts(tree.root)).toContain('duas.noResults');
  });

  it('keeps a saved dua at the top of the index, and lets it go again', async () => {
    const tree = render();
    expect(texts(tree.root)).not.toContain('duas.saved');
    act(() => field(tree).props.onChangeText('talbiyah'));
    await act(async () => byId(tree, 'dua-save-hajj_talbiyah').props.onPress());
    act(() => field(tree).props.onChangeText(''));
    expect(texts(tree.root)).toContain('duas.saved');
    const row = tree.root.findAllByProps({ accessibilityRole: 'button' }).find(n => n.props.accessibilityLabel === 'duas.saved');
    act(() => row!.props.onPress());
    expect(texts(tree.root)).toContain('The talbiyah');
    await act(async () => byId(tree, 'dua-save-hajj_talbiyah').props.onPress());
    expect(texts(tree.root)).not.toContain('The talbiyah');
  });

  it('opens a source where it is: the ayah, or the hadith', () => {
    const navigate = jest.fn();
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<DuasScreen navigation={{ navigate }} />);
    });
    act(() => field(tree).props.onChangeText('talbiyah'));
    act(() => byId(tree, 'dua-source-hajj_talbiyah').props.onPress());
    expect(navigate).toHaveBeenLastCalledWith('HadithReader', { id: expect.stringMatching(/^b:bukhari:/), cited: 'Sahih al-Bukhari 1549' });
    act(() => field(tree).props.onChangeText('Quran 21:89'));
    act(() => byId(tree, 'dua-source-quran_21_89').props.onPress());
    expect(navigate).toHaveBeenLastCalledWith('QuranSurah', { surahNumber: 21, scrollToAyah: 89 });
  });
});

describe('a reminder opens its own category — issue #39', () => {
  const renderLinked = (category?: string, isFocused?: () => boolean) => {
    const setParams = jest.fn();
    const focus: (() => void)[] = [];
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <DuasScreen
          route={{ params: { category } }}
          navigation={{
            setParams,
            isFocused,
            addListener: (_event, cb) => {
              focus.push(cb);
              return () => {};
            },
          }}
        />,
      );
    });
    return { tree, setParams, focus };
  };

  it('opens the evening adhkār when the link names them', () => {
    // The morning and evening reminders name a window of the day. Landing
    // on the index — or on whatever screen was last open — leaves the
    // reader to go and find what they were just reminded of.
    const { tree } = renderLinked('evening');
    const shown = texts(tree.root);
    expect(shown).toContain(duasByCategory('evening')[0].arabic);
    expect(shown).not.toContain('duas.cat.travel');
  });

  it('hands the param back once it has been used', () => {
    // Otherwise tomorrow's reminder arrives with the same value on the
    // route, nothing changes, and the tap does nothing at all.
    const { setParams } = renderLinked('morning');
    expect(setParams).toHaveBeenCalledWith({ category: undefined });
  });

  it('opens the index for a name that is not a category', () => {
    const { tree } = renderLinked('sunrise');
    expect(texts(tree.root)).toContain('duas.cat.travel');
  });

  it('opens the index when there is no link at all', () => {
    const { tree } = renderLinked(undefined);
    expect(texts(tree.root)).toContain('duas.cat.travel');
  });

  it('keeps the tab bar off the page the link opened', () => {
    // The navigator shows the bar as the tab takes focus, and on a cold
    // start that focus lands after this screen has mounted with the
    // category already open — so the page arrived with a bar over it
    // that no tap from the index has ever put there.
    const { focus } = renderLinked('evening');
    expect(focus).toHaveLength(1);
    mockBar.length = 0;
    act(() => {
      focus[0]();
    });
    expect(mockBar).toContain('hide');
  });

  it('never takes the bar from the page in front of it', () => {
    // Today, with a group left open on the tab behind it: its bar went as
    // the window was made narrow, and nothing on Today brought it back.
    mockBar.length = 0;
    const { focus } = renderLinked('evening', () => false);
    expect(mockBar).not.toContain('hide');
    act(() => focus[0]());
    expect(mockBar).toContain('hide');
  });

  it('leaves the bar alone on the index', () => {
    // Nothing to re-assert there: the index is where the bar belongs.
    const { focus } = renderLinked(undefined);
    expect(focus).toHaveLength(0);
    expect(mockBar).toContain('show');
  });
});

describe('the index is grouped, and the grouping is exhaustive', () => {
  it('names every category exactly once, and no other', () => {
    // The groups are the only way into a category. One dropped from this
    // table falls off the screen entirely, and nothing else would say so.
    expect([...sectionedCategories()].sort()).toEqual(
      [...DUA_CATEGORIES].sort(),
    );
    expect(sectionedCategories()).toHaveLength(DUA_CATEGORIES.length);
  });

  it('keeps each group in the order the catalogue is in', () => {
    // DUA_CATEGORIES is ordered by where each sits in a day; a group
    // that reshuffles its members loses that for no gain.
    for (const section of DUA_SECTIONS) {
      const rank = section.categories.map(c => DUA_CATEGORIES.indexOf(c));
      expect(rank).toEqual([...rank].sort((a, b) => a - b));
    }
  });

  it('draws a heading for every group', () => {
    const shown = texts(render().root);
    for (const section of DUA_SECTIONS) {
      expect(shown).toContain(`duas.section.${section.id}`);
    }
  });

  it('still reaches every category from the index', () => {
    // The redesign is a layout change; what it must not become is a
    // layout that hides one.
    const tree = render();
    const labels = tree.root
      .findAllByProps({ accessibilityRole: 'button' })
      .map(n => n.props.accessibilityLabel);
    for (const c of DUA_CATEGORIES) expect(labels).toContain(`duas.cat.${c}`);
  });
});

describe('the page says which category is open', () => {
  const openMorning = (tree: ReturnType<typeof create>) => {
    const row = tree.root
      .findAllByProps({ accessibilityRole: 'button' })
      .find(x => x.props.accessibilityLabel === 'duas.cat.morning');
    act(() => {
      row!.props.onPress();
    });
  };

  it('names no page on the index', () => {
    // The tab bar names it; a "Duas" over a list of duas would say it twice.
    const tree = render();
    expect(texts(tree.root)).not.toContain('nav.duas');
  });

  it('names the category once one is open', () => {
    // The fault this replaces: the title came from the tab and stayed
    // "Duas" for every category inside it.
    const tree = render();
    openMorning(tree);
    const shown = texts(tree.root);
    // Once as the page's title; the index row that said it is gone.
    expect(shown.filter(s => s === 'duas.cat.morning')).toHaveLength(1);
  });

  it('drops the name when the category closes', () => {
    const tree = render();
    openMorning(tree);
    act(() => {
      mockIntercept?.();
    });
    // Back on the index, the name is the row's again — not a title.
    expect(
      tree.root
        .findAllByProps({ accessibilityRole: 'button' })
        .some(x => x.props.accessibilityLabel === 'duas.cat.morning'),
    ).toBe(true);
  });

  it('renders without a navigator at all', () => {
    // These screens are rendered bare here; nothing in the page asks the
    // navigator for a header any more.
    expect(() => render()).not.toThrow();
  });
});

describe('the bedtime Muʿawwidhāt on the screen — issue #120', () => {
  it('step through the three surahs a round at a time, stop at 3 / 3, and tick every surah', () => {
    const tree = render();
    const row = tree.root
      .findAllByProps({ accessibilityRole: 'button' })
      .find(n => n.props.accessibilityLabel === 'duas.cat.sleep');
    act(() => {
      row!.props.onPress();
    });
    expect(duasByCategory('sleep')[0].id).toBe('sleep_three_quls');
    // The first counter on the page is the Muʿawwidhāt's (read afresh: its props change with each tap).
    const counter = () =>
      tree.root.findAllByProps({ accessibilityRole: 'button' }).find(n => n.props.accessibilityLabel === 'Tap to count')!;
    const value = () => counter().props.accessibilityValue.text;
    // A tap on al-Ikhlas and al-Falaq moves on; an-Nas completes the round.
    act(() => counter().props.onPress());
    act(() => counter().props.onPress());
    expect(value()).toBe('0 / 3');
    act(() => counter().props.onPress());
    expect(value()).toBe('1 / 3');
    for (let i = 0; i < 9; i++) act(() => counter().props.onPress());
    expect(value()).toBe('3 / 3'); // not 9 / 3
    const shown = texts(tree.root);
    for (const name of ['Al-Ikhlas', 'Al-Falaq', 'An-Nas']) {
      expect(shown.some(s => s.startsWith(name) && s.endsWith('✓'))).toBe(true);
    }
  });
});
