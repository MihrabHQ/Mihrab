/**
 * Today as it was last shown, for a later launch of the same day
 * (`hooks/keptDay.ts`): taken only where everything that decides a time is what
 * it was. A wrong minute is the worst this app can do, so each of those is
 * moved here in turn, and each must turn the kept day down.
 */
const mockStore = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (k: string) => mockStore.get(k),
    set: (k: string, v: string) => void mockStore.set(k, v),
    remove: (k: string) => mockStore.delete(k),
    contains: (k: string) => mockStore.has(k),
    getAllKeys: () => [...mockStore.keys()],
  }),
}));
const mockVersion = { label: '2.47.0 (364)' };
jest.mock('../src/appVersion', () => ({ getInstalledAppVersionLabel: () => mockVersion.label }));
const mockSkew = { seconds: 0 };
jest.mock('../src/providers/clockSkew', () => ({ ...jest.requireActual('../src/providers/clockSkew'), deviceClockSkewSeconds: () => mockSkew.seconds }));
const mockPending: { shift: unknown } = { shift: null };
jest.mock('../src/prayer/timezoneShift', () => ({ ...jest.requireActual('../src/prayer/timezoneShift'), pendingTimezoneShift: () => mockPending.shift }));
const mockLists = { key: 'list-1' };
jest.mock('../src/providers/swedenCorrections', () => ({ ...jest.requireActual('../src/providers/swedenCorrections'), correctionsKey: () => mockLists.key }));

import { keepDay, keptDay, sameDay, type ReadyDay } from '../src/hooks/keptDay';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import type { PrayerAppSettings } from '../src/settings/types';
import { addDays, startOfLocalDay } from '../src/utils/prayerTimes';

/** Kept on Android alone (launchPrintsNotInBackups). */
beforeEach(() => {
  require('react-native').Platform.OS = 'android';
});


const NOW = new Date(2026, 11, 27, 9, 0);
const LATER = new Date(2026, 11, 27, 21, 40);
const times = { Fajr: '06:04', Sunrise: '08:38', Dhuhr: '11:54', Asr: '12:50', Maghrib: '14:59', Isha: '17:17' };
const settings: PrayerAppSettings = {
  ...DEFAULT_SETTINGS,
  locationOnboardingComplete: true,
  locationMode: 'automatic',
  lastFetchedLatitude: 59.33123,
  lastFetchedLongitude: 18.06777,
  autoLocationLabel: 'Stockholm',
};
const day: ReadyDay = {
  phase: 'ready',
  latitude: 59.33123,
  longitude: 18.06777,
  cityName: 'Stockholm',
  baseDate: startOfLocalDay(NOW),
  today: times,
  tomorrow: { ...times, Fajr: '06:05' },
  week: [times, { ...times, Fajr: '06:05' }],
  widgetWeek: [times],
  past: [{ ...times, Fajr: '06:03' }],
  fromAuto: true,
  timezoneShift: null,
};

beforeEach(() => {
  mockStore.clear();
  mockVersion.label = '2.47.0 (364)';
  mockSkew.seconds = 0;
  mockPending.shift = null;
  mockLists.key = 'list-1';
  // `keepDay` writes a day once: another first, so that every test's own is written.
  keepDay(settings, { ...day, week: [times] }, NOW);
  keepDay(settings, day, NOW);
});

it('gives the day back later the same day, as the load gave it', () => {
  const kept = keptDay(settings, LATER);
  expect(kept).toMatchObject({ phase: 'ready', today: day.today, tomorrow: day.tomorrow, week: day.week, past: day.past, cityName: 'Stockholm', fromAuto: true, latitude: 59.33123 });
  expect(kept?.provisional).toBeUndefined();
  expect(sameDay(kept!, day)).toBe(true);
});

const moved: Array<[string, () => PrayerAppSettings | void, Date?]> = [
  ['another date', () => undefined, addDays(NOW, 1)],
  ['another place, however near', () => ({ ...settings, lastFetchedLatitude: 59.33124 })],
  ['a place of the reader\u2019s own', () => ({ ...settings, locationMode: 'manual', manualLatitude: -6.2, manualLongitude: 106.8 })],
  ['another source', () => ({ ...settings, dataProviderAuto: false, dataProvider: 'aladhan' })],
  ['another method', () => ({ ...settings, calculationMethod: 3 })],
  ['the other Asr', () => ({ ...settings, school: settings.school === 1 ? 0 : 1 })],
  ['a prayer moved by hand', () => ({ ...settings, prayerOffsets: { ...settings.prayerOffsets, Fajr: 1 } })],
  ['another Imsak', () => ({ ...settings, imsakRule: 20 })],
  ['another rule for high latitudes', () => ({ ...settings, highLatitudeRule: 'angle' as never })],
  ['an angle of the reader\u2019s own', () => ({ ...settings, customFajrAngle: 17.5 })],
  ['another build of the app', () => void (mockVersion.label = '2.48.0 (365)')],
  ['the phone\u2019s clock a minute off the server\u2019s', () => void (mockSkew.seconds = 60)],
  ['a newer correction list', () => void (mockLists.key = 'list-2')],
  ['a change of clocks not yet told', () => void (mockPending.shift = { from: 60, to: 0 })],
  ['no place chosen yet', () => ({ ...settings, locationOnboardingComplete: false })],
];
it.each(moved.map(([what, move, at]) => ({ what, move, at })))('is no kept day with $what', ({ move, at }) => {
  expect(keptDay(settings, LATER)).not.toBeNull();
  const s = move() ?? settings;
  expect(keptDay(s, at ?? LATER)).toBeNull();
});

it('is no kept day where what is stored does not read as times', () => {
  const raw = mockStore.get('@mihrab/keptDay/v1')!;
  for (const bad of ['', '{', raw.replace('"06:04"', '"--"'), raw.replace(/"week":\[.*?\]/, '"week":[]'), raw.replace(/"past":\[.*\]/, '"past":7')]) {
    mockStore.set('@mihrab/keptDay/v1', bad);
    expect(keptDay(settings, LATER)).toBeNull();
  }
});

it('keeps only a settled day: not a stand-in, not another place\u2019s, not another date\u2019s', () => {
  mockStore.clear();
  keepDay(settings, { ...day, provisional: true }, NOW);
  keepDay(settings, { ...day, usingLocalFallback: true }, NOW);
  keepDay(settings, { ...day, latitude: 1, longitude: 2 }, NOW);
  keepDay(settings, { ...day, baseDate: startOfLocalDay(addDays(NOW, -1)) }, NOW);
  expect(mockStore.has('@mihrab/keptDay/v1')).toBe(false);
});

it('does not write the place down', () => {
  const raw = mockStore.get('@mihrab/keptDay/v1')!;
  expect(raw).not.toMatch(/59\.3|18\.0|Stockholm/);
});

it('a load\u2019s answer replaces what is shown wherever a time, the place or a notice differs', () => {
  expect(sameDay(day, { ...day, week: [{ ...times, Maghrib: '15:00' }, day.week[1]!] })).toBe(false);
  expect(sameDay(day, { ...day, cityName: 'Solna' })).toBe(false);
  expect(sameDay(day, { ...day, timezoneShift: { from: 60, to: 0 } as never })).toBe(false);
  expect(sameDay({ phase: 'idle' }, day)).toBe(false);
  expect(sameDay(day, { ...day, widgetWeek: [times] })).toBe(true);
});
