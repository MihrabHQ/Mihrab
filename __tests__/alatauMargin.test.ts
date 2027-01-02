/**
 * Alatau, in Kazakhstan. For a day, 1 January 2027, the Spiritual Administration's site printed it
 * with five minutes of margin from 4 August to 31 December 2027, and test builds followed it and
 * offered its usual three as a setting. The site has had the three back since 2 January: one margin,
 * every day, and no setting. And the places an authority lists no more say that their times are calculated.
 */
import { methodCurrencyAt } from '../src/providers/methodCurrency';
import { METHOD_REVISION } from '../src/providers/methodRevisions';
import { nativePlaceFor } from '../src/providers/nativeDays';
import { getKazakhstanTimes } from '../src/providers/ministryTimetables';
import { calculationPreferencesKey, setCalculationPreferences } from '../src/prayer/calculationPreferences';

const ALATAU = { latitude: 43.6813, longitude: 77.116 };
const day = async (date: Date) => {
  const { timings } = await getKazakhstanTimes({ ...ALATAU, date });
  return (['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const).map(k => (timings[k] as string).slice(0, 5));
};

it('gives Alatau the minutes its site prints, on both sides of 4 August 2027 and on the year’s last day', async () => {
  expect(await day(new Date(2027, 7, 3))).toEqual(['03:07', '04:39', '12:01', '17:06', '19:16', '20:48']);
  expect(await day(new Date(2027, 7, 4))).toEqual(['03:08', '04:40', '12:01', '17:05', '19:15', '20:46']);
  expect(await day(new Date(2027, 11, 31))).toEqual(['05:58', '07:22', '11:57', '14:44', '16:27', '17:50']);
  expect(methodCurrencyAt('kazakhstan', ALATAU.latitude, ALATAU.longitude, new Date(2027, 7, 4)).state).toBe('current');
});

it('takes no notice of the setting a test build saved', async () => {
  setCalculationPreferences({ alatauUsualMargin: true } as never);
  expect(calculationPreferencesKey(3)).toBe('');
  expect((await day(new Date(2027, 7, 4)))[1]).toBe('04:40');
  const source = { provider: 'kazakhstan' as const, ...ALATAU, calculationMethod: 'auto' as const, school: 1 };
  expect(await nativePlaceFor(source, new Date(2027, 7, 4))).toMatchObject({ authority: 'kazakhstan', revision: METHOD_REVISION.kazakhstan });
});

it('says so at an Indonesian place the ministry lists no more, from the day after its last printed one', () => {
  const places = require('../src/providers/data/kemenagPlaces.json') as { id: number; lat: number; lon: number }[];
  const sofifi = places.find(p => p.id === 474)!;
  const bandaAceh = places.find(p => p.id === 1)!;
  expect(methodCurrencyAt('indonesia', sofifi.lat, sofifi.lon, new Date(2027, 1, 28)).state).toBe('current');
  expect(methodCurrencyAt('indonesia', sofifi.lat, sofifi.lon, new Date(2027, 2, 1)).state).toBe('apart');
  expect(methodCurrencyAt('indonesia', bandaAceh.lat, bandaAceh.lon, new Date(2027, 2, 1)).state).toBe('current');
});
