/**
 * A pager pinned left-to-right is read left-to-right by its list, on a
 * phone whose own language is right-to-left too.
 *
 * Play review, 2026-11-30 (Galaxy A24, Android 16, the phone in Arabic):
 * "the muṣḥaf's pages are not there, though I downloaded them". They were
 * on the device. `VirtualizedList` reads the scroll offset as counted from
 * the right whenever `I18nManager.isRTL` — the DEVICE's direction — while
 * the scroll view under it goes by the Yoga `direction` of its subtree,
 * which the muṣḥaf's pager pins to 'ltr'. The scroll view opened on page 1
 * and the list drew the cells around page 604: a blank page.
 *
 * `src/utils/listLayout.ts` has the whole account. Three things have to
 * stay true together, and nothing but this file would notice one going:
 * the patch is there and applied, it does what it says, and every list
 * that is pinned says so.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { I18nManager, Text, VirtualizedList } from 'react-native';
import { act, create, type ReactTestRenderer } from '../jest/tree';
import { LIST_LAID_OUT_LTR } from '../src/utils/listLayout';

const ROOT = path.join(__dirname, '..');

describe('the patch that lets a list say which way it is laid out', () => {
  it('is in patches/, for the version of the list that is installed', () => {
    const version = JSON.parse(
      fs.readFileSync(
        path.join(ROOT, 'node_modules/@react-native/virtualized-lists/package.json'),
        'utf8',
      ),
    ).version as string;
    const patch = path.join(ROOT, 'patches', `@react-native+virtualized-lists+${version}.patch`);
    expect(fs.existsSync(patch)).toBe(true);
    expect(fs.readFileSync(patch, 'utf8')).toContain('this.props.layoutRtl');
  });

  it('is applied to the list this build bundles', () => {
    const source = fs.readFileSync(
      path.join(ROOT, 'node_modules/@react-native/virtualized-lists/Lists/VirtualizedList.js'),
      'utf8',
    );
    expect(source).toContain('this.props.layoutRtl');
  });
});

describe('on a right-to-left phone', () => {
  const was = I18nManager.isRTL;
  beforeAll(() => {
    Object.defineProperty(I18nManager, 'isRTL', { value: true, configurable: true, writable: true });
  });
  afterAll(() => {
    Object.defineProperty(I18nManager, 'isRTL', { value: was, configurable: true, writable: true });
  });

  function orientationOf(extra: object): { horizontal: boolean; rtl: boolean } {
    let list: { _orientation(): { horizontal: boolean; rtl: boolean } } | null = null;
    let tree: ReactTestRenderer | null = null;
    act(() => {
      tree = create(
        React.createElement(VirtualizedList as unknown as React.ComponentType<Record<string, unknown>>, {
          ref: (r: unknown) => {
            list = r as typeof list;
          },
          horizontal: true,
          data: [1, 2, 3],
          getItem: (data: number[], index: number) => data[index],
          getItemCount: (data: number[]) => data.length,
          keyExtractor: (item: number) => String(item),
          renderItem: ({ item }: { item: number }) => React.createElement(Text, null, String(item)),
          ...extra,
        }),
      );
    });
    const answer = list!._orientation();
    act(() => tree!.unmount());
    return answer;
  }

  it('a list that says nothing is read right-to-left, as it always was', () => {
    expect(orientationOf({})).toEqual({ horizontal: true, rtl: true });
  });

  it('a list pinned left-to-right is read left-to-right', () => {
    expect(orientationOf(LIST_LAID_OUT_LTR)).toEqual({ horizontal: true, rtl: false });
  });
});

/**
 * React Native 0.89 asks a second time, for the offset of each scroll event,
 * and the patch answered only the first: 3.0.0 opened a blank muṣḥaf on every
 * phone set to Arabic. So the phone's direction is asked for in one place.
 */
it('the list asks the phone for its direction in one place, the patched one', () => {
  const source = fs.readFileSync(path.join(ROOT, 'node_modules/@react-native/virtualized-lists/Lists/VirtualizedList.js'), 'utf8');
  const code = source.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  expect(code.split('I18nManager.isRTL').length - 1).toBe(1);
  expect(code).toMatch(/this\.props\.layoutRtl\s*:\s*I18nManager\.isRTL/);
});

describe('every pager that is pinned left-to-right says so to its list', () => {
  /**
   * The lists whose wrapper, or own style, carries `direction: 'ltr'`.
   * A new one belongs here, with the spread on its FlatList.
   */
  const PINNED = [
    'src/quran/MushafPhoneReader.tsx',
    'src/quran/MushafSpreadReader.tsx',
    'src/screens/home/TodayCard.tsx',
    'src/screens/home/TodayTimesSheet.tsx',
  ];

  it.each(PINNED)('%s', file => {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const at = source.search(/<FlatList\b[^>]*?\n\s*horizontal\n/);
    expect(at).toBeGreaterThan(-1);
    // The props before the list's first handler: where the spread is put.
    const head = source.slice(at, at + 600);
    expect(head).toContain('{...LIST_LAID_OUT_LTR}');
  });
});
