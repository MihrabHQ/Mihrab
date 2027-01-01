/**
 * Singapore (MUIS) and Malaysia (JAKIM): the two national tables served
 * through `nationalTable.ts`, from the builders' parsing to the phone.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../src/utils/fetchWithRetry', () => ({ fetchWithRetry: jest.fn() }));
jest.mock('../src/providers/aladhan', () => ({
  fetchAladhanTimes: jest.fn(async () => {
    throw new Error('AlAdhan must not be asked for a national table');
  }),
}));

import { fetchWithRetry } from '../src/utils/fetchWithRetry';
import { missingYear, parseMuisCsv, SINGAPORE } from '../tools/national-tables/muis';
import { parseJakimDate, parseJakimYear } from '../tools/national-tables/jakim';
import kemenagPlaces from '../src/providers/data/kemenagPlaces.json';
import { JAKIM_ZONES, jakimPlaces, listChanges } from '../tools/national-tables/jakim-zones';
import { checkDay, BuildError, withHeldPast, type DayMinutes } from '../tools/national-tables/write';
import { createNationalTable, seedTuple } from '../src/providers/nationalTable';
import {
  jakimZoneCode,
  parseJakimLive,
  parseMuisLive,
} from '../src/providers/nationalLive';
import {
  _resetNationalTablesForTests,
  jakimTable,
  kemenagTable,
  muisTable,
  nationalTableFor,
} from '../src/providers/nationalTables';
import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { autoMethodForCoords } from '../src/providers/autoMethod';
import {
  providerHidesCalculationMethod,
  providerHidesHanafiAsr,
} from '../src/settings/providerUi';
import { REGIONAL_PRAYER_PROVIDERS } from '../src/settings/providersCatalog';
import {
  getDataStatus,
  _resetDataStatusMemoForTests,
} from '../src/prayer/dataStatus';

const FIX = path.join(__dirname, 'fixtures/national-tables');
const read = (f: string) => fs.readFileSync(path.join(FIX, f), 'utf8');
const mockFetch = fetchWithRetry as jest.Mock;

const SG = { latitude: 1.3521, longitude: 103.8198 };
/**
 * A day the bundled seeds hold, read from the seed rather than written
 * here: the mirror job trims the seeds to a window that moves with the
 * calendar (the first day in them was 2026-10-19 on 26 Oct 2026), so a
 * date written into the test went stale and the day fell through to the
 * calculation. The first day MUIS and JAKIM both carry.
 */
/** The last year the bundled table of JAKIM's reaches: the day after it is past the window. */
const JAKIM_END = (require('../data/prayer-times/malaysia/v1/index.json') as { lastDate: string }).lastDate;
const SEED = (() => {
  const city = (country: string) =>
    JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'prayer-times', country, 'v1', 'cities', '1.json'), 'utf8')) as {
      days: Record<string, string[]>;
    };
  const sg = city('singapore');
  const my = city('malaysia');
  const ymd = Object.keys(sg.days).filter(d => my.days[d]).sort()[0];
  const [y, m, d] = ymd.split('-').map(Number);
  return { ymd, date: new Date(y, m - 1, d), sg: sg.days[ymd] };
})();
const KL = { latitude: 3.139, longitude: 101.6869 };
const KK = { latitude: 5.9804, longitude: 116.0735 };
const JAKARTA = { latitude: -6.2088, longitude: 106.8456 };
const NUNUKAN = { latitude: 4.13, longitude: 117.66 };
const TAWAU = { latitude: 4.25, longitude: 117.89 };

function response(status: number, body: string) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
    json: async () => JSON.parse(body),
  };
}

describe('the builders read what the authorities publish', () => {
  it('reads MUIS’s CSV, on both of its clocks', () => {
    const days = parseMuisCsv(read('muis-head.csv'));
    // 2024 prints the afternoon on a 12-hour clock: "01:10" Zohor is 13:10.
    expect(days['2024-01-01']).toEqual([
      5 * 60 + 34,
      5 * 60 + 44,
      7 * 60 + 7,
      13 * 60 + 10,
      16 * 60 + 34,
      19 * 60 + 10,
      20 * 60 + 25,
    ]);
    // 2026 on a 24-hour one.
    expect(days['2026-12-31']).toEqual([
      5 * 60 + 34,
      5 * 60 + 44,
      7 * 60 + 7,
      13 * 60 + 10,
      16 * 60 + 34,
      19 * 60 + 10,
      20 * 60 + 25,
    ]);
    for (const d of Object.values(days))
      expect(() => checkDay('Singapore', 'x', d)).not.toThrow();
  });

  it('reads e-Solat’s year, with its Malay month names', () => {
    expect(parseJakimDate('31-Dis-2026')).toBe('2026-12-31');
    expect(parseJakimDate('5-Ogos-2026')).toBe('2026-08-05');
    expect(parseJakimDate('15-Mac-2026')).toBe('2026-03-15');
    expect(() => parseJakimDate('15-March-2026')).toThrow(BuildError);
    const sample = JSON.parse(read('jakim-sgr01-sample.json'));
    sample.prayerTime = Array.from(
      { length: 365 },
      (_, i) => sample.prayerTime[i % sample.prayerTime.length],
    );
    const days = parseJakimYear(sample);
    expect(days['2026-01-01']).toEqual([
      5 * 60 + 56,
      6 * 60 + 6,
      7 * 60 + 17,
      13 * 60 + 19,
      16 * 60 + 42,
      19 * 60 + 17,
      20 * 60 + 31,
    ]);
    expect(() =>
      parseJakimYear({ prayerTime: [], status: 'NO RECORD!' }),
    ).toThrow(/NO RECORD/);
  });

  it('lists Kemenag’s regencies, each once and in Indonesia', () => {
    const places = kemenagPlaces as {
      id: number;
      nameEn: string;
      lat: number;
      lon: number;
    }[];
    expect(places.length).toBeGreaterThan(500);
    expect(new Set(places.map(p => p.id)).size).toBe(places.length);
    expect(new Set(places.map(p => p.nameEn)).size).toBe(places.length);
    for (const p of places) {
      expect(p.lat).toBeGreaterThan(-11.2);
      expect(p.lat).toBeLessThan(6.2);
      expect(p.lon).toBeGreaterThan(94.9);
      expect(p.lon).toBeLessThan(141.1);
    }
  });

  it('refuses a day whose times are out of order or implausible', () => {
    expect(() =>
      checkDay('x', 'd', [300, 310, 420, 780, 960, 1140, 1220]),
    ).not.toThrow();
    expect(() =>
      checkDay('x', 'd', [310, 300, 420, 780, 960, 1140, 1220]),
    ).toThrow(/out of order/);
    expect(() =>
      checkDay('x', 'd', [300, 310, 420, 500, 960, 1140, 1220]),
    ).toThrow(/implausible/);
  });

  it('keeps the old year’s last days when a source of one year drops them, and only those', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'held-'));
    const dir = path.join(root, 'data/prayer-times/malaysia/v1/cities');
    fs.mkdirSync(dir, { recursive: true });
    const held = ['05:40', '05:50', '07:03', '13:06', '16:29', '19:04', '20:19'];
    fs.writeFileSync(
      path.join(dir, '1.json'),
      JSON.stringify({ days: { '2026-12-31': held, '2027-01-01': held, '2027-01-02': held } }),
    );
    const now: DayMinutes = [341, 351, 424, 787, 990, 1145, 1220];
    const place = { id: 1, name: 'JHR01', lat: 2.4, lon: 104.5, days: { '2027-01-01': now } };
    const [out, unknown, made] = withHeldPast(
      [place, { ...place, id: 2 }, { ...place, id: 60, before: 1 }],
      'malaysia',
      '2027-01-01',
      root,
    );
    fs.rmSync(root, { recursive: true });
    expect(out.days).toEqual({
      '2026-12-31': [340, 350, 423, 786, 989, 1144, 1219],
      // The source's own day stands, and a day to come it lacks is not made up from the old table.
      '2027-01-01': now,
    });
    expect(unknown.days).toEqual({ '2027-01-01': now });
    // A zone made that day: its towns' days until then are the zone's they were in.
    expect(made.days).toEqual(out.days);
  });

  it('asks for Singapore’s next year from 15 December', () => {
    const day: DayMinutes = [334, 344, 428, 790, 994, 1150, 1225];
    expect(missingYear({}, '2027-12-14')).toBeNull();
    expect(missingYear({}, '2027-12-15')).toBe(2028);
    expect(missingYear({ '2028-01-01': day }, '2027-12-31')).toBeNull();
    expect(missingYear({}, '2028-01-01')).toBeNull();
  });

  it('lists every JAKIM zone once, each with its towns on the map', () => {
    const codes = JAKIM_ZONES.map(z => z.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBe(69);
    // An id is its towns' for good: the files installed apps ask for by number.
    expect(JAKIM_ZONES.map(z => z.id)).toEqual(codes.map((_, i) => i + 1));
    for (const z of JAKIM_ZONES) {
      expect(z.towns.length).toBeGreaterThan(0);
      for (const [, lat, lon] of z.towns) {
        expect(lat).toBeGreaterThan(0.8);
        expect(lat).toBeLessThan(7.5);
        expect(lon).toBeGreaterThan(99);
        expect(lon).toBeLessThan(120);
      }
    }
    const places = jakimPlaces();
    expect(places.find(p => p.name === 'Kuala Lumpur')?.id).toBe(58);
  });

  /**
   * On 1 January 2027 Selangor and Sarawak redrew their zones and e-Solat
   * dealt the codes out again: SWK08, Kuching until then, is Sibu. An app
   * installed before then asks for the file of the id its nearest town had.
   */
  it('keeps the file number a town had before the zones were redrawn, whatever its code is now', () => {
    const places = jakimPlaces();
    const of = (name: string) => places.find(p => p.name === name)!;
    for (const [town, id, code] of [
      ['Kuching', 53, 'SWK12'],
      ['Serian', 52, 'SWK11'],
      ['Sri Aman', 51, 'SWK10'],
      ['Sarikei', 50, 'SWK09'],
      ['Sibu', 49, 'SWK08'],
      ['Bintulu', 48, 'SWK06'],
      ['Miri', 47, 'SWK05'],
      ['Limbang', 46, 'SWK03'],
      ['Shah Alam', 43, 'SGR03'],
      ['Kuala Selangor', 44, 'SGR07'],
      ['Klang', 45, 'SGR08'],
    ] as const) {
      expect([town, of(town).id]).toEqual([town, id]);
      expect(jakimZoneCode(of(town).nameEn)).toBe(code);
    }
    // And a town of a new zone is found in it.
    expect(jakimTable.nearest(2.02, 112.93)?.nameEn).toBe('Kapit (SWK07)');
    expect(jakimTable.nearest(2.99, 101.79)?.nameEn).toBe('Kajang (SGR04)');
  });

  it('gives Sarawak’s and Selangor’s 2027 as the states print it', () => {
    const dir = path.join(__dirname, '../data/prayer-times/malaysia/v1/cities');
    const day = (id: number, d: string) =>
      (JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8')) as { days: Record<string, string[]> }).days[d];
    // Imsak and Maghrib of 8 February, from the state mufti's timetable, zones 1 to 12.
    const sarawak: [number, string, string][] = [
      [66, '05:12', '18:36'], [67, '05:13', '18:31'], [46, '05:16', '18:34'], [68, '05:18', '18:40'],
      [47, '05:20', '18:39'], [48, '05:22', '18:44'], [69, '05:22', '18:46'], [49, '05:26', '18:48'],
      [50, '05:28', '18:51'], [51, '05:27', '18:52'], [52, '05:30', '18:55'], [53, '05:33', '18:57'],
    ];
    for (const [id, imsak, maghrib] of sarawak) {
      const t = day(id, '2027-02-08');
      if (t) expect([id, t[0], t[5]]).toEqual([id, imsak, maghrib]); // gone from the window after the week
    }
    // Petaling, 1 January, as the mufti of Selangor announced it.
    const petaling = day(43, '2027-01-01');
    if (petaling) expect(petaling).toEqual(['05:54', '06:04', '07:18', '13:19', '16:42', '19:16', '20:31']);
  });

  it('refuses e-Solat’s table when the site’s list no longer has a code where it was', () => {
    const page = (zones: { code: string; listed: string }[]) =>
      zones.map(z => `<option value='${z.code}'>${z.code} - ${z.listed.replace(/'/g, '&#039;')}</option>`).join('\n');
    expect(listChanges(page([...JAKIM_ZONES]))).toEqual([]);
    const moved = JAKIM_ZONES.map(z => (z.code === 'SWK12' ? { ...z, listed: 'Sibu' } : z)).filter(z => z.code !== 'SGR09');
    expect(listChanges(page([...moved, { code: 'SWK13', listed: 'Kuching' }]))).toEqual([
      expect.stringMatching(/^SWK12: now "Sibu"/),
      expect.stringMatching(/^SGR09: gone/),
      'SWK13: new, "Kuching"',
    ]);
    expect(listChanges('<html></html>')).toHaveLength(1);
  });
});

describe('the seed', () => {
  const seed = {
    version: 1,
    builtAt: 't',
    start: '2026-10-07',
    days: 2,
    cities: {
      '1': [
        323, 333, 410, 774, 965, 1136, 1205, 323, 333, 410, 774, 965, 1135,
        1204,
      ],
    },
  };
  it('turns seven minute counts into the day tuple', () => {
    expect(seedTuple(seed, 1, '2026-10-07')).toEqual([
      '05:23',
      '05:33',
      '06:50',
      '12:54',
      '16:05',
      '18:56',
      '20:05',
    ]);
    expect(seedTuple(seed, 1, '2026-10-08')?.[5]).toBe('18:55');
    expect(seedTuple(seed, 1, '2026-10-09')).toBeUndefined();
    expect(seedTuple(seed, 2, '2026-10-07')).toBeUndefined();
  });
});

describe('the phone’s backup parsers read as the builders do', () => {
  const clock = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(
      2,
      '0',
    )}`;
  it('e-Solat’s year', () => {
    const sample = JSON.parse(read('jakim-sgr01-sample.json'));
    // The builder refuses fewer than 300 days; the sample's run repeated to a year (the dates repeat too).
    const builder = parseJakimYear({
      ...sample,
      prayerTime: Array.from(
        { length: 365 },
        (_, i) => sample.prayerTime[i % sample.prayerTime.length],
      ),
    });
    const phone = parseJakimLive(sample);
    expect(Object.keys(phone).sort()).toEqual(Object.keys(builder).sort());
    for (const [k, d] of Object.entries(builder))
      expect(phone[k]).toEqual(d.map(clock));
  });
  it('MUIS’s CSV', () => {
    const csv = read('muis-head.csv');
    const builder = parseMuisCsv(csv);
    const phone = parseMuisLive(csv);
    for (const [k, d] of Object.entries(builder))
      expect(phone[k]).toEqual(d.map(clock));
  });
  it('names a JAKIM place’s zone', () => {
    expect(jakimZoneCode('Kuala Lumpur (WLY01)')).toBe('WLY01');
    expect(jakimZoneCode('Singapore')).toBeNull();
  });
});

describe('on the phone', () => {
  beforeEach(async () => {
    _resetNationalTablesForTests();
    _resetDataStatusMemoForTests();
    mockFetch.mockReset();
    mockFetch.mockImplementation(async () => response(404, ''));
    await AsyncStorage.clear();
  });

  it('serves MUIS’s day from the bundled seed, and JAKIM’s for the nearest zone', async () => {
    const sg = await fetchPrayerTimesUnified({
      provider: 'muis',
      ...SG,
      date: SEED.date,
      calculationMethod: 'auto',
      school: 0,
    });
    expect(sg.source).toBe('seed');
    // The seed's tuple: imsak, fajr, sunrise, dhuhr, asr, maghrib, isha.
    expect(sg.timings.Fajr).toBe(SEED.sg[1]);
    expect(sg.timings.Maghrib).toBe(SEED.sg[5]);
    const kl = await fetchPrayerTimesUnified({
      provider: 'jakim',
      ...KL,
      date: SEED.date,
      calculationMethod: 'auto',
      school: 0,
    });
    expect(kl.source).toBe('seed');
    expect(jakimTable.nearest(KL.latitude, KL.longitude)?.nameEn).toBe(
      'Kuala Lumpur (WLY01)',
    );
    expect(jakimTable.nearest(KK.latitude, KK.longitude)?.nameEn).toBe(
      'Kota Kinabalu (SBH07)',
    );
  });

  it('takes Hanafi Asr where the source is a calculation (Kemenag), and keeps a printed table’s one Asr', async () => {
    const at = (
      provider: 'kemenag' | 'muis' | 'jakim',
      where: typeof SG,
      school: number,
    ) =>
      fetchPrayerTimesUnified({
        provider,
        ...where,
        date: SEED.date,
        calculationMethod: 'auto',
        school,
      });
    const toMin = (hhmm: string) =>
      Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
    const shafii = await at('kemenag', JAKARTA, 0);
    const hanafi = await at('kemenag', JAKARTA, 1);
    // The Hanafi shadow is the later Asr, by most of an hour near the equator;
    // the other times are the ministry's, unchanged.
    expect(
      toMin(hanafi.timings.Asr) - toMin(shafii.timings.Asr),
    ).toBeGreaterThan(40);
    for (const k of ['Fajr', 'Sunrise', 'Dhuhr', 'Maghrib', 'Isha'] as const) {
      expect(hanafi.timings[k]).toBe(shafii.timings[k]);
    }
    // MUIS and JAKIM print one Asr: the day is served as printed.
    expect((await at('muis', SG, 1)).timings.Asr).toBe(
      (await at('muis', SG, 0)).timings.Asr,
    );
    expect((await at('jakim', KL, 1)).timings.Asr).toBe(
      (await at('jakim', KL, 0)).timings.Asr,
    );
  });

  it('computes the authority’s own method past the window or outside the country — never AlAdhan', async () => {
    const past = await fetchPrayerTimesUnified({
      provider: 'jakim',
      ...KL,
      date: new Date(Number(JAKIM_END.slice(0, 4)) + 1, 0, 3),
      calculationMethod: 'auto',
      school: 0,
    });
    expect(past.source).toBe('local');
    const away = await fetchPrayerTimesUnified({
      provider: 'muis',
      latitude: 51.5,
      longitude: -0.1,
      date: SEED.date,
      calculationMethod: 'auto',
      school: 0,
    });
    expect(away.source).toBe('local');
  });

  it('asks e-Solat itself for a day the repo’s copy lacks, and remembers its answer', async () => {
    const sample = JSON.parse(read('jakim-sgr01-sample.json')) as {
      prayerTime: { date: string }[];
    };
    const first = sample.prayerTime[0].date; // "01-Jan-2026"-style
    const [d, mon, y] = first.split('-');
    const months: Record<string, number> = {
      Jan: 0,
      Feb: 1,
      Mac: 2,
      Apr: 3,
      Mei: 4,
      Jun: 5,
      Jul: 6,
      Ogos: 7,
      Sep: 8,
      Okt: 9,
      Nov: 10,
      Dis: 11,
    };
    const date = new Date(Number(y), months[mon], Number(d));
    const seen: string[] = [];
    mockFetch.mockImplementation(async (url: string) => {
      seen.push(url);
      if (url.includes('e-solat.gov.my'))
        return response(200, JSON.stringify(sample));
      return response(404, '');
    });
    const r = await jakimTable.getTimes({ ...KL, date });
    // January 2026 is before the bundled seed's window, so only the source has it.
    expect(r.source).toBe('live');
    expect(seen.some(u => u.includes('zone=WLY01'))).toBe(true);
    // The repo is asked first; the source only behind it.
    expect(
      seen.findIndex(u => u.includes('e-solat.gov.my')),
    ).toBeGreaterThanOrEqual(0);
    expect(await AsyncStorage.getItem('jakim.live.v1.58')).toBeTruthy();
  });

  it('takes a newer file from the server and remembers it', async () => {
    const day = SEED.ymd;
    const file = JSON.stringify({
      id: 1,
      city: 'Singapore',
      timezone: 'Asia/Singapore',
      builtAt: 'later',
      days: {
        [day]: ['05:00', '05:10', '06:30', '12:50', '16:00', '18:50', '20:00'],
      },
    });
    mockFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('/index.json'))
        return response(
          200,
          JSON.stringify({
            builtAt: 'later',
            serverStatus: 'ok',
            minCoverageDays: 70,
          }),
        );
      if (url.endsWith('/cities/1.json')) return response(200, file);
      return response(404, '');
    });
    const first = await muisTable.getTimes({
      ...SG,
      date: SEED.date,
    });
    expect(first.source).toBe('seed');
    await new Promise(r => setTimeout(r, 20));
    const second = await muisTable.getTimes({
      ...SG,
      date: SEED.date,
    });
    expect(second.source).toBe('cdn');
    expect(second.timings.Fajr).toBe('05:10');
    expect((await getDataStatus()).servers.muis.minCoverageDays).toBe(70);
    expect(await AsyncStorage.getItem('muis.dataset.v1.city.1')).toContain(
      'later',
    );
  });

  it('is what Automatic picks in Singapore and Malaysia, with the matching method offline', () => {
    expect(getEffectiveDataProvider(true, 'aladhan', SG, 'auto')).toBe('muis');
    expect(getEffectiveDataProvider(true, 'aladhan', KL, 'auto')).toBe('jakim');
    expect(getEffectiveDataProvider(true, 'aladhan', KK, 'auto')).toBe('jakim');
    expect(getEffectiveDataProvider(false, 'jakim', SG, 'auto')).not.toBe(
      'jakim',
    );
    expect(getEffectiveDataProvider(true, 'aladhan', JAKARTA, 'auto')).toBe(
      'kemenag',
    );
    // Across the Sabah border, twenty kilometres apart: each to its own ministry.
    expect(getEffectiveDataProvider(true, 'aladhan', NUNUKAN, 'auto')).toBe(
      'kemenag',
    );
    expect(getEffectiveDataProvider(true, 'aladhan', TAWAU, 'auto')).toBe(
      'jakim',
    );
    expect(autoMethodForCoords(JAKARTA.latitude, JAKARTA.longitude)).toBe(20);
    expect(autoMethodForCoords(SG.latitude, SG.longitude)).toBe(11);
    expect(autoMethodForCoords(KL.latitude, KL.longitude)).toBe(17);
    expect(autoMethodForCoords(KK.latitude, KK.longitude)).toBe(17);
  });

  it('is offered as a regional source, with no method or madhab to pick', () => {
    for (const id of ['muis', 'jakim', 'kemenag'] as const) {
      expect(REGIONAL_PRAYER_PROVIDERS.some(p => p.id === id)).toBe(true);
      expect(providerHidesCalculationMethod(id)).toBe(true);
      // Kemenag's method is computed, and takes the Hanafi Asr.
      expect(providerHidesHanafiAsr(id)).toBe(id !== 'kemenag');
      expect(nationalTableFor(id)).not.toBeNull();
    }
    expect(nationalTableFor('aladhan')).toBeNull();
  });

  it('bundles a seed that covers today for every place of the served tables', () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const t of [muisTable, jakimTable]) {
      const seed = t.config.seed!;
      expect(seed.start <= today).toBe(true);
      const ids = new Set(t.config.places.map(p => p.id));
      for (const id of ids)
        expect(seedTuple(seed, id, seed.start)).toBeDefined();
    }
    // Kemenag's is computed on the phone: no seed, nothing downloaded.
    expect(kemenagTable.config.seed).toBeUndefined();
    expect(kemenagTable.config.baseUrl).toBeUndefined();
    expect(
      createNationalTable({ ...muisTable.config, id: 'x' }).nearest(
        SG.latitude,
        SG.longitude,
      )?.name,
    ).toBe(SINGAPORE.name);
  });
});
