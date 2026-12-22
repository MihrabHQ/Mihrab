/**
 * The Hijri date follows the prayer source's own authority (#172, December
 * 2026): Morocco's Ministry of Habous began Rajab 1448 on 11 December, a day
 * after the arithmetic calendar and Umm al-Qura, so on 21 December a reader
 * on its times sees 11 Rajab, as the ministry printed, not 12.
 *
 * Pinned here: each authority's calendar on that day; Automatic resolving
 * to the source's calendar; the one-time move of a stored arithmetic
 * calendar to Automatic, and who keeps theirs; and a bad authority list in
 * the server's file dropped alone.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setHijriCalendar } from '../src/hijri/calendar';
import { gregorianToHijri } from '../src/hijri/convert';
import { resolveHijriCalendar } from '../src/hijri/calendarSetting';
import { DEFAULT_SETTINGS, type PrayerAppSettings } from '../src/settings/types';

const DEC21 = new Date(2026, 11, 21, 12);
const dayIn = (id: Parameters<typeof setHijriCalendar>[0]) => {
  setHijriCalendar(id, 0);
  const h = gregorianToHijri(DEC21);
  return `${h.day} ${h.month} ${h.year}`;
};

afterAll(() => setHijriCalendar('tabular', 0));

describe('each calendar on 21 December 2026', () => {
  it('Morocco (Habous): 11 Rajab, as the ministry printed', () => {
    expect(dayIn('habous')).toBe('11 7 1448');
  });
  it('Umm al-Qura and the arithmetic calendar: 12 Rajab', () => {
    expect(dayIn('ummalqura')).toBe('12 7 1448');
    expect(dayIn('tabular')).toBe('12 7 1448');
  });
  it('Umm al-Qura begins Ramadan 1448 on 8 February 2027, as its calendar prints', () => {
    setHijriCalendar('ummalqura', 0);
    const h = gregorianToHijri(new Date(2027, 1, 8, 12));
    expect([h.day, h.month, h.year]).toEqual([1, 9, 1448]);
  });
});

describe('Automatic follows the source', () => {
  const at = (over: Partial<PrayerAppSettings>) =>
    resolveHijriCalendar({ ...DEFAULT_SETTINGS, locationMode: 'manual', ...over } as PrayerAppSettings);

  it('is the default', () => {
    expect(DEFAULT_SETTINGS.hijriCalendar).toBe('auto');
  });
  it("Rabat on the ministry's times: Morocco's calendar", () => {
    expect(at({ dataProviderAuto: false, dataProvider: 'habous', manualLatitude: 34.02, manualLongitude: -6.84 })).toBe('habous');
  });
  it("Riyadh on Umm al-Qura's times: its calendar", () => {
    expect(at({ dataProviderAuto: false, dataProvider: 'saudi', manualLatitude: 24.71, manualLongitude: 46.68 })).toBe('ummalqura');
  });
  it("Jakarta on Kemenag's times: the government's (MABIMS)", () => {
    expect(at({ dataProviderAuto: false, dataProvider: 'kemenag', manualLatitude: -6.2, manualLongitude: 106.85 })).toBe('mabims');
  });
  it.each([
    ['diyanet', 'diyanet', 41.01, 28.98],
    ['jakim', 'jakim', 3.14, 101.69],
    ['brunei', 'brunei', 4.89, 114.94],
    ['mjc', 'mjc', -33.92, 18.42],
    ['banuri', 'banuri', 24.86, 67.01],
    ['kmsh', 'kmsh', 41.33, 19.82],
  ] as const)('%s\'s times: its own calendar', (provider, calendar, lat, lon) => {
    expect(at({ dataProviderAuto: false, dataProvider: provider, manualLatitude: lat, manualLongitude: lon })).toBe(calendar);
  });
  it('a source that prints no calendar of its own: the arithmetic one', () => {
    expect(at({ dataProviderAuto: false, dataProvider: 'aladhan', manualLatitude: 59.33, manualLongitude: 18.07 })).toBe('tabular');
  });
  it('a calendar picked by hand stands wherever the reader is', () => {
    expect(at({ hijriCalendar: 'tabular', dataProviderAuto: false, dataProvider: 'habous', manualLatitude: 34.02, manualLongitude: -6.84 })).toBe('tabular');
  });
});

describe('updating into a build with Automatic', () => {
  const KEY = 'prayerapp.settings.v1';
  const load = async (stored: Record<string, unknown>) => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem(KEY, JSON.stringify(stored));
    let loaded: PrayerAppSettings | undefined;
    await jest.isolateModulesAsync(async () => {
      loaded = await require('../src/settings/storage').loadSettings();
    });
    return loaded!;
  };

  it('a stored arithmetic calendar, never moved, becomes Automatic once', async () => {
    const s = await load({ hijriCalendar: 'tabular', hijriAdjustDays: 0 });
    expect(s.hijriCalendar).toBe('auto');
    expect(s.hijriCalendarFollowsSource).toBe(true);
  });
  it('a reader who had moved the date by hand keeps the arithmetic calendar and the adjustment', async () => {
    const s = await load({ hijriCalendar: 'tabular', hijriAdjustDays: -1 });
    expect([s.hijriCalendar, s.hijriAdjustDays]).toEqual(['tabular', -1]);
  });
  it("Indonesia's calendars stay as chosen", async () => {
    expect((await load({ hijriCalendar: 'khgt', hijriAdjustDays: 0 })).hijriCalendar).toBe('khgt');
  });
  it('the arithmetic calendar chosen after the move stays chosen', async () => {
    const s = await load({ hijriCalendar: 'tabular', hijriAdjustDays: 0, hijriCalendarFollowsSource: true });
    expect(s.hijriCalendar).toBe('tabular');
  });
});

describe('every month start an authority printed is the one the app shows', () => {
  // An entry the overlay skips (more than two days from the table, or a
  // month of 28 or 31 days) would leave the printed date unshown.
  const file = require('../src/providers/data/hijriCalendars.json');
  for (const id of Object.keys(file.calendars)) {
    it(`${id}: all ${file.calendars[id].months.length}`, () => {
      setHijriCalendar(id, 0);
      for (const e of file.calendars[id].months as { year: number; month: number; start: string }[]) {
        const [y, m, d] = e.start.split('-').map(Number);
        const h = gregorianToHijri(new Date(y, m - 1, d, 12));
        expect([e.start, h.year, h.month, h.day]).toEqual([e.start, e.year, e.month, 1]);
      }
    });
  }
});

describe("mihrab-methods' feed brings a calendar, and its months, without an update", () => {
  const { setHijriFeed } = require('../src/hijri/calendar');
  const { parseHijriFeed, hijriFeed } = require('../src/hijri/feedCalendars');
  const bundledFeed = hijriFeed();
  afterAll(() => setHijriFeed(bundledFeed));

  it('a calendar the build has never heard of: followed on its source, read in its months', () => {
    const feed = parseHijriFeed({
      schema: 1,
      updated: '2027-01-01T00:00:00Z',
      calendars: {
        ...require('../src/providers/data/hijriCalendars.json').calendars,
        egyptsurvey: { sources: ['egypt'], before: 'mabims', names: { en: 'Egypt — Survey Authority' }, months: [{ year: 1448, month: 7, start: '2026-12-11' }] },
      },
    });
    setHijriFeed(feed);
    const at = resolveHijriCalendar({ ...DEFAULT_SETTINGS, locationMode: 'manual', dataProviderAuto: false, dataProvider: 'egypt', manualLatitude: 30.04, manualLongitude: 31.24 } as PrayerAppSettings);
    expect(at).toBe('egyptsurvey');
    expect(dayIn('egyptsurvey')).toBe('11 7 1448');
  });

  it('drops a calendar that does not hold, alone', () => {
    const feed = parseHijriFeed({
      schema: 1,
      updated: '2027-01-01',
      calendars: {
        good: { sources: [], before: 'khgt', names: { en: 'Good' }, months: [{ year: 1448, month: 7, start: '2026-12-10' }] },
        twice: { sources: [], before: 'mabims', names: { en: 'Twice' }, months: [{ year: 1448, month: 7, start: '2026-12-10' }, { year: 1448, month: 7, start: '2026-12-11' }] },
        nameless: { sources: [], before: 'mabims', names: {}, months: [] },
        tabular: { sources: [], before: 'mabims', names: { en: 'Not ours to replace' }, months: [] },
      },
    });
    expect(Object.keys(feed.calendars)).toEqual(['good']);
  });

  const withMonth = (id: string, month: { year: number; month: number; start: string }, over: object = {}) => {
    const base = require('../src/providers/data/hijriCalendars.json');
    return parseHijriFeed({
      ...base,
      updated: '2027-02-08T00:00:00Z',
      calendars: { ...base.calendars, [id]: { ...base.calendars[id], ...over, months: [...base.calendars[id].months.filter((m: { year: number; month: number }) => !(m.year === month.year && m.month === month.month)), month] } },
    });
  };
  const ramadanFor = (authority: 'ma' | 'sa') => {
    const { setHijriAnnouncementAuthority, hijriUserMonthStarts } = require('../src/hijri/calendar');
    setHijriAnnouncementAuthority(authority);
    const row = hijriUserMonthStarts().find((r: { year: number; month: number }) => r.year === 1448 && r.month === 9);
    setHijriAnnouncementAuthority(null);
    return row;
  };

  it("Morocco's Ramadan, announced by the ministry after its sighting, is the announcement its readers follow: no question asked", () => {
    setHijriFeed(withMonth('habous', { year: 1448, month: 9, start: '2027-02-09' }));
    expect(ramadanFor('ma')).toMatchObject({ start: '2027-02-09', confirmed: true, announcedBy: 'ma' });
  });

  it("Umm al-Qura's printed Ramadan is NOT Saudi Arabia's announcement: the kingdom announces by sighting, and may differ", () => {
    // the bundled calendar prints 1 Ramadan 1448 on 8 February 2027
    setHijriFeed(bundledFeed);
    expect(hijriFeed().calendars.ummalqura.months).toContainEqual({ year: 1448, month: 9, start: '2027-02-08' });
    expect(hijriFeed().calendars.ummalqura.basis).toBe('calculated');
    expect(ramadanFor('sa')).toBeUndefined();
  });

  it('a calendar that stops saying it is by sighting stops being taken for announcements', () => {
    setHijriFeed(withMonth('habous', { year: 1448, month: 9, start: '2027-02-09' }, { basis: undefined }));
    expect(ramadanFor('ma')).toBeUndefined();
  });

  it('a calendar whose rule this build does not have is dropped, alone', () => {
    const feed = withMonth('habous', { year: 1448, month: 9, start: '2027-02-09' }, { before: 'tabular' });
    expect(feed.calendars.habous).toBeUndefined();
    expect(feed.calendars.ummalqura).toBeDefined();
  });
});
