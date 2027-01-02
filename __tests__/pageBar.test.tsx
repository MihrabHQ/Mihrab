/**
 * The listening bar in the muṣḥaf's strip and as a pill (src/quran/recite/pageBar.tsx).
 */
import * as React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create } from '../jest/tree';
import { BarButton, BarWords, onLastLines, PageBarPill, PageBarStrip, usePageBar } from '../src/quran/recite/pageBar';
import { getPageLayout } from '../src/quran/mushafLayout';
import type { ToneChrome } from '../src/quran/mushafTone';

const chrome: ToneChrome = { ink: 'ink', muted: 'muted', control: 'control', accent: 'accent', card: 'card' };
const Publish = ({ node }: { node: React.ReactNode }) => {
  usePageBar(node);
  return null;
};
const slider = <Text testID="slider">12 / 604</Text>;
const Reader = () => (
  <>
    <PageBarStrip chrome={chrome} dark={false} trailing={<Text testID="lock">lock</Text>}>
      {slider}
    </PageBarStrip>
    <PageBarPill chrome={chrome} dark={false} />
  </>
);
type Tree = ReturnType<typeof create>;
const has = (tree: Tree, id: string) => tree.root.findAll(n => n.props.testID === id).length > 0;
const App = ({ node, second }: { node: React.ReactNode; second?: React.ReactNode }) => (
  <>
    <Reader />
    <Publish key="a" node={node} />
    {second ? <Publish key="b" node={second} /> : null}
  </>
);
let tree: Tree;
const show = (el: React.ReactElement) => act(() => void (tree ? tree.update(el) : (tree = create(el))));
/** A bar comes and goes in under a third of a second (useEnterExit). */
const settle = () => act(() => void jest.advanceTimersByTime(600));
beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

afterEach(() => {
  if (tree) act(() => tree.unmount());
  tree = undefined as unknown as Tree;
});

it('with no bar up, the slider is the strip and nothing floats', () => {
  show(<App node={null} />);
  expect(has(tree, 'slider')).toBe(true);
  expect(has(tree, 'page-bar-strip')).toBe(false);
  expect(has(tree, 'page-bar-pill')).toBe(false);
});

it('a bar lies over the slider, which stays laid out, unseen, out of reach', () => {
  show(<App node={<BarWords title="al-Baqarah 5–11" sub="3 / 7" />} />);
  settle();
  expect(has(tree, 'slider')).toBe(true);
  const [under] = tree.root.findAll(n => n.props.importantForAccessibility === 'no-hide-descendants');
  expect(under?.props.pointerEvents).toBe('none');
  // Its fade runs natively, out of this tree's sight: that it has one is what shows here.
  expect(StyleSheet.flatten(under?.props.style).opacity).toBeDefined();
  const [strip] = tree.root.findAll(n => n.props.testID === 'page-bar-strip');
  expect(StyleSheet.flatten(strip?.props.style)).toMatchObject({ position: 'absolute', top: 0, bottom: 0 });
  // The slider's own end is still there: the lock, and the way to full screen.
  expect(has(tree, 'lock')).toBe(true);
  expect(has(tree, 'page-bar-pill')).toBe(true);
  show(<App node={null} />);
  // Closed: it is still sliding away, and the slider under it takes the touch already.
  const [going] = tree.root.findAll(n => n.props.testID === 'page-bar-strip');
  expect(going?.props.pointerEvents).toBe('none');
  expect(tree.root.findAll(n => n.props.importantForAccessibility === 'no-hide-descendants').every(n => n.props.testID === 'page-bar-strip')).toBe(true);
  settle();
  expect(has(tree, 'page-bar-strip')).toBe(false);
});

it("a screen that goes takes back its own bar, not the next screen's", () => {
  show(<App node={<Text testID="one">one</Text>} />);
  show(<App node={<Text testID="one">one</Text>} second={<Text testID="two">two</Text>} />);
  expect(has(tree, 'two')).toBe(true);
  show(
    <>
      <Reader />
      <Publish key="b" node={<Text testID="two">two</Text>} />
    </>,
  );
  expect(has(tree, 'two')).toBe(true);
});

it('a mark says its name, and what it is set to', () => {
  const press = jest.fn();
  show(<App node={<BarButton testID="eye" label="Hide what is still to come" on toggles icon={() => null} onPress={press} />} />);
  const [eye] = tree.root.findAll(n => n.props.testID === 'eye' && n.props.accessibilityRole === 'button');
  expect(eye?.props.accessibilityLabel).toBe('Hide what is still to come');
  expect(eye?.props.accessibilityState).toEqual({ selected: true });
});

it('the pill lies over the last two lines, and knows a word there', () => {
  const lines = getPageLayout(3)!.lines.filter(l => l.kind === 'ayah');
  const on = (i: number) => {
    const l = lines.at(i);
    return l?.kind === 'ayah' ? l.words[0]! : null;
  };
  expect(onLastLines(3, on(-1))).toBe(true);
  expect(onLastLines(3, on(-2))).toBe(true);
  expect(onLastLines(3, on(-3))).toBe(false);
  expect(onLastLines(3, on(0))).toBe(false);
  expect(onLastLines(3, null)).toBe(false);
});
