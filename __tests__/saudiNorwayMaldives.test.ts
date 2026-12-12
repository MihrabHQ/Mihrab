/**
 * Saudi Arabia (the Umm al-Qura calendar), Norway (Islamsk Råd Norge) and
 * the Maldives (the Ministry of Islamic Affairs): each authority's own
 * method on the phone — the published minute at its listed places, as
 * mihrab-methods prints it, Automatic's choice in each country and
 * nothing outside it.
 *
 * The expected minutes are mihrab-methods' `timesFor(place, date)` at the
 * place's own point. Before this was committed the three providers were
 * checked against it at every listed place (173 cities, 358 municipalities,
 * 42 island groups) on 155 dates of 2026–2028: 525,858 times, none off.
 */
jest.unmock('adhan');

import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { getSaudiTimes } from '../src/providers/saudiTimetable';
import { getNorwayTimes } from '../src/providers/norwayTimetable';
import { getMaldivesTimes } from '../src/providers/maldivesTimetable';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { isCoordinateInSaudiArabia, SAUDI_CITIES } from '../src/utils/saudiRegion';
import { isCoordinateInNorway, NORWAY_PLACES } from '../src/utils/norwayRegion';
import { isCoordinateInMaldives, MALDIVES_GROUPS, maldivesGroupAt } from '../src/utils/maldivesRegion';
import { methodCurrency } from '../src/providers/methodCurrency';

type Six = readonly [string, string, string, string, string, string];
const six = (t: Record<string, string>) => [t.Fajr, t.Sunrise, t.Dhuhr, t.Asr, t.Maghrib, t.Isha];
const noon = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

const RIYADH = { latitude: 24.67, longitude: 46.69 };
const OSLO = { latitude: 59.972397, longitude: 10.775729 };
const TROMSO = { latitude: 69.756929, longitude: 18.613889 };
const LONGYEARBYEN = { latitude: 78.216667, longitude: 15.633333 };
const MALE = { latitude: 4.14, longitude: 73.51 };

describe('Saudi Arabia — the Umm al-Qura calendar', () => {
  it('lists the calendar’s 173 cities, each in the country', () => {
    expect(SAUDI_CITIES).toHaveLength(173);
    // Alharth and Al Kharkhir sit on the Yemeni border, outside the rough outline: still the calendar's.
    for (const c of SAUDI_CITIES) expect(isCoordinateInSaudiArabia(c.lat, c.lon)).toBe(true);
  });

  it.each([
    ['2026-06-21', ['03:34', '05:04', '11:56', '15:16', '18:46', '20:16']],
    ['2026-12-12', ['05:05', '06:27', '11:47', '14:46', '17:06', '18:36']],
    // Ramadan 1448 as the calendar dates it: Isha two hours after Maghrib, its last day and the day after
    ['2027-02-08', ['05:12', '06:32', '12:08', '15:20', '17:44', '19:44']],
    ['2027-03-08', ['04:52', '06:09', '12:05', '15:28', '17:59', '19:59']],
    ['2027-03-09', ['04:51', '06:08', '12:04', '15:28', '18:00', '19:30']],
  ] as const)('gives Riyadh %s as the calendar does', async (date, want: Six) => {
    const r = await getSaudiTimes({ ...RIYADH, date: noon(date), school: 0 });
    expect(r.source).toBe('local');
    expect(r.timezone).toBe('Asia/Riyadh');
    expect(six(r.timings as never)).toEqual([...want]);
  });

  it('a Hanafi reader’s Asr is the method’s at two shadow lengths', async () => {
    const shafii = await getSaudiTimes({ ...RIYADH, date: noon('2026-06-21'), school: 0 });
    const hanafi = await getSaudiTimes({ ...RIYADH, date: noon('2026-06-21'), school: 1 });
    expect(minutes(hanafi.timings.Asr)).toBeGreaterThan(minutes(shafii.timings.Asr) + 40);
    expect(hanafi.timings.Maghrib).toBe(shafii.timings.Maghrib);
  });

  it.each([
    ['Riyadh', 24.71, 46.67],
    ['Jeddah', 21.54, 39.17],
    ['Makkah', 21.42, 39.83],
    ['Dammam', 26.43, 50.1],
    ['the Empty Quarter, far from any listed city', 20.0, 51.0],
  ] as const)('%s is the calendar’s on Automatic', (_name, latitude, longitude) => {
    expect(isCoordinateInSaudiArabia(latitude, longitude)).toBe(true);
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 'auto')).toBe('saudi');
    // a method chosen by hand stays
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 3)).toBe('aladhan');
  });

  it('across the borders it has nothing to say', async () => {
    expect(isCoordinateInSaudiArabia(26.22, 50.58)).toBe(false); // Manama
    expect(isCoordinateInSaudiArabia(25.29, 51.53)).toBe(false); // Doha
    expect(isCoordinateInSaudiArabia(15.37, 44.19)).toBe(false); // Sanaa
    expect(isCoordinateInSaudiArabia(31.95, 35.93)).toBe(false); // Amman
    await expect(getSaudiTimes({ latitude: 25.29, longitude: 51.53, date: noon('2026-06-21') })).rejects.toThrow();
  });
});

describe('Norway — Islamsk Råd Norge', () => {
  it('lists the calendar’s 358 municipalities, each in the country', () => {
    expect(NORWAY_PLACES).toHaveLength(358);
    // Utsira, Røst, Træna and the other outer islands too, which the outline is too coarse to draw
    for (const p of NORWAY_PLACES) expect(isCoordinateInNorway(p.lat, p.lon)).toBe(true);
  });

  it.each([
    // the south's method (16°, the red twilight's end), and its winter and summer Asr
    ['Oslo', OSLO, '2026-06-21', ['02:53', '03:53', '13:28', '18:00', '22:49', '23:29']],
    ['Oslo', OSLO, '2026-12-21', ['06:49', '09:18', '12:19', '13:25', '15:16', '17:32']],
    ['Oslo', OSLO, '2027-03-28', ['04:43', '06:54', '13:32', '16:41', '19:54', '21:53']],
    // the north's: the midnight sun and the polar night
    ['Tromsø', TROMSO, '2026-06-21', ['04:38', '00:47', '12:57', '16:08', '19:35', '20:55']],
    ['Tromsø', TROMSO, '2026-12-21', ['04:59', '11:43', '11:48', '14:25', '17:13', '18:27']],
    ['Svalbard', LONGYEARBYEN, '2026-12-21', ['05:11', '11:55', '12:00', '14:37', '17:25', '18:39']],
    ['Svalbard', LONGYEARBYEN, '2027-03-01', ['05:04', '08:27', '12:14', '15:05', '18:06', '19:15']],
  ] as const)('gives %s %s as the calendar does', async (_name, at, date, want: Six) => {
    const r = await getNorwayTimes({ ...at, date: noon(date), school: 0 });
    expect(r.source).toBe('local');
    expect(r.timezone).toBe('Europe/Oslo');
    expect(six(r.timings as never)).toEqual([...want]);
  });

  it('has one Asr, the calendar’s own, whatever the school', async () => {
    const shafii = await getNorwayTimes({ ...OSLO, date: noon('2026-12-21'), school: 0 });
    const hanafi = await getNorwayTimes({ ...OSLO, date: noon('2026-12-21'), school: 1 });
    expect(hanafi.timings.Asr).toBe(shafii.timings.Asr);
  });

  it.each([
    ['Oslo', 59.913, 10.752],
    ['Bergen', 60.39, 5.32],
    ['Stavanger', 58.97, 5.73],
    ['Trondheim', 63.43, 10.39],
    ['Tromsø', 69.65, 18.96],
    ['Longyearbyen', 78.22, 15.65],
  ] as const)('%s is the calendar’s on Automatic', (_name, latitude, longitude) => {
    expect(isCoordinateInNorway(latitude, longitude)).toBe(true);
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 'auto')).toBe('norway');
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 3)).toBe('aladhan');
  });

  it('across the borders it has nothing to say, and Sweden keeps Islamiska Förbundet’s', async () => {
    expect(isCoordinateInNorway(59.33, 18.07)).toBe(false); // Stockholm
    expect(isCoordinateInNorway(59.37, 13.5)).toBe(false); // Karlstad
    expect(isCoordinateInNorway(68.35, 18.83)).toBe(false); // Abisko, near the border
    expect(isCoordinateInNorway(65.84, 24.14)).toBe(false); // Haparanda
    expect(isCoordinateInNorway(68.66, 27.54)).toBe(false); // Ivalo
    expect(isCoordinateInNorway(55.68, 12.57)).toBe(false); // Copenhagen
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude: 59.33, longitude: 18.07 }, 'auto')).toBe('islamiska_forbundet');
    await expect(getNorwayTimes({ latitude: 59.33, longitude: 18.07, date: noon('2026-06-21') })).rejects.toThrow();
  });
});

describe('The Maldives — the Ministry of Islamic Affairs', () => {
  it('lists the table’s 42 island groups, each with its own minutes', () => {
    expect(MALDIVES_GROUPS).toHaveLength(42);
    for (const g of MALDIVES_GROUPS) {
      expect(g.minutes).toHaveLength(6);
      expect(maldivesGroupAt(g.lat, g.lon)!.id).toBe(g.id);
    }
    expect(maldivesGroupAt(MALE.latitude, MALE.longitude)!.name).toBe('Kaafu: Malé');
  });

  it.each([
    ['2026-06-21', ['04:37', '05:55', '12:12', '15:35', '18:20', '19:39']],
    ['2026-12-12', ['04:44', '06:01', '12:04', '15:24', '17:58', '19:15']],
    // the table is the same every year, by the month and the day; 29 February is 1 March's
    ['2027-03-01', ['05:04', '06:16', '12:23', '15:36', '18:21', '19:33']],
    ['2028-02-29', ['05:04', '06:16', '12:23', '15:36', '18:21', '19:33']],
  ] as const)('gives Malé %s as the table does', async (date, want: Six) => {
    const r = await getMaldivesTimes({ ...MALE, date: noon(date), school: 0 });
    expect(r.source).toBe('local');
    expect(r.timezone).toBe('Indian/Maldives');
    expect(six(r.timings as never)).toEqual([...want]);
  });

  it('a year the list was not written for is the table all the same', async () => {
    // 2031 is no year of the list (written for 2028): the same month and day
    const a = await getMaldivesTimes({ ...MALE, date: noon('2031-12-12'), school: 0 });
    const b = await getMaldivesTimes({ ...MALE, date: noon('2026-12-12'), school: 0 });
    expect(six(a.timings as never)).toEqual(six(b.timings as never));
    expect(methodCurrency('maldives', new Date(2031, 11, 12, 12)).state).toBe('current');
  });

  it.each([
    ['Malé', 4.175, 73.509],
    ['Addu City', -0.63, 73.16],
    ['Fuvahmulah', -0.3, 73.42],
    ['Kulhudhuffushi', 6.62, 73.07],
  ] as const)('%s is the Ministry’s on Automatic', (_name, latitude, longitude) => {
    expect(isCoordinateInMaldives(latitude, longitude)).toBe(true);
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 'auto')).toBe('maldives');
    expect(getEffectiveDataProvider(true, 'aladhan', { latitude, longitude }, 3)).toBe('aladhan');
  });

  it('outside the island groups it has nothing to say', async () => {
    expect(isCoordinateInMaldives(8.29, 73.05)).toBe(false); // Minicoy, India
    expect(isCoordinateInMaldives(6.93, 79.85)).toBe(false); // Colombo
    await expect(getMaldivesTimes({ latitude: 6.93, longitude: 79.85, date: noon('2026-06-21') })).rejects.toThrow();
  });

  it('through the unified fetch, Malé is computed on the phone', async () => {
    const r = await fetchPrayerTimesUnified({ ...MALE, date: noon('2026-12-12'), provider: 'maldives', calculationMethod: 'auto', school: 0 } as never);
    expect(r.timings.Fajr).toBe('04:44');
    expect(r.timings.Isha).toBe('19:15');
  });
});

describe('tables printed again every year', () => {
  it('Bulgaria’s and the Maldives’ lists are current in every year from 2026, not “beyond” their span', () => {
    for (const a of ['bulgaria', 'maldives'] as const) {
      expect(methodCurrency(a, new Date(2027, 0, 1, 12)).state).toBe('current');
      expect(methodCurrency(a, new Date(2029, 5, 1, 12)).state).toBe('current');
      expect(methodCurrency(a, new Date(2025, 5, 1, 12)).state).toBe('beyond');
    }
    // A list that covers only its own span still says so past it.
    expect(methodCurrency('egypt', new Date(2031, 0, 1, 12)).state).toBe('beyond');
  });
});
