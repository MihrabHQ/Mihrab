/**
 * A mosque's own timetable (discussion #184): the file the app writes and
 * reads back, what it refuses, and where and when the table is the source.
 */
import { getDatasetPrayerDayOrNull } from '../src/prayer/preparedTimetables';
import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { joinedTo, minutesOf, readTimetable, writeTemplate } from '../src/ownTimetable/csv';
import { daysToShow, readFor, templateFor } from '../src/ownTimetable/load';
import { ownTimetableNote } from '../src/ownTimetable/note';
import { misfitOf } from '../src/ownTimetable/sunCheck';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { getMonthSourceLabel } from '../src/settings/providersCatalog';
import {
  coerceOwnTimetable,
  newerOwnTimetable,
  noteOwnTimetable,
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
  name: 'Oshnavieh', ...OSHNAVIEH, from: '2026-12-29', days: '061607421250151417351857'.repeat(3), repeats: false, loadedAt: 1, ...over,
});

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 30, 12), doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] }));
afterEach(() => {
  noteOwnTimetable(null);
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

  it('a file that follows on keeps the days before it, and any other takes its place', () => {
    const old = { from: '2026-12-29', days: 'a'.repeat(72) };
    expect(joinedTo(old, { from: '2027-01-01', days: 'b'.repeat(24) })).toEqual({ from: '2026-12-29', days: 'a'.repeat(72) + 'b'.repeat(24) });
    expect(joinedTo(old, { from: '2026-12-30', days: 'b'.repeat(24) })).toEqual({ from: '2026-12-29', days: 'a'.repeat(24) + 'b'.repeat(24) });
    expect(joinedTo(old, { from: '2027-01-02', days: 'b'.repeat(24) }).from).toBe('2027-01-02');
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
    if (r.ok) noteOwnTimetable(r.preview.table);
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
    noteOwnTimetable(table());
    expect(at(OSHNAVIEH)).toBe('own_timetable');
    expect(at(TEHRAN)).toBe(before);
    expect(await times(new Date(2026, 11, 30))).toMatchObject({ Fajr: '06:16', Dhuhr: '12:50', Maghrib: '17:35', Isha: '18:57' });
  });

  it('a day it does not have is what Automatic gives without it', async () => {
    const day = new Date(2027, 0, 1);
    const without = await times(day);
    noteOwnTimetable(table());
    const got = await times(day);
    for (const k of ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const) expect(got[k]).toBe(without[k]);
    expect(got.Maghrib).not.toBe('17:35');
  });

  it('the days beside the table are at hand like its own', async () => {
    noteOwnTimetable(table());
    const day = await getDatasetPrayerDayOrNull({ provider: 'own_timetable', ...OSHNAVIEH, calculationMethod: 'auto', school: 0, date: new Date(2026, 11, 28) });
    expect(day?.timings.Maghrib).toBe((await times(new Date(2026, 11, 28), 'tehran')).Maghrib);
  });

  it('is over the day after its last', () => {
    noteOwnTimetable(table());
    jest.setSystemTime(new Date(2026, 11, 31, 23));
    expect(ownTimetableCovers(37.04, 45.1)).toBe(true);
    jest.setSystemTime(new Date(2027, 0, 1, 0, 5));
    expect(ownTimetableCovers(37.04, 45.1)).toBe(false);
    expect(at(OSHNAVIEH)).not.toBe('own_timetable');
  });

  it('names the month by whose times it shows', () => {
    noteOwnTimetable(table({ from: '2027-01-01', days: '061607421250151417351857'.repeat(40) }));
    const label = (y: number, m: number) => getMonthSourceLabel('own_timetable', 'aladhan', y, m);
    expect(label(2027, 0)).toBe('Oshnavieh');
    expect(label(2027, 1)).toMatch(/^Oshnavieh \+ /);
    expect(label(2027, 2)).not.toMatch(/Oshnavieh/);
  });

  it('says that it is ending and that it is over, and is quiet in between', () => {
    const t = ((k: string, o: { date: string }) => `${k} ${o.date}`) as never;
    const note = (now: Date, own = table({ days: '061607421250151417351857'.repeat(40) }), p = OSHNAVIEH) => ownTimetableNote({ ownTimetable: own }, p, now.getTime(), t, 'en');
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
    noteOwnTimetable(table());
    noteOwnTimetable(table());
    noteOwnTimetable(table({ loadedAt: 2 }));
    noteOwnTimetable(table({ days: '', loadedAt: 3 }));
    off();
    expect(heard).toHaveBeenCalledTimes(3);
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
    noteOwnTimetable({ ...r.preview.table, repeats: true });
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

  it('the newest of two devices’ wins, a removal too', () => {
    const gone = table({ days: '', loadedAt: 5 });
    expect(newerOwnTimetable(table(), gone)).toEqual(gone);
    expect(newerOwnTimetable(table({ loadedAt: 9 }), gone)?.loadedAt).toBe(9);
    expect(newerOwnTimetable(undefined, table())).toEqual(table());
  });

  it('previews today, tomorrow and days across the rest', () => {
    expect(daysToShow(table({ from: '2027-01-01', days: '0'.repeat(24 * 365) }), new Date(2027, 0, 5))).toEqual(['2027-01-05', '2027-01-06', '2027-04-05', '2027-07-04', '2027-10-02', '2027-12-31']);
  });
});
