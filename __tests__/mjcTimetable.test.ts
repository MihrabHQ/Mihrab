/**
 * South Africa (the Muslim Judicial Council): its own method on the phone —
 * the minute the MJC prints for Cape Town, Automatic's choice within 60 km
 * of the city and nothing elsewhere in South Africa.
 *
 * The expected minutes are the ones the MJC's salaah-times page printed
 * (Fajr, sunrise, Dhuhr, Asr, Maghrib, Isha).
 */
jest.unmock('adhan');

import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { getMjcTimes } from '../src/providers/mjcTimetable';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { isCoordinateInMjcCapeTown, MJC_PLACES } from '../src/utils/mjcRegion';

const six = (t: Record<string, string>) => [t.Fajr, t.Sunrise, t.Dhuhr, t.Asr, t.Maghrib, t.Isha];
const noon = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const CAPE_TOWN = { latitude: -33.92, longitude: 18.42 };

describe('South Africa — the Muslim Judicial Council', () => {
  it('has the one place it publishes for', () => {
    expect(MJC_PLACES.map(p => p.name)).toEqual(['Cape Town']);
  });

  it.each([
    ['2026-10-01', ['04:59', '06:23', '12:36', '16:07', '18:49', '20:08']],
    ['2026-10-15', ['04:38', '06:05', '12:32', '16:09', '19:00', '20:21']],
    ['2026-12-01', ['03:47', '05:28', '12:35', '16:20', '19:43', '21:17']],
    ['2026-12-25', ['03:50', '05:34', '12:46', '16:31', '19:59', '21:36']],
  ] as const)('gives Cape Town on %s as the MJC printed it', async (iso, expected) => {
    const t = await getMjcTimes({ ...CAPE_TOWN, date: noon(iso), school: 0 });
    expect(six(t.timings as never)).toEqual([...expected]);
  });

  it.each([
    ['Cape Town', -33.92, 18.42],
    ['Stellenbosch', -33.93, 18.86],
    ['Paarl', -33.73, 18.97],
  ] as const)('%s is the MJC’s on Automatic', (_name, latitude, longitude) => {
    expect(isCoordinateInMjcCapeTown(latitude, longitude)).toBe(true);
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 'auto')).toBe('mjc');
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 3)).toBe('aladhan');
  });

  it('Johannesburg and Durban are not', async () => {
    expect(isCoordinateInMjcCapeTown(-26.2, 28.05)).toBe(false);
    expect(isCoordinateInMjcCapeTown(-29.86, 31.03)).toBe(false);
    await expect(getMjcTimes({ latitude: -26.2, longitude: 28.05, date: noon('2026-12-01') })).rejects.toThrow();
  });

  it('through the unified fetch, Cape Town is computed on the phone', async () => {
    const r = await fetchPrayerTimesUnified({ ...CAPE_TOWN, date: noon('2026-12-01'), provider: 'mjc', calculationMethod: 'auto', school: 0 } as never);
    expect(r.timings.Fajr).toBe('03:47');
    expect(r.timings.Isha).toBe('21:17');
  });
});
