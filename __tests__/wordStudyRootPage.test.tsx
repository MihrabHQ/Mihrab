/**
 * A root's page (docs/quran-word-study-plan.md §5.5): which root a search
 * names, the forms and their filter, the places by surah, the āyah around
 * the word with the word marked, and a row opening the reader.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

const mockPush = jest.fn();
let mockParams = { root: 'رحم' };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ push: mockPush }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      bg: '#fff',
      card: '#fff',
      text: '#000',
      textSolid: '#000',
      muted: '#666',
      border: '#ccc',
      accentSolid: '#080',
      accentBg: '#efe',
      controlBg: '#eee',
      onAccent: '#fff',
    },
  }),
}));
jest.mock('../src/theme/chrome', () => ({ cardEdgeStyle: () => ({}) }));
jest.mock('../src/navigation/tabBarInset', () => ({ useSystemNavigationReserve: () => 0 }));
jest.mock('../src/i18n/useLayoutRtl', () => ({ useLayoutRtl: () => false }));

let mockIndex: Record<string, unknown> | null = null;
jest.mock('../src/quran/wordStudy/wordStudyStore', () => ({
  wordStudyRoots: () => Promise.resolve(mockIndex),
  subscribeWordStudy: () => () => {},
}));
const mockWords: Record<string, Array<{ m: string; s: unknown[] }>> = {};
jest.mock('../src/quran/wordStudy/useWordStudy', () => ({
  useWordStudy: (surah: number, ayah: number) => {
    const words = mockWords[`${surah}:${ayah}`];
    return words ? { state: 'ready', words, graphs: [] } : { state: 'absent', words: [], graphs: [] };
  },
}));
jest.mock('../src/quran/quran', () => ({
  ...jest.requireActual('../src/quran/quran'),
  loadSurah: (n: number) =>
    Promise.resolve(
      n === 1
        ? {
            arabic: [
              'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
              'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ',
              'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
            ],
          }
        : null,
    ),
}));
jest.mock('../src/quran/quranDownloadManager', () => ({ queueQuranDownload: jest.fn() }));

import '../src/i18n';
import i18n from 'i18next';
import type { RootEntry, RootsIndex } from '../src/quran/wordStudy/indexBuild';
import { bareWord, excerptAround, rootForms, rootForQuery, rootSections } from '../src/quran/wordStudy/rootPage';
import { QuranRootScreen } from '../src/screens/quran/QuranRootScreen';
import { queueQuranDownload } from '../src/quran/quranDownloadManager';

// Two forms: الرحمن (lemma 0) and الرحيم (lemma 1), and a place in surah 2
// whose text the test does not have.
const RAHMA: RootEntry = {
  n: 5,
  surahs: 2,
  lemmas: ['رَحْمَٰن', 'رَحِيم'],
  at: [
    [1, 1, 3, 0],
    [1, 1, 4, 1],
    [1, 3, 1, 0],
    [1, 3, 2, 1],
    [2, 163, 5, 1],
  ],
};
const INDEX: RootsIndex = {
  رحم: RAHMA,
  أمن: { n: 2, surahs: 1, lemmas: ['ءَامَنَ'], at: [[2, 3, 2, 0], [2, 4, 2, 0]] },
  قول: { n: 1, surahs: 1, lemmas: [], at: [[2, 8, 3, -1]] },
};

describe('the root a search names', () => {
  it('three or four Arabic letters that are a root, spaces and marks aside', () => {
    expect(rootForQuery('رحم', INDEX)).toBe('رحم');
    expect(rootForQuery('ر ح م', INDEX)).toBe('رحم');
    expect(rootForQuery(' رَحِمَ ', INDEX)).toBe('رحم');
  });
  it('folds the alif forms on both sides', () => {
    expect(rootForQuery('امن', INDEX)).toBe('أمن');
    expect(rootForQuery('آمن', INDEX)).toBe('أمن');
  });
  it('finds nothing for Latin, a longer word, or letters that are no root', () => {
    expect(rootForQuery('rHm', INDEX)).toBeNull();
    expect(rootForQuery('الرحمن', INDEX)).toBeNull();
    expect(rootForQuery('رح', INDEX)).toBeNull();
    expect(rootForQuery('زبج', INDEX)).toBeNull();
  });
});

describe('the forms and the places', () => {
  it('forms most places first; a place with no lemma is in none', () => {
    expect(rootForms(RAHMA)).toEqual([
      { index: 1, lemma: 'رَحِيم', n: 3 },
      { index: 0, lemma: 'رَحْمَٰن', n: 2 },
    ]);
    expect(rootForms(INDEX.قول)).toEqual([]);
  });
  it('places by surah, in order, and only a form’s when one is chosen', () => {
    expect(rootSections(RAHMA).map(s => [s.surah, s.data.length])).toEqual([
      [1, 4],
      [2, 1],
    ]);
    expect(rootSections(RAHMA, 0).map(s => s.data.map(p => `${p.surah}:${p.ayah}:${p.position}`))).toEqual([
      ['1:1:3', '1:3:1'],
    ]);
  });
  it('an excerpt keeps the word in view, with … where words are left out', () => {
    const w = 'a b c d e f g h i j'.split(' ');
    expect(excerptAround(w, 0, 2)).toEqual({ before: '', word: 'a', after: ' b c …' });
    expect(excerptAround(w, 5, 2)).toEqual({ before: '… d e ', word: 'f', after: ' g h …' });
    expect(excerptAround(w, 9, 2)).toEqual({ before: '… h i ', word: 'j', after: '' });
    expect(excerptAround(w, 10)).toBeNull();
  });
  it('the word heading a row drops the pause mark after it, and keeps a word written with a space', () => {
    expect(bareWord('وَرَحْمَةٌۭ ۖ')).toBe('وَرَحْمَةٌۭ');
    expect(bareWord('ٱلرَّحِيمِ')).toBe('ٱلرَّحِيمِ');
    expect(bareWord('إِلْ يَاسِينَ')).toBe('إِلْ يَاسِينَ');
  });
});

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map(n => [n.props.children].flat(3).filter(c => typeof c === 'string').join(''));
const placeRows = (r: ReactTestRenderer) =>
  r.root.findAll(
    n =>
      n.props.accessibilityRole === 'button' &&
      typeof n.props.onPress === 'function' &&
      /^\d+:\d+ — /.test(String(n.props.accessibilityLabel)),
  );
const chips = (r: ReactTestRenderer) =>
  r.root.findAll(
    n =>
      n.props.accessibilityRole === 'button' &&
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityState?.selected !== undefined,
  );

async function render() {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<QuranRootScreen />);
  });
  await act(async () => {});
  return r;
}

describe('the page', () => {
  beforeEach(async () => {
    mockPush.mockClear();
    mockParams = { root: 'رحم' };
    mockIndex = INDEX;
    mockWords['1:1'] = [
      { m: 'In (the) name', s: [] },
      { m: '(of) Allah,', s: [] },
      { m: 'the Most Gracious,', s: [] },
      { m: 'the Most Merciful.', s: [] },
    ];
    mockWords['1:3'] = [
      { m: 'The Most Gracious,', s: [] },
      { m: 'the Most Merciful.', s: [] },
    ];
    await i18n.changeLanguage('en');
  });

  it('says how many places in how many surahs, and lists them by surah', async () => {
    const r = await render();
    expect(texts(r)).toContain('5 places in 2 surahs');
    expect(placeRows(r).map(n => n.props.accessibilityLabel)).toEqual([
      '1:1 — ٱلرَّحْمَٰنِ — the Most Gracious,',
      '1:1 — ٱلرَّحِيمِ — the Most Merciful.',
      '1:3 — ٱلرَّحْمَٰنِ — The Most Gracious,',
      '1:3 — ٱلرَّحِيمِ — the Most Merciful.',
      // No text and no words for 2:163 here: the form stands for the word.
      '2:163 — رَحِيم',
    ]);
  });

  it('names the corpus at its foot, linked', async () => {
    // Plan §3.4: the credit under the card, the Words tab and this page.
    const r = await render();
    const credit = r.root.findAll(
      n => n.type === Text && n.props.accessibilityRole === 'link' && typeof n.props.onPress === 'function',
    );
    expect(credit).toHaveLength(1);
    expect([credit[0].props.children].flat().join('')).toBe('Quranic Arabic Corpus');
  });

  it('marks the word in its āyah', async () => {
    const r = await render();
    const marked = r.root
      .findAllByType(Text)
      .filter(n => [n.props.style].flat().some((s: { backgroundColor?: string } | undefined) => s?.backgroundColor));
    expect(marked.map(n => n.props.children)).toEqual(['ٱلرَّحْمَٰنِ', 'ٱلرَّحِيمِ', 'ٱلرَّحْمَٰنِ', 'ٱلرَّحِيمِ']);
  });

  it('a form’s chip shows only its places, and a second tap all of them', async () => {
    const r = await render();
    expect(chips(r)).toHaveLength(2);
    await act(async () => chips(r)[1].props.onPress());
    expect(placeRows(r).map(n => n.props.accessibilityLabel.split(' — ')[0])).toEqual(['1:1', '1:3']);
    await act(async () => chips(r)[1].props.onPress());
    expect(placeRows(r)).toHaveLength(5);
  });

  it('a row opens the reader at its āyah', async () => {
    const r = await render();
    await act(async () => placeRows(r)[2].props.onPress());
    expect(mockPush).toHaveBeenCalledWith('QuranSurah', { surahNumber: 1, scrollToAyah: 3 });
  });

  it('in Arabic there is no English meaning', async () => {
    await i18n.changeLanguage('ar');
    const r = await render();
    expect(placeRows(r)[0].props.accessibilityLabel).toBe('1:1 — ٱلرَّحْمَٰنِ');
    expect(texts(r).join('\n')).not.toMatch(/Gracious/);
    await i18n.changeLanguage('en');
  });

  it('without the set it says what it is and offers it', async () => {
    mockIndex = null;
    const r = await render();
    expect(placeRows(r)).toHaveLength(0);
    const download = r.root.findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0];
    await act(async () => download.props.onPress());
    expect(queueQuranDownload).toHaveBeenCalledWith({ kind: 'wordStudy' });
  });
});
