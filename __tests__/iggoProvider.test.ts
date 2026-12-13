/**
 * IGGÖ as a source: the Islamische Glaubensgemeinschaft in Österreich's
 * unified calendar is Diyanet's tables for its nine cities to the minute
 * (eight of them on every day of June 2026 – May 2027, Vienna on every day
 * read back to 2023), so the app serves it with Diyanet's method on the
 * phone at the nearest of its nine cities (Linz at Diyanet's Leonding), and
 * Automatic in Austria picks it by the name Austria's mosques print it with.
 * Checked against every IGGÖ time read (19,710 at nine cities): none off.
 * On a few days IGGÖ's printed minute is not Diyanet's own, so IGGÖ's
 * cities take IGGÖ's correction list (mihrab-methods' `iggo`), not Diyanet's.
 */
jest.unmock('adhan');
jest.mock('../src/providers/aladhan', () => ({
  fetchAladhanTimes: jest.fn(async () => {
    throw new Error('AlAdhan must not be asked for IGGÖ');
  }),
}));

import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { computeDiyanetTimes } from '../src/providers/diyanetMethod';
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
    // Diyanet's method at the same point, on Vienna's clock whatever the phone's
    const d = computeDiyanetTimes({ ...VIENNA, date: new Date(2026, 11, 13, 12), school: 0, placeClock: { zone: 'Europe/Vienna' } as never });
    expect(r.timings).toEqual(d.timings);
  });

  it('takes IGGÖ’s own correction list, not Diyanet’s, where the two tables part by a minute', async () => {
    // mihrab-methods' iggo, Graz, 5 March 2026 — IGGÖ's sunrise is 06:25; Diyanet's list moves its own to 06:24
    const r = await fetchPrayerTimesUnified({ provider: 'iggo', latitude: 47.0707, longitude: 15.4395, date: new Date(2026, 2, 5, 12), calculationMethod: 'auto', school: 0 } as never);
    const t = r.timings;
    expect([t.Fajr, t.Sunrise, t.Dhuhr, t.Asr, t.Maghrib, t.Isha]).toEqual(['04:50', '06:25', '12:15', '15:17', '17:55', '19:18']);
  });

  it('Linz is at the point Diyanet’s program gives it, Diyanet’s Leonding: a minute from Diyanet’s Linz', async () => {
    // derislam.at, Linz, 1 January 2027: 06:00 07:47 12:11 14:05 16:25 18:00 (Diyanet's Linz: Fajr 05:59, Asr 14:04)
    const r = await fetchPrayerTimesUnified({ provider: 'iggo', latitude: 48.3069, longitude: 14.2858, date: new Date(2027, 0, 1, 12), calculationMethod: 'auto', school: 0 } as never);
    const t = r.timings;
    expect([t.Fajr, t.Sunrise, t.Dhuhr, t.Asr, t.Maghrib, t.Isha]).toEqual(['06:00', '07:47', '12:11', '14:05', '16:25', '18:00']);
    // Steyr, in Upper Austria, takes Linz's, as a mosque there prints its capital's
    const steyr = await fetchPrayerTimesUnified({ provider: 'iggo', latitude: 48.04, longitude: 14.42, date: new Date(2027, 0, 1, 12), calculationMethod: 'auto', school: 0 } as never);
    expect(steyr.timings).toEqual(r.timings);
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
