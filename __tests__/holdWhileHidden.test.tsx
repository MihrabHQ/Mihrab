/**
 * Under a page that turns, a phone's tabs keep the size they had: Today was
 * laid out twice for a landscape nobody sees, in the frames of the muṣḥaf's
 * own turn (`navigation/HoldWhileHidden.tsx`).
 */
import React, { act } from 'react';
import { Text, View } from 'react-native';
import { create } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

let mockFocused = true;
let mockWindow = { width: 411, height: 914, scale: 2, fontScale: 1 };
let mockClass = 'phone';
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('../src/responsive/deviceClass', () => ({ useDeviceClass: () => mockClass }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { HoldWhileHidden, holdsFor } from '../src/navigation/HoldWhileHidden';
import { useWindowSize } from '../src/responsive/windowSize';

const UPRIGHT = { width: 411, height: 914, scale: 2, fontScale: 1 };
const SIDE = { width: 914, height: 411, scale: 2, fontScale: 1 };
const insetsOf = (top: number) => ({ top, bottom: 24, left: 0, right: 0 });

let renders = 0;
const Tabs = React.memo(function Tabs() {
  const { width, height } = useWindowSize();
  const insets = React.useContext(SafeAreaInsetsContext);
  renders += 1;
  return <Text>{`${width}x${height} top${insets?.top}`}</Text>;
});
const tabs = <Tabs />;

function App({ top }: { top: number }) {
  const insets = React.useMemo(() => insetsOf(top), [top]);
  return (
    <SafeAreaInsetsContext.Provider value={insets}>
      <HoldWhileHidden>{tabs}</HoldWhileHidden>
    </SafeAreaInsetsContext.Provider>
  );
}

function open() {
  mockFocused = true;
  mockWindow = UPRIGHT;
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<App top={52} />);
  });
  const box = () => r.root.findAllByType(View).find(v => typeof v.props.onLayout === 'function')!;
  const layout = (width: number, height: number) => act(() => box().props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));
  layout(411, 914);
  const step = (focused: boolean, win: typeof UPRIGHT, top: number) => {
    mockFocused = focused;
    mockWindow = win;
    act(() => r.update(<App top={top} />));
  };
  return { step, layout, says: () => r.root.findByType(Text).props.children as string, style: () => box().props.style };
}

beforeEach(() => {
  mockClass = 'phone';
});

describe('a phone\'s tabs under another page', () => {
  it('are not laid out, or drawn, for its turns', () => {
    const t = open();
    t.step(false, UPRIGHT, 52);
    const before = renders;
    t.step(false, SIDE, 28);
    t.step(false, SIDE, 0);
    t.step(false, UPRIGHT, 52);
    expect(renders).toBe(before);
    t.step(false, SIDE, 28);
    expect(t.says()).toBe('411x914 top52');
    // The platform's own re-layout stops at a box of a fixed size.
    expect(t.style()).toEqual({ width: 411, height: 914 });
  });

  it('get the real window back the moment they are in front', () => {
    const t = open();
    t.step(false, UPRIGHT, 52);
    t.step(false, SIDE, 0);
    t.step(true, SIDE, 28);
    expect(t.says()).toBe('914x411 top28');
    expect(t.style()).toEqual({ flex: 1 });
    t.step(true, UPRIGHT, 52);
    expect(t.says()).toBe('411x914 top52');
  });

  it('follow an upright window that changes, seen or not', () => {
    const t = open();
    t.step(false, UPRIGHT, 52);
    t.step(false, { ...UPRIGHT, height: 500 }, 52);
    expect(t.says()).toBe('411x500 top52');
    expect(t.style()).toEqual({ flex: 1 });
  });

  it('keep the insets as they last were in front', () => {
    const t = open();
    t.step(true, UPRIGHT, 40);
    t.step(false, SIDE, 0);
    expect(t.says()).toBe('411x914 top40');
  });
});

it('an iPad, a Mac or an open foldable is never held: its tabs are seen at any size', () => {
  mockClass = 'large';
  const t = open();
  t.step(false, SIDE, 0);
  expect(t.says()).toBe('914x411 top0');
  expect(holdsFor({ box: UPRIGHT, win: UPRIGHT, insets: null }, SIDE, true, false)).toBe(false);
  expect(holdsFor(null, SIDE, true, true)).toBe(false);
});
