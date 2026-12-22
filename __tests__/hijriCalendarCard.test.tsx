/**
 * Settings › Hijri calendar: Automatic says which calendar it is following
 * now, by the same rule as the date itself — the prayer source's, else the
 * country's (`resolveHijriCalendar`). The card once asked by the source
 * alone, so a country's calendar from the feed would have moved the date
 * while the card went on naming the arithmetic one.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

let mockSettings: Record<string, unknown> = {};
jest.mock('../src/context/PrayerSettingsContext', () => ({
  usePrayerSettings: () => ({ settings: mockSettings, updateSettings: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../src/hooks/useAppPalette', () => {
  const palette = new Proxy({}, { get: () => '#000000' });
  return { useAppPalette: () => ({ palette, isDark: false }) };
});

import '../src/i18n';
import { HijriCalendarCard } from '../src/screens/settings/HijriCalendarCard';
import { setHijriFeed } from '../src/hijri/calendar';
import { hijriFeed, parseHijriFeed } from '../src/hijri/feedCalendars';
import { DEFAULT_SETTINGS } from '../src/settings/types';

const bundledFeed = hijriFeed();
afterAll(() => setHijriFeed(bundledFeed));

function textOf(over: object): string {
  mockSettings = { ...DEFAULT_SETTINGS, hijriCalendar: 'auto', dataProviderAuto: false, locationMode: 'manual', ...over };
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<HijriCalendarCard />);
  });
  const out: string[] = [];
  const walk = (n: unknown): void => {
    if (typeof n === 'string') out.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === 'object') walk((n as { children?: unknown }).children);
  };
  walk(tree.toJSON());
  act(() => tree.unmount());
  return out.join('\n');
}

const RABAT = { dataProvider: 'habous', manualLatitude: 34.0209, manualLongitude: -6.8416 };
const TUNIS = { dataProvider: 'aladhan', manualLatitude: 36.8065, manualLongitude: 10.1815 };

it("names the source's calendar", () => {
  expect(textOf(RABAT)).toMatch(/Now: Morocco — Ministry of Habous/);
});

it("names the country's calendar where the source has none, as the date follows it", () => {
  expect(textOf(TUNIS)).toMatch(/Now: Standard/);
  const raw = require('../src/providers/data/hijriCalendars.json');
  setHijriFeed(
    parseHijriFeed({
      ...raw,
      calendars: { ...raw.calendars, tunisiacal: { basis: 'calculated', sources: [], countries: ['TN'], before: 'khgt', names: { en: 'Tunisia — its own' }, months: [] } },
    })!,
  );
  expect(textOf(TUNIS)).toMatch(/Now: Tunisia — its own/);
  // and still by the source first
  expect(textOf({ ...TUNIS, dataProvider: 'diyanet' })).toMatch(/Now: Türkiye/);
});
