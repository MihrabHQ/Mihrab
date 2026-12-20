/**
 * Diyanet's worldwide method (src/providers/diyanetMethod.ts): a few days of
 * Diyanet's published 2026 tables per place — the summer takdir from about
 * 44.4° north (Absam, Feurs; Zvornik has it, Jajce just south does not),
 * Isha at 16° (Italy, France, the United States, China) and at 17° (Spain,
 * Bulgaria, Saudi Arabia, Argentina), a gap at Reykjavik; and which countries
 * are which (`diyanetRegion.ts`). Coordinates are
 * Diyanet's points, read off its tables.
 */
jest.unmock('adhan');

import { isCoordinateInSweden } from '../src/utils/swedenRegion';
import { congressTimes } from '../src/providers/congressMethod';
import {
  computeDiyanetTimes,
  diyanetIshaDeg,
  diyanetInstants,
  diyanetPlaces,
  nearestDiyanetPlace,
  placeClock,
} from '../src/providers/diyanetMethod';

type Place = { name: string; lat: number; lon: number; zone: string; days: Record<string, string[]> };
const PLACES: Place[] = [
  { name: "Absam", lat: 47.3, lon: 11.494, zone: 'Europe/Vienna', days: { '2026-01-15': ["06:07", "07:50", "12:28", "14:34", "16:57", "18:27"], '2026-04-10': ["04:45", "06:29", "13:20", "17:01", "20:02", "21:32"], '2026-05-20': ["03:34", "05:25", "13:16", "17:22", "20:56", "22:42"], '2026-06-21': ["03:20", "05:11", "13:21", "17:34", "21:21", "22:59"], '2026-07-15': ["03:31", "05:26", "13:25", "17:35", "21:14", "22:48"], '2026-10-01': ["05:30", "07:05", "13:09", "16:20", "19:02", "20:25"], '2026-12-21': ["06:06", "07:51", "12:17", "14:13", "16:33", "18:06"] } },
  { name: "Feurs", lat: 45.741, lon: 4.218, zone: 'Europe/Paris', days: { '2026-01-15': ["06:35", "08:13", "12:57", "15:09", "17:31", "18:58"], '2026-04-10': ["05:20", "07:00", "13:50", "17:30", "20:29", "21:55"], '2026-05-20': ["04:00", "06:00", "13:45", "17:49", "21:20", "23:09"], '2026-06-21': ["03:43", "05:46", "13:50", "18:00", "21:43", "23:33"], '2026-07-15': ["03:57", "06:01", "13:54", "18:01", "21:37", "23:20"], '2026-10-01': ["06:02", "07:34", "13:38", "16:51", "19:32", "20:52"], '2026-12-21': ["06:32", "08:14", "12:46", "14:48", "17:08", "18:38"] } },
  { name: "Catania", lat: 37.501, lon: 15.078, zone: 'Europe/Rome', days: { '2026-01-15': ["05:41", "07:06", "12:14", "14:50", "17:12", "18:26"], '2026-04-10': ["05:01", "06:25", "13:06", "16:44", "19:37", "20:50"], '2026-05-20': ["04:01", "05:40", "13:01", "16:51", "20:13", "21:38"], '2026-06-21': ["03:45", "05:32", "13:06", "16:59", "20:31", "22:03"], '2026-07-15': ["04:01", "05:43", "13:11", "17:02", "20:28", "21:56"], '2026-10-01': ["05:28", "06:48", "12:55", "16:14", "18:51", "20:01"], '2026-12-21': ["05:36", "07:03", "12:03", "14:31", "16:52", "18:08"] } },
  { name: "Bilbao", lat: 43.28, lon: -2.976, zone: 'Europe/Madrid', days: { '2026-01-15': ["07:00", "08:34", "13:26", "15:46", "18:08", "19:36"], '2026-04-10': ["05:57", "07:32", "14:18", "17:58", "20:55", "22:23"], '2026-05-20': ["04:39", "06:36", "14:13", "18:14", "21:41", "23:29"], '2026-06-21': ["04:11", "06:25", "14:19", "18:23", "22:02", "00:05"], '2026-07-15': ["04:34", "06:38", "14:23", "18:25", "21:58", "23:52"], '2026-10-01': ["06:34", "08:02", "14:07", "17:22", "20:02", "21:24"], '2026-12-21': ["06:57", "08:34", "13:15", "15:25", "17:46", "19:16"] } },
  { name: "Mekke", lat: 21.43, lon: 39.807, zone: 'Asia/Riyadh', days: { '2026-01-15': ["05:43", "06:54", "12:35", "15:41", "18:06", "19:13"], '2026-04-10': ["04:51", "05:59", "12:27", "15:51", "18:45", "19:49"], '2026-05-20': ["04:18", "05:34", "12:22", "15:38", "19:01", "20:11"], '2026-06-21': ["04:14", "05:32", "12:27", "15:46", "19:13", "20:26"], '2026-07-15': ["04:24", "05:40", "12:32", "15:45", "19:13", "20:25"], '2026-10-01': ["04:58", "06:05", "12:16", "15:38", "18:16", "19:19"], '2026-12-21': ["05:34", "06:47", "12:24", "15:27", "17:50", "18:58"] } },
  { name: "Auburn", lat: 32.614, lon: -85.494, zone: 'America/Chicago', days: { '2026-01-15': ["05:18", "06:37", "11:56", "14:43", "17:05", "18:15"], '2026-04-10': ["04:54", "06:12", "12:48", "16:23", "19:15", "20:22"], '2026-05-20': ["04:05", "05:33", "12:43", "16:24", "19:44", "21:00"], '2026-06-21': ["03:53", "05:28", "12:49", "16:30", "20:00", "21:21"], '2026-07-15': ["04:07", "05:38", "12:53", "16:34", "19:58", "21:17"], '2026-10-01': ["05:14", "06:29", "12:37", "15:59", "18:35", "19:40"], '2026-12-21': ["05:12", "06:33", "11:45", "14:26", "16:47", "17:58"] } },
  { name: "Ruse", lat: 43.854, lon: 25.964, zone: 'Europe/Sofia', days: { '2026-01-15': ["06:05", "07:40", "12:30", "14:48", "17:10", "18:40"], '2026-04-10': ["05:00", "06:35", "13:23", "17:03", "20:00", "21:29"], '2026-05-20': ["03:38", "05:39", "13:18", "17:19", "20:47", "22:38"], '2026-06-21': ["03:10", "05:27", "13:23", "17:29", "21:09", "23:14"], '2026-07-15': ["03:33", "05:41", "13:27", "17:31", "21:04", "23:01"], '2026-10-01': ["05:37", "07:06", "13:11", "16:26", "19:06", "20:29"], '2026-12-21': ["06:02", "07:40", "12:19", "14:28", "16:48", "18:20"] } },
  { name: "Zvornik", lat: 44.394, lon: 19.098, zone: 'Europe/Sarajevo', days: { '2026-01-15': ["05:33", "07:10", "11:58", "14:14", "16:36", "18:01"], '2026-04-10': ["04:25", "06:02", "12:50", "16:30", "19:28", "20:52"], '2026-05-20': ["03:02", "05:05", "12:45", "16:47", "20:16", "22:00"], '2026-06-21': ["02:40", "04:52", "12:50", "16:57", "20:38", "22:36"], '2026-07-15': ["02:59", "05:06", "12:55", "16:59", "20:33", "22:19"], '2026-10-01': ["05:04", "06:34", "12:38", "15:53", "18:33", "19:51"], '2026-12-21': ["05:31", "07:09", "11:46", "13:53", "16:14", "17:41"] } },
  { name: "Jajce", lat: 44.342, lon: 17.25, zone: 'Europe/Sarajevo', days: { '2026-01-15': ["05:41", "07:17", "12:05", "14:21", "16:44", "18:08"], '2026-04-10': ["04:33", "06:10", "12:57", "16:38", "19:35", "20:59"], '2026-05-20': ["03:10", "05:12", "12:53", "16:55", "20:23", "22:07"], '2026-06-21': ["02:39", "05:00", "12:58", "17:05", "20:46", "22:43"], '2026-07-15': ["03:04", "05:14", "13:02", "17:06", "20:40", "22:30"], '2026-10-01': ["05:12", "06:41", "12:46", "16:00", "18:40", "19:59"], '2026-12-21': ["05:38", "07:16", "11:54", "14:01", "16:21", "17:48"] } },
  { name: "Reykjavik", lat: 64.136, lon: -21.904, zone: 'Atlantic/Reykjavik', days: { '2026-01-15': ["07:46", "10:49", "13:42", "14:21", "16:25", "19:09"], '2026-04-10': ["04:09", "06:08", "13:34", "17:13", "20:50", "22:36"], '2026-05-20': ["03:00", "04:04", "13:29", "18:05", "22:58", "23:56"], '2026-06-21': ["03:00", "04:04", "13:34", "18:26", "23:04", "00:01"], '2026-07-15': ["03:04", "04:09", "13:39", "18:22", "23:04", "00:01"], '2026-10-01': ["04:51", "07:28", "13:22", "16:03", "19:06", "21:23"], '2026-12-21': ["07:53", "11:00", "13:30", "13:51", "16:00", "18:38"] } },
  { name: "Guangzhou", lat: 23.126, lon: 113.224, zone: 'Asia/Shanghai', days: { '2026-01-15': ["05:51", "07:03", "12:41", "15:45", "18:09", "19:12"], '2026-04-10': ["04:55", "06:04", "12:34", "16:00", "18:53", "19:53"], '2026-05-20': ["04:20", "05:37", "12:29", "15:48", "19:10", "20:17"], '2026-06-21': ["04:15", "05:35", "12:34", "15:50", "19:23", "20:32"], '2026-07-15': ["04:25", "05:43", "12:38", "15:56", "19:23", "20:31"], '2026-10-01': ["05:04", "06:12", "12:22", "15:45", "18:22", "19:21"], '2026-12-21': ["05:43", "06:57", "12:30", "15:30", "17:53", "18:57"] } },
  { name: "Avallaneda", lat: -34.666, lon: -58.386, zone: 'America/Argentina/Buenos_Aires', days: { '2026-01-15': ["04:14", "05:49", "13:08", "16:53", "20:16", "21:45"], '2026-04-10': ["05:49", "07:06", "13:00", "16:13", "18:44", "19:56"], '2026-05-20': ["06:16", "07:37", "12:55", "15:41", "18:03", "19:19"], '2026-06-21': ["06:30", "07:53", "13:00", "15:36", "17:57", "19:15"], '2026-07-15': ["06:29", "07:51", "13:05", "15:46", "18:08", "19:25"], '2026-10-01': ["05:06", "06:24", "12:48", "16:19", "19:03", "20:16"], '2026-12-21': ["03:51", "05:30", "12:56", "16:42", "20:13", "21:45"] } },
];

const clockIn = (at: Date, zone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date(Math.round(at.getTime() / 60_000) * 60_000),
  );

describe('Diyanet — the Congress method worldwide', () => {
  it.each(PLACES.map(p => [p.name, p] as const))('reproduces Diyanet’s table at %s', (_n, p) => {
    const deg = diyanetIshaDeg(p.lat, p.lon);
    for (const [date, row] of Object.entries(p.days)) {
      const [y, m, d] = date.split('-').map(Number);
      const t = congressTimes(p.lat, p.lon, y, m - 1, d, 1, deg);
      const ours = [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].map(x => clockIn(x, p.zone));
      expect([date, ...ours]).toEqual([date, ...row]);
    }
  });

  it('picks Isha’s angle by country, at the borders too', () => {
    const at = (lat: number, lon: number) => diyanetIshaDeg(lat, lon);
    expect(at(59.33, 18.07)).toBe(16); // Stockholm
    expect(at(38.12, 13.36)).toBe(16); // Palermo
    expect(at(43.24, 76.89)).toBe(16); // Almaty
    expect(at(23.13, 113.26)).toBe(16); // Guangzhou
    expect(at(40.71, -74.01)).toBe(16); // New York
    expect(at(41.01, 28.98)).toBe(17); // Istanbul
    expect(at(40.42, -3.7)).toBe(17); // Madrid
    expect(at(21.42, 39.83)).toBe(17); // Makkah
    expect(at(35.68, 139.69)).toBe(17); // Tokyo
    expect(at(43.49, -1.47)).toBe(16); // Bayonne
    expect(at(43.32, -1.98)).toBe(17); // San Sebastián
    expect(at(43.9, 25.97)).toBe(16); // Giurgiu
    expect(at(43.85, 25.96)).toBe(17); // Ruse
    expect(at(43.32, 21.9)).toBe(16); // Niš
    expect(at(42.66, 21.17)).toBe(17); // Pristina
    expect(at(32.72, -117.16)).toBe(16); // San Diego
    expect(at(32.52, -117.04)).toBe(17); // Tijuana
    expect(at(64.18, -51.72)).toBe(16); // Nuuk
    expect(at(69.22, -51.1)).toBe(16); // Ilulissat
  });

  it('gives the day’s six times and an Imsak on the phone', () => {
    const r = computeDiyanetTimes({ latitude: 59.33, longitude: 18.07, date: new Date(2026, 5, 21), school: 0 });
    expect(r.source).toBe('local');
    for (const k of ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Imsak']) expect(r.timings[k as keyof typeof r.timings]).toMatch(/^\d\d:\d\d$/);
  });
});

/**
 * The places Diyanet lists, as mihrab-methods certifies them (2024–2027, every
 * time on the printed minute): Türkiye's 880 districts, Sweden's 159 places,
 * and 7,252 places in 197 other countries — 192 of them printed on a clock of
 * their own, which the method walks its high-latitude rules on. A few days of
 * Diyanet's own tables for places added with the catalogue, read in the
 * table's own clock.
 */
describe('the places Diyanet lists', () => {
  it('are all here: Türkiye, Sweden, and the rest of the world', () => {
    const all = diyanetPlaces();
    expect(all).toHaveLength(8477);
    expect(all.filter(p => p.years)).toHaveLength(880);
    // Sweden's, as the file marks them — all but one inside the app's outline of the country
    // (it is on the coast), which is why whose list a place is on is never asked of the outline
    const marked = (require('../src/providers/data/diyanetPlaces.json') as { places: unknown[][] }).places.filter(p => p[5] === 's');
    expect(marked).toHaveLength(159);
    expect(all.filter(p => isCoordinateInSweden(p.lat, p.lon)).length).toBeGreaterThanOrEqual(158);
    expect(all.filter(p => p.clock)).toHaveLength(268);
  });

  it('read a table’s own clock where it keeps one, and the phone’s elsewhere', () => {
    const calgary = nearestDiyanetPlace(51.042, -114.066)!;
    expect(calgary.name).toBe('Calgary');
    // Alberta's tables keep summer time from 2026 on.
    expect(placeClock(calgary, 2025, 11, 21, 0)).toBe(-420);
    expect(placeClock(calgary, 2026, 11, 21, 0)).toBe(-360);
    expect(placeClock(nearestDiyanetPlace(-32.936, -60.671), 2026, 3, 10, -180)).toBe(-180);
  });

  // `zone`: the zone's offset, for a table on its zone's clock.
  type Day = { name: string; lat: number; lon: number; date: string; printed: string[]; zone?: number };
  const DAYS: Day[] = [
    { name: 'Calgary', lat: 51.042, lon: -114.066, date: '2026-06-21', printed: ['03:49', '05:14', '13:43', '18:04', '22:02', '23:17'] },
    { name: 'Calgary', lat: 51.042, lon: -114.066, date: '2026-12-21', printed: ['07:34', '09:30', '13:39', '15:19', '17:38', '19:21'] },
    { name: 'Asuncion', lat: -25.298, lon: -57.636, date: '2024-07-15', printed: ['06:15', '07:28', '13:02', '16:01', '18:25', '19:34'] },
    { name: 'Asuncion', lat: -25.298, lon: -57.636, date: '2026-07-15', printed: ['06:15', '07:29', '13:02', '16:01', '18:25', '19:34'] },
    { name: 'Rosario', lat: -32.936, lon: -60.671, date: '2026-04-10', zone: -180, printed: ['05:59', '07:14', '13:09', '16:23', '18:55', '20:05'] },
    { name: 'Nuuk', lat: 64.182, lon: -51.74, date: '2026-06-21', printed: ['03:00', '04:04', '13:34', '18:26', '23:04', '00:00'] },
  ];
  it.each(DAYS)('give $name its printed minute on $date', ({ lat, lon, date, printed, zone }) => {
    const [y, m, d] = date.split('-').map(Number);
    const place = nearestDiyanetPlace(lat, lon)!;
    const off = placeClock(place, y, m - 1, d, zone ?? 0);
    const at = diyanetInstants(lat, lon, new Date(y, m - 1, d), 0);
    const hhmm = (t: Date) => {
      const min = (((Math.round(t.getTime() / 60_000) + off) % 1440) + 1440) % 1440;
      return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    };
    expect(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => hhmm(at[k as keyof typeof at]))).toEqual(printed);
  });
});
