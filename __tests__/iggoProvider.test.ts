/**
 * IGGÖ as a source: the Islamische Glaubensgemeinschaft in Österreich's
 * unified calendar is Diyanet's tables for its nine cities to the minute
 * (eight of them on every day of June 2026 – May 2027, Vienna on every day
 * read back to 2023), so the app serves it with Diyanet's method on the
 * phone, and Automatic in Austria picks it by the name Austria's mosques
 * print it with.
 */
jest.unmock('adhan');
jest.mock('../src/providers/aladhan', () => ({
  fetchAladhanTimes: jest.fn(async () => {
    throw new Error('AlAdhan must not be asked for IGGÖ');
  }),
}));

import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { isDiyanetSource, providerHidesCalculationMethod, providerHidesHanafiAsr } from '../src/settings/providerUi';
import { PRAYER_DATA_PROVIDERS } from '../src/settings/providersCatalog';

const VIENNA = { latitude: 48.2082, longitude: 16.3738 };

describe('IGGÖ', () => {
  it('serves Diyanet’s day, which is IGGÖ’s printed one', async () => {
    // derislam.at, Wien, 13 December 2026: 05:43 07:30 11:54 13:47 16:07 17:42
    const r = await fetchPrayerTimesUnified({ provider: 'iggo', ...VIENNA, date: new Date(2026, 11, 13, 12), calculationMethod: 'auto', school: 0 } as never);
    const t = r.timings;
    expect([t.Fajr, t.Sunrise, t.Dhuhr, t.Asr, t.Maghrib, t.Isha]).toEqual(['05:43', '07:30', '11:54', '13:47', '16:07', '17:42']);
    const d = await fetchPrayerTimesUnified({ provider: 'diyanet', ...VIENNA, date: new Date(2026, 11, 13, 12), calculationMethod: 'auto', school: 0 } as never);
    expect(r.timings).toEqual(d.timings);
  });

  it.each([
    ['Wien', 48.2082, 16.3738],
    ['Graz', 47.0707, 15.4395],
    ['Innsbruck', 47.2692, 11.4041],
    ['Bregenz', 47.5031, 9.7471],
    ['Eisenstadt', 47.8455, 16.5233],
  ] as const)('%s is IGGÖ’s on Automatic, and a method chosen by hand stays', (_name, latitude, longitude) => {
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 'auto')).toBe('iggo');
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 3)).toBe('aladhan');
  });

  it.each([
    ['München', 48.1351, 11.582],
    ['Bratislava', 48.1486, 17.1077],
    ['Zürich', 47.3769, 8.5417],
  ] as const)('%s, across the border, is not', (_name, latitude, longitude) => {
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 'auto')).not.toBe('iggo');
  });

  it('is in the list, keeps the Hanafi switch and hides the method picker, as Diyanet does', () => {
    expect(PRAYER_DATA_PROVIDERS.some(p => p.id === 'iggo')).toBe(true);
    expect(isDiyanetSource('iggo')).toBe(true);
    expect(providerHidesCalculationMethod('iggo')).toBe(true);
    expect(providerHidesHanafiAsr('iggo')).toBe(false);
  });
});
