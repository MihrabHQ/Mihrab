/**
 * Settings → Prayer times: the switch for Alatau's margin (`alatauMargin.test.ts` has what it does to
 * the times) is there for a reader of Alatau's timetable, and for nobody else.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from '../jest/tree';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      isDark: false,
      bg: '#FFFFFF',
      card: '#F5F5F5',
      text: '#111111',
      muted: '#666666',
      border: '#DDDDDD',
      accent: '#0F5132',
      accentSolid: '#0F5132',
      accentBg: '#E7F0EA',
      overlay: 'rgba(0,0,0,0.4)',
      danger: '#B91C1C',
    },
  }),
}));

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

// `mock`-prefixed so the factory below may close over them: jest hoists
// `jest.mock` above the declarations and guards against uninitialised
// captures by name.
const mockUpdateSettings = jest.fn();
let mockSettings: Record<string, unknown>;

jest.mock('../src/context/PrayerSettingsContext', () => ({
  ...require('../jest/settingsStandIn').settingsHooks(() => ({
    settings: mockSettings,
    updateSettings: mockUpdateSettings,
  })),
}));

import { CalculationCard } from '../src/screens/settings/CalculationCard';
import { DEFAULT_SETTINGS } from '../src/settings/types';

const at = (latitude: number, longitude: number) => ({
  ...DEFAULT_SETTINGS,
  locationMode: 'manual' as const,
  manualLatitude: latitude,
  manualLongitude: longitude,
});

function show(settings: Record<string, unknown>): ReactTestRenderer {
  mockSettings = settings;
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<CalculationCard onOpenMethodPicker={jest.fn()} onOpenOffsetsModal={jest.fn()} onOpenMadhabPicker={jest.fn()} />);
  });
  return tree;
}
const row = (tree: ReactTestRenderer) => tree.root.findAll(n => n.props?.title === 'settings.alatauMargin' && typeof n.props?.onValueChange === 'function');

beforeAll(() => jest.useFakeTimers({ now: new Date(2027, 7, 10), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'nextTick'] }));
afterAll(() => jest.useRealTimers());
beforeEach(() => mockUpdateSettings.mockClear());

it('is there in Alatau, off, and turns the setting on', () => {
  const [r] = row(show(at(43.6813, 77.116)));
  expect(r!.props.value).toBe(false);
  act(() => r!.props.onValueChange(true));
  expect(mockUpdateSettings).toHaveBeenCalledWith({ alatauUsualMargin: true });
});

it('is not there in Astana or in Stockholm, nor in Alatau once the year is over', () => {
  expect(row(show(at(51.1333, 71.4333)))).toHaveLength(0);
  expect(row(show(at(59.33, 18.07)))).toHaveLength(0);
  jest.setSystemTime(new Date(2028, 0, 1));
  expect(row(show(at(43.6813, 77.116)))).toHaveLength(0);
});
