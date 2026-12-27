/**
 * The seconds on the hero turn by themselves (src/screens/home/HeroFigures.tsx):
 * on the clock's own seconds, only while they show, and without the hero
 * round them being drawn.
 */
import React from 'react';
import { act, create, type ReactTestRenderer } from '../jest/tree';
import { Text } from 'react-native';
import { HeroFigures } from '../src/screens/home/HeroFigures';
import type { WarpStart } from '../src/boot/launchWarp';

const T0 = Date.UTC(2026, 10, 10, 13, 0, 0);
const units = { hour: 'h', minute: 'm', second: 's' };
const noop = () => undefined;

let hero = 0;
/** As HeroToday hands it its own figure, a minute's tick old. */
function Hero(p: { targetMs: number; secondsUnder?: number; running?: boolean; remaining: number; shown?: React.MutableRefObject<WarpStart | null> }) {
  hero++;
  return (
    <HeroFigures
      running={p.running ?? true}
      remaining={p.remaining}
      targetMs={p.targetMs}
      secondsUnder={p.secondsUnder ?? 3600}
      shown={p.shown}
      units={units}
      rtl={false}
      minimal={false}
      expanded={false}
      countdownSize={60}
      secondsSize={30}
      ink="#fff"
      mutedInk="#ccc"
      unitStyle={null}
      secondsUnitStyle={null}
      onTextLayout={noop}
    />
  );
}

const read = (tree: ReactTestRenderer) => {
  const flat = (n: unknown): string => (Array.isArray(n) ? n.map(flat).join('') : n && typeof n === 'object' ? flat((n as { props: { children: unknown } }).props.children) : typeof n === 'string' || typeof n === 'number' ? String(n) : '');
  return flat(tree.root.findAllByType(Text)[0].props.children).replace(/\u200A/g, '');
};
const mount = (el: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(el);
  });
  return tree;
};
const pass = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  jest.setSystemTime(T0);
  hero = 0;
});
afterEach(() => jest.useRealTimers());

it('turns every second in the last hour, and the hero is not drawn for it', () => {
  const tree = mount(<Hero targetMs={T0 + 300_000} remaining={300} />);
  expect(read(tree)).toBe('5m 00s');
  pass(1000);
  // The minute and the seconds in one draw: never "4m 00s" on the way.
  expect(read(tree)).toBe('4m 59s');
  pass(9000);
  expect(read(tree)).toBe('4m 50s');
  expect(hero).toBe(1);
});

it('keeps no clock while no second shows', () => {
  const tree = mount(<Hero targetMs={T0 + 3 * 3_600_000} remaining={3 * 3600} />);
  expect(read(tree)).toBe('3h 0m');
  expect(jest.getTimerCount()).toBe(0);
});

it('has the seconds ready when they begin to show: at the hour, from its own clock', () => {
  // The hero's figure is from its last minute: 1h 0m, half a minute ago.
  const tree = mount(<Hero targetMs={T0 + 3_602_000} remaining={3630} />);
  expect(read(tree)).toBe('1h 0m');
  pass(3000);
  expect(read(tree)).toBe('59m 59s');
});

it('stops at the prayer, and starts afresh for the next one', () => {
  const tree = mount(<Hero targetMs={T0 + 2000} remaining={2} />);
  pass(5000);
  expect(read(tree)).toBe('0m 00s');
  act(() => tree.update(<Hero targetMs={T0 + 7_205_000} remaining={7200} />));
  expect(read(tree)).toBe('2h 0m');
  expect(jest.getTimerCount()).toBe(0);
});

it('hands over the figure on show, and lets go of the clock when nobody is looking', () => {
  const shown = { current: { remaining: 300, pct: 0.5, at: T0, targetAt: T0 + 300_000 } as WarpStart | null };
  const tree = mount(<Hero targetMs={T0 + 300_000} remaining={300} shown={shown} />);
  pass(7000);
  expect(shown.current).toEqual({ remaining: 293, pct: 0.5, at: T0 + 7000, targetAt: T0 + 300_000 });
  act(() => tree.update(<Hero targetMs={T0 + 300_000} remaining={300} shown={shown} running={false} />));
  expect(jest.getTimerCount()).toBe(0);
});
