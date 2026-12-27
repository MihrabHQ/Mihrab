/**
 * The odd nights of the last ten, made visible: which night it is, when
 * the reminder is offered, and what the app is allowed to say about them.
 */
import * as fs from 'fs';
import * as path from 'path';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { ODD_ASK_DAYS, oddNightAskDue, oddNightNumber } from '../src/ramadan/oddNights';
import { addDaysKey, civilFirstDayOf, ramadanToday, type RamadanToday } from '../src/ramadan/ramadanYear';
import { coerceRamadanAsked } from '../src/ramadan/ramadanAsked';
import { findDua } from '../src/duas/duas';
import { sourceOf } from '../jest/sourceOf';

const OPTS = { confirmEdges: false, rows: [] };
let R = '';
beforeAll(() => {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts([]);
  R = civilFirstDayOf(1448, 9)!;
});

/** Today's reading on Ramadan day `day` at `hour`, Maghrib at 18:00 and Fajr at 04:30. */
function at(day: number, hour: number): RamadanToday {
  const [y, m, d] = addDaysKey(R, day - 1).split('-').map(Number);
  return ramadanToday(
    new Date(y, m - 1, d, hour, 0),
    { maghrib: new Date(y, m - 1, d, 18, 0), fajr: new Date(y, m - 1, d, 4, 30) },
    OPTS,
  );
}

describe('oddNightNumber', () => {
  test('from Maghrib on the eve it is the next day’s night', () => {
    expect([20, 22, 24, 26, 28].map(d => oddNightNumber(at(d, 21)))).toEqual([21, 23, 25, 27, 29]);
  });

  test('…and still that night after midnight, until Fajr', () => {
    expect([21, 23, 25, 27, 29].map(d => oddNightNumber(at(d, 2)))).toEqual([21, 23, 25, 27, 29]);
    expect(oddNightNumber(at(21, 6))).toBeNull();
  });

  test('no night by day, on an even night, or outside the last ten', () => {
    expect(oddNightNumber(at(20, 12))).toBeNull();
    expect(oddNightNumber(at(21, 21))).toBeNull();
    expect(oddNightNumber(at(15, 21))).toBeNull();
    expect(oddNightNumber(at(18, 21))).toBeNull();
  });
});

describe('oddNightAskDue', () => {
  test('on the 19th and the 20th, to someone with the reminder off who was not asked', () => {
    expect(ODD_ASK_DAYS).toEqual([19, 20]);
    expect(oddNightAskDue(at(19, 12), false, [])).toBe(true);
    expect(oddNightAskDue(at(19, 21), false, [])).toBe(true);
    expect(oddNightAskDue(at(20, 12), false, [])).toBe(true);
  });

  test('not before, not after, and not once the first odd night has begun', () => {
    expect(oddNightAskDue(at(18, 21), false, [])).toBe(false);
    expect(oddNightAskDue(at(21, 12), false, [])).toBe(false);
    expect(oddNightAskDue(at(20, 21), false, [])).toBe(false);
  });

  test('not with the reminder already on, and once a year', () => {
    expect(oddNightAskDue(at(19, 12), true, [])).toBe(false);
    expect(oddNightAskDue(at(19, 12), false, [1448])).toBe(false);
    expect(oddNightAskDue(at(19, 12), false, [1447])).toBe(true);
  });

  test('the asked record keeps the years, and an old blob without them reads as none', () => {
    expect(coerceRamadanAsked({ oddAsked: [1448, 'x', 1449] }).oddAsked).toEqual([1448, 1449]);
    expect(coerceRamadanAsked({ imsakAsked: [1448] }).oddAsked).toEqual([]);
  });
});

describe('what is said', () => {
  const root = path.join(__dirname, '..', 'src');
  const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
  const ROWS = read('screens/home/OddNightRows.tsx');
  const dir = path.join(root, 'i18n', 'locales');
  const locales = fs.readdirSync(dir).filter(n => n.endsWith('.json'));
  const KEYS = ['nightOf', 'oddNightSought', 'oddNightDua', 'oddAskTitle', 'oddAskBody', 'oddAskYes', 'oddAskNo'];

  test('the dua of the night is in Duas, with its source', () => {
    const dua = findDua('forgiveness_laylat_al_qadr');
    expect(dua?.category).toBe('forgiveness');
    expect(dua?.source).toMatch(/Tirmidhi 3513/);
    expect(dua?.arabic).toMatch(/عَفُوٌّ/);
    for (const f of locales) {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      expect([f, typeof j.duas.forgiveness_laylat_al_qadr?.title]).toEqual([f, 'string']);
    }
  });

  test('every string in every language; the night keeps its number', () => {
    for (const f of locales) {
      const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).ramadan;
      for (const k of KEYS) expect([f, k, typeof r[k] === 'string' && r[k].length > 0]).toEqual([f, k, true]);
      expect([f, r.nightOf.includes('{{night}}')]).toEqual([f, true]);
    }
  });

  test('never which night: no string singles out the 27th or says "tonight is"', () => {
    const en = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8')).ramadan;
    const said = KEYS.map(k => en[k]).join(' ');
    expect(said).not.toMatch(/27|tonight is Laylat|is Laylat al-Qadr\b(?! is sought)/i);
    expect(ROWS).not.toMatch(/night === 27|=== 27/);
  });

  test('the notice names the night after the eve it fires on, and says what is sought', () => {
    const N = read('notifications/ramadanAlerts.ts');
    expect(N).toMatch(/t\('ramadan\.nightOf', \{ night: eve \+ 1,/);
    expect(N).toMatch(/body: t\('ramadan\.oddNightSought'/);
  });

  test('the offer is the app’s own sheet, asks permission before switching on, and is remembered', () => {
    expect(ROWS).not.toMatch(/Alert\.alert/);
    expect(ROWS).toMatch(/ensureNotifPermission\(\)\.then\(ok => \{\s+if \(ok\) updateSettings\(\{ ramadanOddNightAlert: true \}\)/);
    expect(ROWS).toMatch(/oddAsked: \[\.\.\.a\.oddAsked, year\]/);
  });

  test('Today mounts the rows; the Ramadan row no longer carries the label', () => {
    expect(sourceOf('src/screens/HomeScreen.tsx')).toMatch(/<OddNightRows bare notice=\{onOddAsk\}/);
    const CARD = read('screens/home/RamadanCountdownCard.tsx');
    expect(CARD).not.toMatch(/ramadan\.oddNight'/);
    // On the phone's page the night and Suhoor are one row, with the dua's door.
    expect(CARD).toMatch(/if \(night != null\) \{/);
    expect(CARD).toMatch(/category: 'forgiveness'/);
    expect(ROWS).toMatch(/const night = bare \|\| notice \? null : oddNightNumber\(r\);/);
    expect(ROWS).toMatch(/inCalendar\(hijriVersion,/);
  });
});

describe("Ramadan's rows are in Today's budget", () => {
  const { ramadanRowsOnToday } = require('../src/ramadan/oddNights');
  const { ramadanRowsHeight, pickHomeTier } = require('../src/screens/home/homeBudget');

  test('which rows are showing, by the rows’ own conditions', () => {
    expect(ramadanRowsOnToday(at(15, 12), false)).toEqual({ question: 0, countdown: true, night: false });
    // The odd-night reminder's offer; Ramadan's own question is a notice, not a row.
    expect(ramadanRowsOnToday(at(19, 12), false)).toEqual({ question: 1, countdown: true, night: false });
    expect(ramadanRowsOnToday(at(19, 12), true)).toEqual({ question: 0, countdown: true, night: false });
    expect(ramadanRowsOnToday(at(20, 21), false)).toEqual({ question: 0, countdown: true, night: true });
  });

  test('nothing outside Ramadan', () => {
    const [y, m, d] = addDaysKey(R, -40).split('-').map(Number);
    const r = ramadanToday(new Date(y, m - 1, d, 12), { maghrib: null, fajr: null }, OPTS);
    expect(ramadanRowsHeight(ramadanRowsOnToday(r, false), 1)).toBe(0);
  });

  test('each row has a height, and it grows with the text size', () => {
    const one = ramadanRowsHeight({ question: 0, countdown: true, night: false }, 1);
    const two = ramadanRowsHeight({ question: 0, countdown: true, night: true }, 1);
    const three = ramadanRowsHeight({ question: 1, countdown: true, night: true }, 1);
    expect(one).toBeGreaterThan(50);
    // The night shares the countdown's row: it costs the page nothing.
    expect(two).toBe(one);
    expect(ramadanRowsHeight({ question: 0, countdown: false, night: true }, 1)).toBe(one);
    expect(three - two).toBeGreaterThanOrEqual(44);
    expect(ramadanRowsHeight({ question: 0, countdown: true, night: true }, 1.3)).toBeGreaterThan(two);
  });

  test('counted, a page that just fit comfortably goes compact instead of scrolling', () => {
    const base = { topInset: 40, fontScale: 1, rows: 5, stripRows: 1, sublineRows: 0 };
    // The tallest page that is still comfortable with nothing extra on it.
    let viewport = 500;
    while (pickHomeTier({ ...base, viewport, extra: 0 }) === 'compact') viewport += 1;
    expect(pickHomeTier({ ...base, viewport, extra: 0 })).toBe('comfortable');
    const extra = ramadanRowsHeight({ question: 1, countdown: true, night: false }, 1);
    expect(pickHomeTier({ ...base, viewport, extra })).toBe('compact');
  });

  test('Today passes them to the budget, through the calendar', () => {
    const HOME = sourceOf('src/screens/HomeScreen.tsx');
    expect(HOME).toMatch(/ramadanRowsHeight\(\{ \.\.\.ramadanShown, question: 0, countdown: false, night: false \}, fontScale\)/);
    expect(HOME).toMatch(/const ramadanShown = inCalendar\(hijriVersion,/);
  });
});
