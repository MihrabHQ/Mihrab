/**
 * Listening on the muṣḥaf of a phone on its side: its buttons upright in the
 * margin, as the player's are, and its words over the page only when it has any.
 */
import * as React from 'react';
import { act, create } from '../jest/tree';
import '../src/i18n';
import { MushafReciteBar } from '../src/quran/recite/ayahsRecite';
import { PageBarPill, PageBarRail } from '../src/quran/recite/pageBar';
import type { ToneChrome } from '../src/quran/mushafTone';

const chrome: ToneChrome = { ink: 'ink', muted: 'muted', control: 'control', accent: 'accent', card: 'card' };
const places = { four: { rail: 90, button: 290 }, tall: { rail: 70, button: 300 } };
type Recite = React.ComponentProps<typeof MushafReciteBar>['recite'];
const stop = jest.fn();
const toggleHidden = jest.fn();
const recite = (snap: object, over: object = {}) =>
  ({ active: true, hidden: false, stop, toggleHidden, snap: { phase: 'listening', level: 0.5, ...snap }, ...over }) as unknown as Recite;
const Side = ({ r, resume, fits = true }: { r: Recite; resume?: string; fits?: boolean }) => (
  <>
    {fits ? <PageBarRail chrome={chrome} dark={false} places={places} right={39} /> : null}
    <PageBarPill chrome={chrome} dark={false} railFits={fits} />
    <MushafReciteBar recite={r} resume={resume} />
  </>
);
let tree: ReturnType<typeof create> | undefined;
const show = (el: React.ReactElement) => act(() => void (tree ? tree.update(el) : (tree = create(el))));
/** A bar comes and goes in under a third of a second (useEnterExit). */
const settle = () => act(() => void jest.advanceTimersByTime(600));
beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

const all = (id: string) => tree!.root.findAll(n => n.props.testID === id);
const has = (id: string) => all(id).length > 0;
const press = (id: string) => act(() => all(id).find(n => typeof n.props.onPress === 'function')!.props.onPress());
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  jest.clearAllMocks();
});

it('followed: the buttons in the margin, and nothing over the page', () => {
  show(<Side r={recite({})} />);
  expect(has('page-bar-rail')).toBe(true);
  expect(has('page-bar-pill')).toBe(false);
  press('recite-eye');
  press('recite-stop');
  expect(toggleHidden).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
});

it('something to say: its words at the foot, its buttons still in the margin and only there', () => {
  show(<Side r={recite({ stillReciting: true })} />);
  expect(has('recite-bar')).toBe(true);
  expect(has('recite-still-yes')).toBe(true);
  expect(all('recite-stop').filter(n => n.props.accessibilityRole === 'button' && typeof n.type === 'string')).toHaveLength(1);
  show(<Side r={recite({})} />);
  settle();
  expect(has('page-bar-pill')).toBe(false);
});

it('not listening, it is words alone: why not, or the offer to go on', () => {
  show(<Side r={recite({ phase: 'idle', reason: 'busy' }, { active: false })} />);
  expect(has('page-bar-rail')).toBe(false);
  expect(has('recite-stop')).toBe(true);
  show(<Side r={recite({ phase: 'idle' }, { active: false })} resume="Continue on page 12" />);
  expect(has('page-bar-rail')).toBe(false);
  expect(has('recite-continue')).toBe(true);
});

it('with no room in the margin, the whole bar is at the foot as before', () => {
  show(<Side fits={false} r={recite({})} />);
  expect(has('page-bar-rail')).toBe(false);
  expect(has('recite-eye')).toBe(true);
});
