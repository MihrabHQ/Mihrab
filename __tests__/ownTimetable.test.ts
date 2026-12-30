/**
 * A mosque's own timetable (discussion #184): the file the app writes and
 * reads back, what it refuses, and where and when the table is the source.
 */
import { getDatasetPrayerDayOrNull } from '../src/prayer/preparedTimetables';
import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { joinedTo, minutesOf, readTimetable, writeTemplate } from '../src/ownTimetable/csv';
import { daysToShow, readFor, templateFor } from '../src/ownTimetable/load';
import { ownTimetableNote } from '../src/ownTimetable/note';
import { savedPlace, switched, tableHere } from '../src/ownTimetable/use';
import type { PrayerAppSettings } from '../src/settings/types';
import { misfitOf } from '../src/ownTimetable/sunCheck';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { offsetsFor } from '../src/settings/prayerOffsets';
import { getMonthSourceLabel } from '../src/settings/providersCatalog';
import {
  coerceOwnTimetable,
  coerceOwnTimetables,
  removedTable,
  tableAt,
  tableOfPlace,
  withTable,
  mergeOwnTimetables,
  noteOwnTimetables,
  onOwnTimetableChange,
  ownDayAt,
  ownDayCount,
  ownIndexFor,
  ownTimetableCovers,
  standingOf,
  type OwnTimetable,
} from '../src/settings/ownTimetable';

const OSHNAVIEH = { latitude: 37.04, longitude: 45.1 };
const TEHRAN = { latitude: 35.69, longitude: 51.39 };
const HEAD = 'year,month,day,fajr,sunrise,dhuhr,asr,maghrib,isha';
/** The mosque's day in the discussion; its sunrise is the sun's. */
const DAY = '06:16,07:42,12:50,15:14,17:35,18:57';
const RULES = { dataProvider: 'aladhan', dataProviderAuto: true, calculationMethod: 'auto', school: 0 } as const;
const table = (over: Partial<OwnTimetable> = {}): OwnTimetable => ({
  id: 'a', name: 'Oshnavieh', place: 'Oshnavieh', ...OSHNAVIEH, from: '2026-12-29', days: '061607421250151417351857'.repeat(3), repeats: false, loadedAt: 1, ...over,
});

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 30, 12), doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] }));
afterEach(() => {
  noteOwnTimetables(null);
  jest.useRealTimers();
});

describe('the file', () => {
  it('reads what it writes, with either separator', () => {
    const day = { Fajr: '06:16', Sunrise: '07:42', Dhuhr: '12:50', Asr: '15:14', Maghrib: '17:35', Isha: '18:57' };
    for (const sep of [',', ';']) {
      const text = writeTemplate([{ key: '2026-12-30', times: day }, { key: '2026-12-31', times: day }, { key: '2027-01-01', times: day }], sep);
      expect(readTimetable(text)).toEqual({ ok: true, value: { from: '2026-12-30', days: '061607421250151417351857'.repeat(3) }, disorder: [] });
    }
  });

  it('forgives what a spreadsheet does to a file', () => {
    const text = `\uFEFF"Year";"Month";"Day";"Fajr";"Sunrise";"Dhuhr";"Asr";"Maghrib";"Isha"\n2026;12;30;6:16;7:42 AM;12:50:00;3:14 PM;17.35;18:57\n;;;;;;;;\n`;
    expect(readTimetable(text)).toEqual({ ok: true, value: { from: '2026-12-30', days: '061607421250151417351857' }, disorder: [] });
    expect(readTimetable(`${HEAD}\n۲۰۲۶,۱۲,۳۰,۰۶:۱۶,۰۷:۴۲,۱۲:۵۰,۱۵:۱۴,۱۷:۳۵,۱۸:۵۷`)).toMatchObject({ ok: true });
    expect([minutesOf('12:05 AM'), minutesOf('24:00'), minutesOf('6:60'), minutesOf('0.25')]).toEqual([5, null, null, 25]);
  });

  it('takes an Isha after midnight as the evening of its day', () => {
    expect(readTimetable(`${HEAD}\n2026,6,20,02:10,03:30,12:50,17:10,22:10,00:20`)).toMatchObject({ ok: true });
  });

  it.each([
    ['PK\u0003\u0004', { code: 'spreadsheet' }],
    ['', { code: 'empty' }],
    [HEAD, { code: 'empty' }],
    ['date,fajr,dhuhr\n1,2,3', { code: 'headings' }],
    ['year,month,day,fajr,sunrise,dhuhr,maghrib,asr,isha\n', { code: 'headings' }],
    [`${HEAD}\n2026,2,30,${DAY}`, { code: 'date', rows: [{ row: 2 }] }],
    [`${HEAD}\n2026,12,30,06:16,07:42,,15:14,17:35,18:57`, { code: 'time', rows: [{ row: 2, key: 'Dhuhr' }] }],
    [`${HEAD}\n2026,12,29,${DAY}\n2026,12,31,${DAY}`, { code: 'gap', rows: [{ row: 3 }] }],
    [`${HEAD}\n2026,12,29,${DAY}\n2026,12,29,${DAY}`, { code: 'gap', rows: [{ row: 3 }] }],
  ])('refuses %j', (text, problem) => {
    expect(readTimetable(text)).toEqual({ ok: false, problem });
  });

  it('a file goes into the table it touches, and takes the place of any other', () => {
    const old = { from: '2026-12-29', days: 'a'.repeat(72) };
    const put = (from: string, n: number) => {
      const r = joinedTo(old, { from, days: 'b'.repeat(24 * n) });
      return `${r.from} ${r.days.replace(/(.)\1{23}/g, '$1')}`;
    };
    expect(put('2027-01-01', 1)).toBe('2026-12-29 aaab');
    expect(put('2026-12-30', 1)).toBe('2026-12-29 aba');
    expect(put('2026-12-28', 2)).toBe('2026-12-28 bbaa');
    expect(put('2026-12-28', 1)).toBe('2026-12-28 baaa');
    expect(put('2026-12-29', 3)).toBe('2026-12-29 bbb');
    expect(put('2027-01-02', 1)).toBe('2027-01-02 b');
    expect(put('2026-12-20', 2)).toBe('2026-12-20 bb');
  });
});

describe('held to the sun', () => {
  it('takes the mosque’s day, and refuses another place’s, an hour’s slip and a fast broken in daylight', async () => {
    const read = (row: string, at = OSHNAVIEH) => readFor(`${HEAD}\n${row}`, at, RULES, 'x', null);
    expect(await read(`2026,12,30,${DAY}`)).toMatchObject({ ok: true, preview: { days: [{ key: '2026-12-30', own: { Maghrib: '17:35' } }] } });
    expect(await read('2026,12,30,05:16,06:42,11:50,14:14,16:35,17:57')).toMatchObject({ ok: false, misfits: [{ key: 'Sunrise' }] });
    expect(await read('2026,12,30,06:16,07:42,12:50,15:14,17:00,18:57')).toMatchObject({ ok: false, misfits: [{ key: 'Maghrib' }] });
    expect(await read(`2026,12,30,${DAY}`, { latitude: 59.33, longitude: 18.07 })).toMatchObject({ ok: false });
  });

  it('refuses times out of order', async () => {
    expect(await readFor(`${HEAD}\n2026,12,30,06:16,07:42,12:50,17:14,17:05,18:57`, OSHNAVIEH, RULES, 'x', null)).toEqual({ ok: false, problem: { code: 'order', rows: [{ row: 2, key: 'Maghrib' }] } });
  });

  it('knows the clock of a place the phone is far from', async () => {
    // On Stockholm's clock, London's times are an hour behind; on UTC they are its own.
    const london = { latitude: 51.5, longitude: -0.12 };
    const r = await readFor(`${HEAD}\n2026,12,30,06:25,08:06,12:08,13:44,16:02,17:40`, london, RULES, 'x', null);
    expect(r).toMatchObject({ ok: true, preview: { table: { zone: 'Europe/London' } } });
    if (r.ok) noteOwnTimetables([r.preview.table]);
    const got = await fetchPrayerTimesUnified({ provider: 'own_timetable', ...london, date: new Date(2026, 11, 30), calculationMethod: 'auto', school: 0, offline: true });
    expect([got.timings.Dhuhr, got.clock]).toEqual(['12:08', new Date(2026, 11, 30).getTimezoneOffset() === 0 ? 'device' : 'Europe/London']);
  });

  it('shows a day that jumps', async () => {
    const r = await readFor(`${HEAD}\n2026,12,29,${DAY}\n2026,12,30,06:16,07:42,12:50,15:14,17:35,19:20`, OSHNAVIEH, RULES, 'x', null);
    expect(r).toMatchObject({ ok: true, preview: { jumps: [{ date: '2026-12-30', key: 'Isha', before: '18:57', time: '19:20' }] } });
  });

  it('has nothing to say where the sun does not set', () => {
    expect(misfitOf(ownDayAt(table(), 0)!, { Sunrise: '--:--', Dhuhr: '12:00', Asr: '16:00', Maghrib: '--:--' })).toBeNull();
  });

  it.each([
    ['Oshnavieh', 37.04, 45.1],
    ['Stockholm', 59.33, 18.07],
    ['Makkah', 21.42, 39.83],
    ['London', 51.5, -0.12],
    ['Jakarta', -6.2, 106.8],
    ['Cairo', 30.04, 31.24],
    ['Casablanca', 33.57, -7.59],
    ['Luleå', 65.58, 22.15],
    ['Tromsø', 69.65, 18.96],
    ['Reykjavik', 64.15, -21.94],
    ['Moscow', 55.75, 37.62],
    ['Malé', 4.17, 73.5],
  ])('takes back the app’s own year for %s unchanged', async (_n, latitude, longitude) => {
    const p = { latitude, longitude };
    const r = await readFor(await templateFor(p, RULES, 2027), p, RULES, 'x', null);
    expect(r).toMatchObject({ ok: true });
    if (r.ok) {
      expect(ownDayCount(r.preview.table)).toBe(365);
      expect(r.preview.days.every(d => JSON.stringify(d.own) === JSON.stringify(d.app))).toBe(true);
    }
  }, 60_000);
});

describe('in force', () => {
  const at = (p: { latitude: number; longitude: number }) => getEffectiveDataProvider(true, 'aladhan', p, 'auto');
  const times = async (date: Date, provider = at(OSHNAVIEH)) =>
    (await fetchPrayerTimesUnified({ provider, ...OSHNAVIEH, date, calculationMethod: 'auto', school: 0, offline: true })).timings;

  it('Automatic takes it at its place and nowhere else', async () => {
    const before = at(OSHNAVIEH);
    noteOwnTimetables([table()]);
    expect(at(OSHNAVIEH)).toBe('own_timetable');
    expect(at(TEHRAN)).toBe(before);
    expect(await times(new Date(2026, 11, 30))).toMatchObject({ Fajr: '06:16', Dhuhr: '12:50', Maghrib: '17:35', Isha: '18:57' });
  });

  it('a day it does not have is what Automatic gives without it', async () => {
    const day = new Date(2027, 0, 1);
    const without = await times(day);
    noteOwnTimetables([table()]);
    const got = await times(day);
    for (const k of ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const) expect(got[k]).toBe(without[k]);
    expect(got.Maghrib).not.toBe('17:35');
  });

  it('the days beside the table are at hand like its own', async () => {
    noteOwnTimetables([table()]);
    const day = await getDatasetPrayerDayOrNull({ provider: 'own_timetable', ...OSHNAVIEH, calculationMethod: 'auto', school: 0, date: new Date(2026, 11, 28) });
    expect(day?.timings.Maghrib).toBe((await times(new Date(2026, 11, 28), 'tehran')).Maghrib);
  });

  it('is over the day after its last', () => {
    noteOwnTimetables([table()]);
    jest.setSystemTime(new Date(2026, 11, 31, 23));
    expect(ownTimetableCovers(37.04, 45.1)).toBe(true);
    jest.setSystemTime(new Date(2027, 0, 1, 0, 5));
    expect(ownTimetableCovers(37.04, 45.1)).toBe(false);
    expect(at(OSHNAVIEH)).not.toBe('own_timetable');
  });

  it('names the month by whose times it shows', () => {
    noteOwnTimetables([table({ from: '2027-01-01', days: '061607421250151417351857'.repeat(40) })]);
    const label = (y: number, m: number) => getMonthSourceLabel('own_timetable', 'aladhan', y, m, OSHNAVIEH);
    expect(label(2027, 0)).toBe('Oshnavieh');
    expect(label(2027, 1)).toMatch(/^Oshnavieh \+ /);
    expect(label(2027, 2)).not.toMatch(/Oshnavieh/);
  });

  it('says that it is ending and that it is over, and is quiet in between', () => {
    const t = ((k: string, o: { date: string }) => `${k} ${o.date}`) as never;
    const note = (now: Date, own = table({ days: '061607421250151417351857'.repeat(40) }), p = OSHNAVIEH) => ownTimetableNote({ ownTimetables: [own] }, p, now.getTime(), t, 'en');
    expect(note(new Date(2027, 0, 5))).toBeNull();
    expect(note(new Date(2027, 0, 30))?.text).toMatch(/noteEnding .*6/);
    expect(note(new Date(2027, 0, 30), undefined, TEHRAN)).toBeNull();
    expect(note(new Date(2027, 1, 10))?.text).toMatch(/noteOver/);
    expect(note(new Date(2027, 5, 1))).toBeNull();
    expect(standingOf(table({ from: '2027-02-01' }), new Date(2026, 11, 30)).state).toBe('before');
  });

  it('tells its listeners when it changes, and only then', () => {
    const heard = jest.fn();
    const off = onOwnTimetableChange(heard);
    noteOwnTimetables([table()]);
    noteOwnTimetables([table()]);
    noteOwnTimetables([table({ loadedAt: 2 })]);
    noteOwnTimetables([table({ days: '', loadedAt: 3 })]);
    off();
    expect(heard).toHaveBeenCalledTimes(3);
  });
});

describe('one to a place', () => {
  const town = { latitude: 37.2, longitude: 45.1 }; // 18 km north
  const A = table();
  const B = table({ id: 'b', name: 'Town', ...town });
  const at = (p: { latitude: number; longitude: number }) => tableAt([A, B], p)?.id;

  it('each place has its own, and a place between them the nearest', () => {
    expect([at(OSHNAVIEH), at(town), at({ latitude: 37.18, longitude: 45.1 }), at(TEHRAN)]).toEqual(['a', 'b', 'b', undefined]);
    noteOwnTimetables([A, B]);
    expect(getMonthSourceLabel('own_timetable', 'aladhan', 2026, 11, town)).toMatch(/^Town/);
  });

  it('switched off it is kept and not used, and a near place’s does not stand in for it', () => {
    noteOwnTimetables([{ ...A, off: true }, B]);
    expect(ownTimetableCovers(37.04, 45.1)).toBe(false);
    expect(getEffectiveDataProvider(true, 'aladhan', OSHNAVIEH, 'auto')).toBe('tehran');
    expect(ownTimetableCovers(37.2, 45.1)).toBe(true);
    expect(ownTimetableNote({ ownTimetables: [{ ...A, off: true }] }, OSHNAVIEH, Date.now(), ((k: string) => k) as never, 'en')).toBeNull();
  });

  it('a file loaded in the next town is that town’s, and one loaded at home goes on from the table there', async () => {
    expect(tableOfPlace([A], town)).toBeNull();
    const next = `${HEAD}\n2027,1,1,${DAY}`;
    const on = await readFor(next, OSHNAVIEH, RULES, 'City', tableOfPlace([A, B], OSHNAVIEH));
    expect(on).toMatchObject({ ok: true, preview: { table: { id: 'a', name: 'Oshnavieh', from: '2026-12-29' }, after: { id: 'a' } } });
    const other = await readFor(`${HEAD}\n2027,2,1,06:08,07:32,13:02,15:44,18:08,19:28`, OSHNAVIEH, RULES, 'City', A);
    expect(other).toMatchObject({ ok: true, preview: { table: { id: 'a', from: '2027-02-01' }, instead: { id: 'a' } } });
    const fresh = await readFor(next, town, RULES, 'City', null);
    if (!fresh.ok) throw new Error('refused');
    expect(fresh.preview.table).toMatchObject({ name: '', place: 'City', ...town });
    expect(withTable([A, B], fresh.preview.table)).toHaveLength(3);
  });

  it('keeps the offsets for every other place, and off these times', () => {
    expect(offsetsFor('own_timetable', { Fajr: 5, Imsak: 3 })).toEqual({ Imsak: 3 });
    expect(offsetsFor('tehran', { Fajr: 5 })).toEqual({ Fajr: 5 });
  });

  it('holds no more than it says, and drops what is not a table', () => {
    const many = Array.from({ length: 12 }, (_, i) => table({ id: `t${i}`, latitude: i * 5, loadedAt: i }));
    expect(coerceOwnTimetables([...many, null, { id: 'x' }])).toHaveLength(8);
    expect(coerceOwnTimetables('x')).toBeUndefined();
  });
});

describe('put in use', () => {
  const settings = { locationMode: 'manual', manualLatitude: 37.04, manualLongitude: 45.1, locationPresets: [], ownTimetables: [table()], dataProvider: 'own_timetable', dataProviderAuto: true, calculationMethod: 'auto' } as never as PrayerAppSettings;

  it('one switch goes to the app’s times and back, and the table stays', () => {
    noteOwnTimetables(settings.ownTimetables);
    expect(tableHere(settings, new Date())).toMatchObject({ table: { id: 'a' }, used: true });
    const off = { ...settings, ...switched(settings.ownTimetables, table(), false, 7) };
    expect(tableHere(off, new Date())).toMatchObject({ table: { id: 'a', off: true }, used: false });
    const on = { ...off, ...switched(off.ownTimetables, off.ownTimetables![0]!, true, 8) };
    expect(tableHere(on, new Date())).toMatchObject({ table: { id: 'a', days: table().days }, used: true });
  });

  it('its place is saved, once, and is the one in use where it was set by hand', () => {
    const saved = savedPlace(settings, table());
    expect(saved.locationPresets).toMatchObject([{ name: 'Oshnavieh', ...OSHNAVIEH }]);
    expect(saved.activeLocationPresetId).toBe(saved.locationPresets![0]!.id);
    expect(savedPlace({ ...settings, ...saved }, table({ latitude: 37.06 }))).toEqual({});
    expect(savedPlace({ ...settings, locationMode: 'automatic' }, table()).activeLocationPresetId).toBeUndefined();
    const full = Array.from({ length: 12 }, (_, i) => ({ id: `${i}`, name: 'x', latitude: i, longitude: 0 }));
    expect(savedPlace({ ...settings, locationPresets: full }, table())).toEqual({});
  });
});

describe('the same every year', () => {
  const year = table({ from: '2027-01-01', days: '061607421250151417351857'.repeat(365), repeats: true });
  it('stands for any year, 29 February by the 28th', () => {
    expect(ownIndexFor(year, 2031, 1, 1)).toBe(0);
    expect(ownIndexFor(year, 2026, 12, 31)).toBe(364);
    expect(ownIndexFor(year, 2028, 2, 29)).toBe(58);
    expect(ownIndexFor({ ...year, repeats: false }, 2028, 1, 1)).toBeNull();
  });

  it('moves with the clocks where they changed on another day', async () => {
    // Stockholm: summer time from 28 March in 2027, from 26 March in 2028.
    const p = { latitude: 59.33, longitude: 18.07 };
    const r = await readFor(await templateFor(p, RULES, 2027), p, RULES, 'x', null);
    if (!r.ok) throw new Error('refused');
    noteOwnTimetables([{ ...r.preview.table, repeats: true }]);
    const day = async (d: Date) => (await fetchPrayerTimesUnified({ provider: 'own_timetable', ...p, date: d, calculationMethod: 'auto', school: 0, offline: true })).timings.Dhuhr;
    expect((await day(new Date(2027, 2, 27))).slice(0, 2)).toBe('11');
    expect((await day(new Date(2028, 2, 27))).slice(0, 2)).toBe('12');
  }, 30_000);
});

describe('kept and synced', () => {
  it('takes only a table', () => {
    expect(coerceOwnTimetable(table())).toEqual(table());
    for (const bad of [null, {}, table({ days: '0616' }), table({ days: '9999'.repeat(6) }), table({ from: 'x' }), table({ latitude: NaN })]) expect(coerceOwnTimetable(bad)).toBeUndefined();
  });

  it('of two devices’ tables the copy changed last wins, a removal too, either way round', () => {
    const away = table({ id: 'b', latitude: 35.69, longitude: 51.39 });
    const gone = removedTable(table(), 5);
    expect(JSON.stringify(gone)).not.toMatch(/Oshnavieh|37\.04/);
    for (const [x, y] of [[[table(), away], [gone]], [[gone], [away, table()]]]) expect(mergeOwnTimetables(x, y)).toEqual([gone, away]);
    expect(mergeOwnTimetables([gone], [table({ loadedAt: 9 })])).toEqual([table({ loadedAt: 9 })]);
    expect(mergeOwnTimetables(undefined, undefined)).toBeUndefined();
  });

  it('two loaded apart for one place are one after a sync: the later', () => {
    const later = table({ id: 'b', latitude: 37.05, loadedAt: 9 });
    const both = mergeOwnTimetables([table()], [later]);
    expect(both).toEqual(mergeOwnTimetables([later], [table()]));
    expect(both?.filter(t => t.days)).toEqual([later]);
  });

  it('previews today, tomorrow and days across the rest', () => {
    expect(daysToShow(table({ from: '2027-01-01', days: '0'.repeat(24 * 365) }), new Date(2027, 0, 5))).toEqual(['2027-01-05', '2027-01-06', '2027-04-05', '2027-07-04', '2027-10-02', '2027-12-31']);
  });
});
