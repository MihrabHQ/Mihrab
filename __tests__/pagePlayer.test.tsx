/**
 * The recitation's controls in the muṣḥaf's strip (src/quran/audio/PagePlayer.tsx).
 */
import * as React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create } from '../jest/tree';
import { PageTurnButtons } from '../src/quran/PageTurnButtons';
import { PageBarPill, PageBarRail, PageBarStrip, usePageBar } from '../src/quran/recite/pageBar';
import type { ToneChrome } from '../src/quran/mushafTone';
import type { PlaybackStatus } from '../src/quran/audio/playback';

jest.mock('../src/quran/audio/playback', () => ({
  usePlaybackStatus: jest.fn(),
  pausePlayback: jest.fn(),
  resumePlayback: jest.fn(),
  skipToNextAyah: jest.fn(),
  skipToPreviousAyah: jest.fn(),
  stopPlayback: jest.fn(),
}));
jest.mock('../src/quran/audio/useProgressWhileActive', () => ({ useProgressWhileActive: () => ({ position: 2, duration: 8 }) }));
jest.mock('../src/quran/audio/ReciterPickerSheet', () => ({ ReciterPickerSheet: (p: { visible: boolean }) => (p.visible ? 'reciters' : null) }));
jest.mock('../src/quran/audio/WholeSurahNotice', () => ({ WholeSurahNotice: () => 'whole surah' }));
jest.mock('../src/components/ui/ChoiceSheet', () => ({
  ChoiceSheet: (p: { visible: boolean }) => (p.visible ? 'menu' : null),
}));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({ isDark: false, palette: new Proxy({}, { get: () => '#123456' }) }),
}));
import '../src/i18n';
import { ChoiceSheet } from '../src/components/ui/ChoiceSheet';
import { ReciterPickerSheet } from '../src/quran/audio/ReciterPickerSheet';
import { PagePlayer, PagePlayerNotice } from '../src/quran/audio/PagePlayer';
import * as playback from '../src/quran/audio/playback';

const chrome: ToneChrome = { ink: 'ink', muted: 'muted', control: 'control', accent: 'accent', card: 'card' };
const jump = jest.fn();
const still = { active: null, playing: false, loading: false, reciterId: 'husary', looping: false, range: null, gap: null, needsDownload: null };
const play = (over: object = {}) =>
  jest.mocked(playback.usePlaybackStatus).mockReturnValue({ ...still, active: { surah: 78, ayah: 3 }, playing: true, ...over } as unknown as PlaybackStatus);
const Listening = () => {
  usePageBar(<Text testID="listening">listening</Text>);
  return null;
};
const Reader = ({ full = false, listening = false }) => (
  <>
    {full ? <PageBarPill chrome={chrome} dark={false} /> : (
      <PageBarStrip chrome={chrome} dark={false} trailing={<Text testID="full-screen">⛶</Text>}>
        <Text testID="slider">582 / 604</Text>
      </PageBarStrip>
    )}
    <PagePlayerNotice raised={full} />
    <PagePlayer page={582} onPressPage={jump} />
    {listening ? <Listening /> : null}
  </>
);
type Tree = ReturnType<typeof create>;
let tree: Tree;
const show = (el: React.ReactElement) => act(() => void (tree ? tree.update(el) : (tree = create(el))));
/** A bar comes and goes in under a third of a second (useEnterExit). */
const settle = () => act(() => void jest.advanceTimersByTime(600));
beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

const all = (id: string) => tree.root.findAll(n => n.props.testID === id);
const has = (id: string) => all(id).length > 0;
const press = (id: string) => act(() => all(id).find(n => typeof n.props.onPress === 'function')!.props.onPress());
afterEach(() => {
  act(() => tree.unmount());
  tree = undefined as unknown as Tree;
  jest.clearAllMocks();
});

it('is in the strip while a recitation is up, over a slider that keeps its place', () => {
  jest.mocked(playback.usePlaybackStatus).mockReturnValue(still as unknown as PlaybackStatus);
  show(<Reader />);
  expect(has('page-bar-strip')).toBe(false);
  play();
  show(<Reader />);
  expect(has('slider')).toBe(true);
  expect(has('full-screen')).toBe(true);
  const [strip] = all('page-bar-strip');
  expect(StyleSheet.flatten(strip?.props.style)).toMatchObject({ position: 'absolute', top: 0, bottom: 0 });
  const [words] = all('page-player-words');
  expect(words?.props.accessibilityLabel).toMatch(/^An-Naba, .*78:3.*, p\. 582, .*Husary/i);
});

it('its buttons, and a pause that becomes a play', () => {
  play();
  show(<Reader />);
  press('page-player-previous');
  press('page-player-next');
  press('page-player-play');
  press('page-player-stop');
  for (const f of [playback.skipToPreviousAyah, playback.skipToNextAyah, playback.pausePlayback, playback.stopPlayback]) expect(f).toHaveBeenCalledTimes(1);
  play({ playing: false });
  show(<Reader />);
  press('page-player-play');
  expect(playback.resumePlayback).toHaveBeenCalledTimes(1);
});

it('its words open what the slider had, and the reciter', () => {
  play();
  show(<Reader />);
  press('page-player-words');
  const menu = () => tree.root.findByType(ChoiceSheet).props;
  expect(menu().visible).toBe(true);
  const [page, reciter] = menu().choices;
  act(() => { menu().onClose(); page.onPress(); });
  expect(jump).toHaveBeenCalledTimes(1);
  // As the sheet does it: closed first, then the choice.
  press('page-player-words');
  act(() => { menu().onClose(); reciter.onPress(); });
  expect(menu().visible).toBe(false);
  expect(tree.root.findByType(ReciterPickerSheet).props.visible).toBe(true);
  // Stopped with the sheet up: hidden, and then gone.
  jest.mocked(playback.usePlaybackStatus).mockReturnValue(still as unknown as PlaybackStatus);
  show(<Reader />);
  expect(tree.root.findAllByType(ReciterPickerSheet)).toHaveLength(0);
  settle();
  expect(has('page-bar-strip')).toBe(false);
});

it('speed and repeat are said before the reciter', () => {
  play({ range: { round: 2, rounds: 5 } });
  show(<Reader />);
  const text = String(all('page-player-sub')[0]?.props.children);
  expect(text.indexOf('↻ 2/5')).toBeGreaterThan(0);
  expect(text.indexOf('↻ 2/5')).toBeLessThan(text.indexOf('Husary'));
});

it('a listening bar is shown before it, and it is back after', () => {
  play();
  show(<Reader listening />);
  expect(has('listening')).toBe(true);
  expect(has('page-player-words')).toBe(false);
  show(<Reader />);
  expect(has('page-player-words')).toBe(true);
});

it('in full screen it is the pill, and why it stopped lies above it', () => {
  play({ gap: { surah: 78, ayah: 4 } });
  show(<Reader full />);
  expect(has('page-bar-pill')).toBe(true);
  const bottom = () => {
    const box = tree.root.findAll(n => n.props.pointerEvents === 'box-none' && n.findAll(m => m.props.testID === 'page-player-notice').length > 0).at(-1);
    return StyleSheet.flatten(box?.props.style).bottom as number;
  };
  const raised = bottom();
  show(<Reader />);
  expect(raised - bottom()).toBe(60);
});

describe('on its side, in full screen', () => {
  const places = { four: { rail: 90, button: 290 }, tall: { rail: 70, button: 300 } };
  const Side = ({ listening = false }) => (
    <>
      <PageTurnButtons at={{ left: 40, right: 40 }} top={null} lowered={places} next previous turnPage={jest.fn()} ground="g" ink="i" />
      <PageBarRail chrome={chrome} dark={false} places={places} right={39} />
      <PageBarPill chrome={chrome} dark={false} railFits />
      <PagePlayer page={582} onPressPage={jump} />
      {listening ? <Listening /> : null}
    </>
  );
  const topOf = (id: string) => {
    const style = all(id).find(n => typeof n.props.style === 'function')!.props.style as (s: { pressed: boolean }) => object;
    return (StyleSheet.flatten(style({ pressed: false })) as { top?: number | string }).top;
  };

  it('is a column of its four buttons on the right, both page buttons under it, and no pill', () => {
    play();
    show(<Side />);
    expect(has('page-bar-pill')).toBe(false);
    expect(has('page-player-words')).toBe(false);
    expect(StyleSheet.flatten(all('page-bar-rail')[0]?.props.style)).toMatchObject({ position: 'absolute', right: 39, top: 90 });
    expect([topOf('turn-left'), topOf('turn-right')]).toEqual([290, 290]);
    for (const b of ['stop', 'previous', 'play', 'next']) press(`page-player-${b}`);
    for (const f of [playback.stopPlayback, playback.skipToPreviousAyah, playback.pausePlayback, playback.skipToNextAyah]) expect(f).toHaveBeenCalledTimes(1);
  });

  it('the page buttons are back in the middle when it stops', () => {
    jest.mocked(playback.usePlaybackStatus).mockReturnValue(still as unknown as PlaybackStatus);
    show(<Side />);
    expect(has('page-bar-rail')).toBe(false);
    expect(topOf('turn-left')).not.toBe(290);
  });

  it('a listening bar that is only words is still the pill', () => {
    play();
    show(<Side listening />);
    expect(has('page-bar-rail')).toBe(false);
    expect(has('page-bar-pill')).toBe(true);
    expect(topOf('turn-right')).not.toBe(290);
  });
});
