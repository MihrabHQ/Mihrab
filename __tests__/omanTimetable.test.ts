/**
 * Oman — the Ministry of Endowments and Religious Affairs' own method on the
 * phone: the published minute at its 86 places, as mihrab-methods prints
 * it, Automatic's choice throughout the country and nothing outside it.
 *
 * The expected minutes are the Ministry's own (its web calendar, Muscat in
 * December 2026) and mihrab-methods' `timesFor(place, date)` at the place's
 * point. Before this was committed the provider was checked against
 * mihrab-methods at every listed place on 146 dates of 2026–2028: 75,336
 * times, none off.
 */
jest.unmock('adhan');

import { getOmanTimes } from '../src/providers/omanTimetable';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { isCoordinateInOman, OMAN_PLACES } from '../src/utils/omanRegion';
import { methodCurrency } from '../src/providers/methodCurrency';

type Six = readonly [string, string, string, string, string, string];
const six = (t: Record<string, string>) => [t.Fajr, t.Sunrise, t.Dhuhr, t.Asr, t.Maghrib, t.Isha];
const noon = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

const MUSCAT = { latitude: 23.5833, longitude: 58.2833 };

describe('Oman — the Ministry of Endowments and Religious Affairs', () => {
  it('lists the Ministry’s 86 places, each in the country', () => {
    expect(OMAN_PLACES).toHaveLength(86);
    // Musandam, Bukha and Dibba al Bayah too, across the Emirates from the rest
    for (const p of OMAN_PLACES) expect(isCoordinateInOman(p.lat, p.lon)).toBe(true);
  });

  it.each([
    // the Ministry's own calendar for Muscat
    ['2026-12-11', ['05:18', '06:39', '12:05', '15:06', '17:26', '18:42']],
    ['2026-12-13', ['05:19', '06:40', '12:06', '15:07', '17:27', '18:42']],
  ] as const)('gives Muscat %s as the Ministry does', async (date, want: Six) => {
    const r = await getOmanTimes({ ...MUSCAT, date: noon(date), school: 0 });
    expect(r.source).toBe('local');
    expect(r.timezone).toBe('Asia/Muscat');
    expect(six(r.timings as never)).toEqual([...want]);
  });

  it('a Hanafi reader’s Asr is the method’s at two shadow lengths', async () => {
    const shafii = await getOmanTimes({ ...MUSCAT, date: noon('2026-06-21'), school: 0 });
    const hanafi = await getOmanTimes({ ...MUSCAT, date: noon('2026-06-21'), school: 1 });
    expect(minutes(hanafi.timings.Asr)).toBeGreaterThan(minutes(shafii.timings.Asr) + 40);
    expect(hanafi.timings.Maghrib).toBe(shafii.timings.Maghrib);
  });

  it.each([
    ['Muscat', 23.588, 58.3829],
    ['Salalah', 17.02, 54.09],
    ['Sohar', 24.35, 56.71],
    ['Khasab, in Musandam', 26.18, 56.25],
    ['the Rub al Khali, far from any listed place', 19.0, 53.5],
  ] as const)('%s is the Ministry’s on Automatic', (_name, latitude, longitude) => {
    expect(isCoordinateInOman(latitude, longitude)).toBe(true);
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 'auto')).toBe('oman');
    // a method chosen by hand stays
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 3)).toBe('aladhan');
  });

  it('across the borders it has nothing to say', async () => {
    expect(isCoordinateInOman(25.2, 55.27)).toBe(false); // Dubai
    expect(isCoordinateInOman(24.47, 54.37)).toBe(false); // Abu Dhabi
    expect(isCoordinateInOman(15.35, 44.2)).toBe(false); // Sanaa
    expect(isCoordinateInOman(24.71, 46.67)).toBe(false); // Riyadh
    await expect(getOmanTimes({ latitude: 25.2, longitude: 55.27, date: noon('2026-06-21') })).rejects.toThrow();
  });

  it('is current over the years its tables were checked', () => {
    expect(methodCurrency('oman', new Date(2027, 5, 1, 12)).state).toBe('current');
    expect(methodCurrency('oman', new Date(2023, 5, 1, 12)).state).toBe('beyond');
  });
});
