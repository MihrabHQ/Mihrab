/**
 * Alatau, in Kazakhstan: the Spiritual Administration prints it with five minutes of margin from
 * 4 August to 31 December 2027 and three on every other day. The app shows the printed times, and a
 * reader there can keep the three. Nobody else is asked, and nobody else's times move.
 * And the places an authority lists no more say that their times are calculated.
 */
import { _resetCalculationPreferencesForTests, calculationPreferencesKey, setCalculationPreferences } from '../src/prayer/calculationPreferences';
import { methodCurrencyAt } from '../src/providers/methodCurrency';
import { METHOD_REVISION } from '../src/providers/methodRevisions';
import { nativePlaceFor } from '../src/providers/nativeDays';
import { alatauHasChoice, getKazakhstanTimes } from '../src/providers/ministryTimetables';

const ALATAU = { latitude: 43.6813, longitude: 77.116 };
const ASTANA = { latitude: 51.1333, longitude: 71.4333 };
const aug4 = new Date(2027, 7, 4);
const aug3 = new Date(2027, 7, 3);
const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

async function day(at: { latitude: number; longitude: number }, date: Date, usual: boolean) {
  setCalculationPreferences({ alatauUsualMargin: usual });
  const { timings } = await getKazakhstanTimes({ ...at, date });
  return (['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const).map(k => minutes(timings[k] as string));
}

afterEach(_resetCalculationPreferencesForTests);

it('moves four times by two minutes, on those days alone', async () => {
  const printed = await day(ALATAU, aug4, false);
  const usual = await day(ALATAU, aug4, true);
  expect(printed.map((m, i) => m - usual[i]!)).toEqual([0, -2, 2, 2, 2, 0]);
  expect(await day(ALATAU, aug3, true)).toEqual(await day(ALATAU, aug3, false));
  expect(await day(ASTANA, aug4, true)).toEqual(await day(ASTANA, aug4, false));
});

it('is offered to a reader there, until the year is out', () => {
  expect(alatauHasChoice(ALATAU.latitude, ALATAU.longitude, new Date(2027, 0, 1))).toBe(true);
  expect(alatauHasChoice(ALATAU.latitude, ALATAU.longitude, new Date(2028, 0, 1))).toBe(false);
  expect(alatauHasChoice(ASTANA.latitude, ASTANA.longitude, aug4)).toBe(false);
});

it('keeps the two apart in the cache, and adds nothing to anyone else’s key', () => {
  expect(calculationPreferencesKey(3)).toBe('');
  setCalculationPreferences({ alatauUsualMargin: true });
  expect(calculationPreferencesKey(3)).toBe('am=3');
});

it('says which times are not the timetable’s', () => {
  expect(methodCurrencyAt('kazakhstan', ALATAU.latitude, ALATAU.longitude, aug4).state).toBe('current');
  setCalculationPreferences({ alatauUsualMargin: true });
  expect(methodCurrencyAt('kazakhstan', ALATAU.latitude, ALATAU.longitude, aug4).state).toBe('usualMargin');
  expect(methodCurrencyAt('kazakhstan', ALATAU.latitude, ALATAU.longitude, aug3).state).toBe('current');
  expect(methodCurrencyAt('kazakhstan', ASTANA.latitude, ASTANA.longitude, aug4).state).toBe('current');
});

it('says so at an Indonesian place the ministry lists no more, from the day after its last printed one', () => {
  const places = require('../src/providers/data/kemenagPlaces.json') as { id: number; lat: number; lon: number }[];
  const sofifi = places.find(p => p.id === 474)!;
  const bandaAceh = places.find(p => p.id === 1)!;
  expect(methodCurrencyAt('indonesia', sofifi.lat, sofifi.lon, new Date(2027, 1, 28)).state).toBe('current');
  expect(methodCurrencyAt('indonesia', sofifi.lat, sofifi.lon, new Date(2027, 2, 1)).state).toBe('apart');
  expect(methodCurrencyAt('indonesia', bandaAceh.lat, bandaAceh.lon, new Date(2027, 2, 1)).state).toBe('current');
});

it('leaves the alerts of days not made yet to the app where the usual margin is kept: the native method has the printed one alone', async () => {
  const source = { provider: 'kazakhstan' as const, latitude: ALATAU.latitude, longitude: ALATAU.longitude, calculationMethod: 'auto' as const, school: 1 };
  expect(await nativePlaceFor(source, aug3)).toMatchObject({ authority: 'kazakhstan', revision: METHOD_REVISION.kazakhstan });
  setCalculationPreferences({ alatauUsualMargin: true });
  expect(await nativePlaceFor(source, aug3)).toBeNull();
  expect(await nativePlaceFor({ ...source, latitude: ASTANA.latitude, longitude: ASTANA.longitude }, aug3)).not.toBeNull();
});
