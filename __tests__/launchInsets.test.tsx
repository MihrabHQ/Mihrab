/** The first render's insets on Android (src/boot/launchInsets.tsx). */
import * as React from 'react';
import { act } from 'react';
import { Dimensions, Platform } from 'react-native';
import { create } from '../jest/tree';

const mockStore = new Map<string, string>();
const mockLive = { insets: { top: 24, right: 0, bottom: 16, left: 0 }, frame: { x: 0, y: 0, width: 393, height: 851 } };
let mockAtStart: typeof mockLive | null = null;

jest.mock('../src/boot/launchReads', () => ({
  LAUNCH_KEYS: { insets: 'insets' },
  launchReadNow: (k: string) => mockStore.get(k) ?? null,
  launchKeep: (k: string, v: string) => void mockStore.set(k, v),
}));
jest.mock('react-native-safe-area-context', () => ({
  get initialWindowMetrics() {
    return mockAtStart;
  },
  useSafeAreaInsets: () => mockLive.insets,
  useSafeAreaFrame: () => mockLive.frame,
}));

import { KeepInsets, launchMetrics, _resetLaunchInsetsForTests } from '../src/boot/launchInsets';

const os = Platform.OS;
let screen: jest.SpyInstance;
beforeEach(() => {
  Platform.OS = 'android';
  mockStore.clear();
  mockAtStart = null;
  _resetLaunchInsetsForTests();
  screen = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 393, height: 851, scale: 2.75, fontScale: 1 });
});
afterEach(() => {
  Platform.OS = os;
  screen.mockRestore();
});
const keep = () => act(() => void create(<KeepInsets />));

it('waits to be told on a first launch', () => {
  expect(launchMetrics()).toBeNull();
});

it('takes the last launch’s, on the screen they were read on', () => {
  keep();
  expect(launchMetrics()).toEqual(mockLive);
  screen.mockReturnValue({ width: 851, height: 393, scale: 2.75, fontScale: 1 });
  expect(launchMetrics()).toBeNull();
});

it('takes the window’s own over the kept ones, once', () => {
  keep();
  mockAtStart = { ...mockLive, insets: { ...mockLive.insets, top: 48 } };
  expect(launchMetrics()?.insets.top).toBe(48);
  expect(launchMetrics()?.insets.top).toBe(24);
});

it.each(['', '{', '{"screen":"393x851@2.75"}', '{"screen":"393x851@2.75","insets":{"top":"a"},"frame":{"x":0,"y":0,"width":1,"height":1}}'])('does not take %s', raw => {
  mockStore.set('insets', raw);
  expect(launchMetrics()).toBeNull();
});

it('is Android’s alone', () => {
  keep();
  Platform.OS = 'ios';
  expect(launchMetrics()).toBeNull();
});
