/**
 * Sri Lanka (the All Ceylon Jamiyyathul Ulama): its own method on the phone —
 * the table's minute in each of its 13 zones, the same every year by the
 * month and the day, Automatic's choice on the island and nothing outside it.
 *
 * The expected minutes are the ones ACJU's monthly timetables print, in
 * every case below (Fajr, sunrise, Dhuhr, Asr, Maghrib, Isha; the Hanafi
 * Asr is the table's own column beside them).
 */
jest.unmock('adhan');

import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { getSrilankaTimes } from '../src/providers/srilankaTimetable';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { isCoordinateInSrilanka, SRILANKA_ZONES, srilankaZoneAt } from '../src/utils/srilankaRegion';
import { methodCurrency } from '../src/providers/methodCurrency';

type Six = readonly [string, string, string, string, string, string];
const six = (t: Record<string, string>) => [t.Fajr, t.Sunrise, t.Dhuhr, t.Asr, t.Maghrib, t.Isha];
const noon = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

const COLOMBO = { latitude: 6.93, longitude: 79.86 };
const JAFFNA = { latitude: 9.66, longitude: 80.02 };
const KANDY = { latitude: 7.29, longitude: 80.63 };
const HAMBANTOTA = { latitude: 6.12, longitude: 81.12 };

describe('Sri Lanka — the All Ceylon Jamiyyathul Ulama', () => {
  it('lists the table’s 13 zones, each with its own minutes (the seventh the Hanafi Asr’s)', () => {
    expect(SRILANKA_ZONES).toHaveLength(13);
    for (const z of SRILANKA_ZONES) {
      expect(z.minutes).toHaveLength(7);
      expect(srilankaZoneAt(z.lat, z.lon)!.id).toBe(z.id);
    }
    expect(srilankaZoneAt(COLOMBO.latitude, COLOMBO.longitude)!.name).toBe('Colombo, Gampaha, Kalutara');
  });

  it.each([
    ['Colombo', COLOMBO, '2026-01-01', ['05:00', '06:22', '12:15', '15:37', '18:07', '19:21'], '16:29'],
    ['Colombo', COLOMBO, '2026-06-21', ['04:32', '05:57', '12:14', '15:41', '18:30', '19:46'], '16:43'],
    // the table is the same every year, by the month and the day; 29 February in a leap year
    ['Jaffna', JAFFNA, '2028-02-29', ['05:08', '06:26', '12:25', '15:44', '18:23', '19:32'], '16:43'],
    ['Kandy', KANDY, '2027-09-15', ['04:41', '05:58', '12:04', '15:12', '18:09', '19:18'], '16:22'],
    ['Hambantota', HAMBANTOTA, '2026-12-14', ['04:46', '06:09', '12:03', '15:25', '17:57', '19:11'], '16:18'],
  ] as const)('gives %s, on the date given, as the table does, and its Hanafi Asr', async (_name, at, date, want: Six, hanafi) => {
    const r = await getSrilankaTimes({ ...at, date: noon(date), school: 0 });
    expect(r.source).toBe('local');
    expect(r.timezone).toBe('Asia/Colombo');
    expect(six(r.timings as never)).toEqual([...want]);
    const h = await getSrilankaTimes({ ...at, date: noon(date), school: 1 });
    // the Hanafi Asr is the method's, never more than a minute from the table's column
    const m = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
    expect(Math.abs(m(h.timings.Asr) - m(hanafi))).toBeLessThanOrEqual(1);
  });

  it('a year the list was not written for is the table all the same', async () => {
    const a = await getSrilankaTimes({ ...COLOMBO, date: noon('2031-12-14'), school: 0 });
    const b = await getSrilankaTimes({ ...COLOMBO, date: noon('2026-12-14'), school: 0 });
    expect(six(a.timings as never)).toEqual(six(b.timings as never));
    expect(methodCurrency('srilanka', new Date(2031, 11, 14, 12)).state).toBe('current');
  });

  it.each([
    ['Colombo', 6.93, 79.86],
    ['Jaffna', 9.66, 80.02],
    ['Trincomalee', 8.57, 81.23],
    ['Galle', 6.05, 80.22],
    ['Batticaloa', 7.71, 81.69],
  ] as const)('%s is ACJU’s on Automatic', (_name, latitude, longitude) => {
    expect(isCoordinateInSrilanka(latitude, longitude)).toBe(true);
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 'auto')).toBe('srilanka');
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 3)).toBe('aladhan');
  });

  it.each([
    ['2027-01-30', '16:38'],
    ['2027-03-24', '16:33'],
    ['2026-01-30', '16:38'],
  ] as const)('the Hanafi Asr is the printed column’s, list and all: Hambantota on %s', async (iso, asr) => {
    const t = await getSrilankaTimes({ ...HAMBANTOTA, date: noon(iso), school: 1 });
    expect((t.timings as Record<string, string>).Asr).toBe(asr);
  });

  it('outside the island it has nothing to say', async () => {
    expect(isCoordinateInSrilanka(9.28, 79.31)).toBe(false); // Rameswaram, India
    expect(isCoordinateInSrilanka(4.175, 73.509)).toBe(false); // Malé
    await expect(getSrilankaTimes({ latitude: 9.28, longitude: 79.31, date: noon('2026-06-21') })).rejects.toThrow();
  });

  it('through the unified fetch, Colombo is computed on the phone', async () => {
    const r = await fetchPrayerTimesUnified({ ...COLOMBO, date: noon('2026-01-01'), provider: 'srilanka', calculationMethod: 'auto', school: 0 } as never);
    expect(r.timings.Fajr).toBe('05:00');
    expect(r.timings.Isha).toBe('19:21');
  });
});
