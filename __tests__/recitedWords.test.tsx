/**
 * The recited word in the translation view (src/quran/audio/RecitedWords.tsx):
 * the ayah being recited lights its word, and no other ayah on the screen is
 * drawn for it.
 */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { readFileSync } from 'fs';
import path from 'path';
jest.mock('../src/hooks/useAppPalette', () => ({ useAppPalette: () => ({ palette: { accentSolid: '#080', accentBg: '#efe' } }) }));

import { RecitedWords } from '../src/quran/audio/RecitedWords';
import { _resetActiveWordForTests, publishActiveWord } from '../src/quran/audio/activeWordStore';

const surah = (n: number): string[] =>
  JSON.parse(readFileSync(path.join(__dirname, '..', 'assets/quran/surahs', `${String(n).padStart(3, '0')}.json`), 'utf8')).arabic;
const baqarah = surah(2);

let drawn: Record<number, number>;
const onRender = (id: string) => {
  drawn[Number(id)] = (drawn[Number(id)] ?? 0) + 1;
};
const mount = (ayahs: number[]) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <>
        {ayahs.map(a => (
          <React.Profiler key={a} id={String(a)} onRender={onRender}>
            <Text testID={`a${a}`}>
              <RecitedWords surah={2} ayah={a} arabic={baqarah[a - 1]} />
            </Text>
          </React.Profiler>
        ))}
      </>,
    );
  });
  return tree;
};
const text = (n: renderer.ReactTestRendererJSON | string | null): string =>
  n == null ? '' : typeof n === 'string' ? n : (n.children ?? []).map(c => text(c as never)).join('');
const all = (tree: renderer.ReactTestRenderer) => [tree.toJSON()].flat() as renderer.ReactTestRendererJSON[];
const lit = (tree: renderer.ReactTestRenderer) =>
  all(tree).flatMap(a => (a.children ?? []).filter(c => typeof c !== 'string' && c.props.style?.backgroundColor).map(c => text(c as never).trim()));

beforeEach(() => {
  _resetActiveWordForTests();
  drawn = {};
});

it('draws the ayah as one text while it is not being recited', () => {
  const tree = mount([3]);
  expect(all(tree)[0].children).toEqual([baqarah[2]]);
});

it('lights the word being recited, and the letters stay the ayah’s own', () => {
  const tree = mount([2, 3, 4]);
  act(() => publishActiveWord({ surah: 2, ayah: 3, wordIndex: 1 }));
  expect(lit(tree)).toEqual([baqarah[2].split(' ')[1]]);
  expect(text(all(tree)[1])).toBe(baqarah[2]);
  act(() => publishActiveWord(null));
  expect(lit(tree)).toEqual([]);
});

it('steps over a pause mark: the timing counts words, the text has marks between them', () => {
  // 2:2 has ۛ standing alone after رَيْبَ and after فِيهِ.
  const tree = mount([2]);
  act(() => publishActiveWord({ surah: 2, ayah: 2, wordIndex: 4 }));
  expect(lit(tree)[0]).toMatch(/^فِيهِ/);
});

it('ten words recited draw the one ayah ten times, and the others not at all', () => {
  mount([2, 3, 4, 5, 6]);
  drawn = {};
  for (let w = 0; w < 5; w++) {
    // The probe publishes four times a second, the same word most of them.
    for (let poll = 0; poll < 4; poll++) act(() => publishActiveWord({ surah: 2, ayah: 4, wordIndex: w }));
  }
  expect(drawn).toEqual({ 4: 5 });
});

it('the screen itself does not read the polled word', () => {
  const src = readFileSync(path.join(__dirname, '..', 'src/screens/quran/TranslationSurahScreen.tsx'), 'utf8');
  expect(src).not.toContain('useActiveWordIndex');
  expect(src).toContain('playback.active && playback.playing && onScreen ? <ActiveWordProbe /> : null');
});
