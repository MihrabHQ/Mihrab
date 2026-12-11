/**
 * Ishrāq (issue #157): the three readings, the gate, and where the row goes.
 *
 * The rows are generated, not typed in. They are clock strings in the
 * RUNNER's zone and the angle is written on the same clock, so a typed-in
 * "06:10" would be right in one zone only (`daruriTimes.test.ts` says the
 * same of its own). And the place is put under the runner's own meridian:
 * its sunrise is then a morning on the runner's clock in every zone, where
 * Stockholm's is 23:33 the evening before in Los Angeles.
 */
jest.unmock('adhan');

import {
  DEFAULT_ISHRAQ_RULE,
  ISHRAQ_RULES,
  coerceIshraqRule,
  injectIshraq,
  ishraqForDay,
} from '../src/prayer/ishraqTime';
import {
  DISPLAY_ORDER,
  OPTIONAL_TIME_KEYS,
  TABLE_COLUMNS,
  displayRowsFor,
  groupDayRows,
  isNonPrayerEvent,
  type TimingsMap,
} from '../src/types/prayer';
import { buildWidgetPayload, COUNTDOWN_KEYS, EXTRA_ROW_KEYS } from '../src/widget/buildWidgetPayload';
import { tintForNextPrayerName } from '../src/polish/timeOfDayTint';

const NOON = (y: number, m: number, d: number) => new Date(y, m, d, 12, 0, 0);

/** A place at `latitude` whose solar noon is the runner's clock noon, near enough. */
function placeAt(latitude: number, date: Date) {
  // Half a degree east of it: on UTC the meridian is 0°, and (0, 0) is
  // the place this module refuses on purpose.
  return { latitude, longitude: -date.getTimezoneOffset() / 4 + 0.5 };
}

const hhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

function rowsFor(place: { latitude: number; longitude: number }, date: Date): TimingsMap {
  const { CalculationMethod, PrayerTimes } = require('adhan');
  const Coordinates = require('adhan/lib/cjs/Coordinates').default;
  const pt = new PrayerTimes(
    new Coordinates(place.latitude, place.longitude),
    date,
    CalculationMethod.MuslimWorldLeague(),
  );
  return {
    Fajr: hhmm(pt.fajr),
    Sunrise: hhmm(pt.sunrise),
    Dhuhr: hhmm(pt.dhuhr),
    Asr: hhmm(pt.asr),
    Maghrib: hhmm(pt.maghrib),
    Isha: hhmm(pt.isha),
  };
}

const minutes = (clock: string | undefined) => {
  if (!clock) throw new Error('no clock');
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
};

const DAY: TimingsMap = {
  Fajr: '05:00',
  Sunrise: '06:10',
  Dhuhr: '12:05',
  Asr: '15:00',
  Maghrib: '18:00',
  Isha: '19:30',
};
const D = NOON(2026, 2, 20);

describe('the rule', () => {
  it('is one of three, and anything else on disk is the default', () => {
    expect([...ISHRAQ_RULES].sort()).toEqual(['altitude5', 'minutes15', 'minutes20']);
    for (const rule of ISHRAQ_RULES) expect(coerceIshraqRule(rule)).toBe(rule);
    for (const junk of [undefined, null, '', 'minutes12', 5, {}]) {
      expect(coerceIshraqRule(junk)).toBe(DEFAULT_ISHRAQ_RULE);
    }
  });

  it('defaults to the angle, the latest of the three', () => {
    expect(DEFAULT_ISHRAQ_RULE).toBe('altitude5');
  });
});

describe('a count of minutes after the Sunrise row', () => {
  it('is fifteen, or twenty — the later end of each source’s range', () => {
    expect(ishraqForDay(D, DAY, 'minutes15', null)).toBe('06:25');
    expect(ishraqForDay(D, DAY, 'minutes20', null)).toBe('06:30');
  });

  it('carries over the hour', () => {
    expect(ishraqForDay(D, { ...DAY, Sunrise: '06:50' }, 'minutes20', null)).toBe('07:10');
  });

  it('follows the row it is given, a nudged Sunrise included', () => {
    expect(ishraqForDay(D, { ...DAY, Sunrise: '06:13' }, 'minutes15', null)).toBe('06:28');
  });

  it('needs no place', () => {
    expect(ishraqForDay(D, DAY, 'minutes20', { latitude: 0, longitude: 0 })).toBe('06:30');
  });
});

describe('the gate: after Sunrise, before Dhuhr, or nothing', () => {
  it('drops a time that would not be before Dhuhr', () => {
    const polar = { ...DAY, Sunrise: '11:50' };
    expect(ishraqForDay(D, polar, 'minutes15', null)).toBeUndefined(); // 12:05 is Dhuhr itself
    expect(ishraqForDay(D, polar, 'minutes20', null)).toBeUndefined();
    expect(ishraqForDay(D, { ...DAY, Sunrise: '11:40' }, 'minutes20', null)).toBe('12:00');
  });

  it('has nothing to say without a Sunrise or a Dhuhr, or with the two out of order', () => {
    const { Sunrise: _s, ...noSunrise } = DAY;
    const { Dhuhr: _d, ...noDhuhr } = DAY;
    expect(ishraqForDay(D, noSunrise, 'minutes20', null)).toBeUndefined();
    expect(ishraqForDay(D, noDhuhr, 'minutes20', null)).toBeUndefined();
    expect(ishraqForDay(D, { ...DAY, Sunrise: '13:00' }, 'minutes20', null)).toBeUndefined();
    expect(ishraqForDay(D, { ...DAY, Sunrise: 'soon' }, 'minutes20', null)).toBeUndefined();
  });
});

describe('the sun five degrees up', () => {
  it('is 22 to 26 minutes after sunrise near the equator', () => {
    const place = placeAt(3.139, D);
    const rows = rowsFor(place, D);
    const after = minutes(ishraqForDay(D, rows, 'altitude5', place)) - minutes(rows.Sunrise);
    expect(after).toBeGreaterThanOrEqual(22);
    expect(after).toBeLessThanOrEqual(26);
  });

  it('is about an hour and a half after sunrise in a Stockholm December, and still before Dhuhr', () => {
    const date = NOON(2026, 11, 21);
    const place = placeAt(59.3293, date);
    const rows = rowsFor(place, date);
    const at = minutes(ishraqForDay(date, rows, 'altitude5', place));
    expect(at - minutes(rows.Sunrise)).toBeGreaterThanOrEqual(80);
    expect(at - minutes(rows.Sunrise)).toBeLessThanOrEqual(95);
    expect(at).toBeLessThan(minutes(rows.Dhuhr));
  });

  it('is later than twenty minutes at every latitude and season tried', () => {
    for (const latitude of [-45, -20, 0, 15, 30, 45, 55, 60]) {
      for (const month of [0, 2, 5, 8, 11]) {
        const date = NOON(2026, month, 15);
        const place = placeAt(latitude, date);
        const rows = rowsFor(place, date);
        const angle = ishraqForDay(date, rows, 'altitude5', place);
        const twenty = ishraqForDay(date, rows, 'minutes20', place);
        expect(angle).toBeDefined();
        expect(minutes(angle)).toBeGreaterThan(minutes(twenty));
      }
    }
  });

  it('is blank where the sun rises and never climbs that high', () => {
    // Kiruna on the first of December: up for under three hours, to 0.4°.
    const date = NOON(2026, 11, 1);
    const place = placeAt(67.86, date);
    const rows = rowsFor(place, date);
    expect(ishraqForDay(date, rows, 'altitude5', place)).toBeUndefined();
    // …while a reader who follows a count of minutes still has their time.
    expect(ishraqForDay(date, rows, 'minutes20', place)).toBe(
      (() => {
        const at = minutes(rows.Sunrise) + 20;
        return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
      })(),
    );
  });

  it('is blank without a place, and (0, 0) is not a place', () => {
    expect(ishraqForDay(D, DAY, 'altitude5', null)).toBeUndefined();
    expect(ishraqForDay(D, DAY, 'altitude5', { latitude: 0, longitude: 0 })).toBeUndefined();
    expect(ishraqForDay(D, DAY, 'altitude5', { latitude: NaN, longitude: 18 })).toBeUndefined();
  });

  it('is blank when the rows are another zone’s: hours off is not shown', () => {
    // The place is six hours of longitude away from the rows' clock.
    const place = placeAt(33, D);
    const rows = rowsFor(place, D);
    const elsewhere = { latitude: 33, longitude: place.longitude + 90 };
    expect(ishraqForDay(D, rows, 'altitude5', elsewhere)).toBeUndefined();
  });
});

describe('injectIshraq', () => {
  const week = [DAY, { ...DAY, Sunrise: '06:12' }, { ...DAY, Sunrise: '11:59' }];

  it('adds the key to each day that has an answer and leaves the rest as they were', () => {
    const out = injectIshraq(week, D, 'minutes20', null);
    expect(out.map(d => d.Ishraq)).toEqual(['06:30', '06:32', undefined]);
    expect(out[2]).toBe(week[2]);
  });

  it('does not touch what it was given', () => {
    const before = JSON.stringify(week);
    injectIshraq(week, D, 'minutes15', null);
    expect(JSON.stringify(week)).toBe(before);
    expect('Ishraq' in week[0]).toBe(false);
  });

  it('dates each day from the first: the angle moves with the season', () => {
    const start = NOON(2026, 2, 1);
    const place = placeAt(59.3293, start);
    const days = [0, 30].map(i => rowsFor(place, NOON(2026, 2, 1 + i)));
    const sparse: TimingsMap[] = Array.from({ length: 31 }, (_, i) => (i === 0 ? days[0] : i === 30 ? days[1] : DAY));
    const out = injectIshraq(sparse, start, 'altitude5', place);
    const first = minutes(out[0].Ishraq) - minutes(out[0].Sunrise);
    const last = minutes(out[30].Ishraq) - minutes(out[30].Sunrise);
    // The sun climbs faster as March goes on.
    expect(last).toBeLessThan(first);
  });
});

describe('where the row goes', () => {
  const withIshraq = { ...DAY, Ishraq: '06:30' };

  it('is after Sunrise, on Sunrise’s strip', () => {
    expect(DISPLAY_ORDER.indexOf('Ishraq')).toBe(DISPLAY_ORDER.indexOf('Sunrise') + 1);
    const rows = displayRowsFor(withIshraq);
    expect(rows).toEqual(['Fajr', 'Sunrise', 'Ishraq', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    expect(groupDayRows(rows)[1]).toEqual({ kind: 'strip', keys: ['Sunrise', 'Ishraq'] });
  });

  it('is a time, not a prayer: no adhan, no log', () => {
    expect((OPTIONAL_TIME_KEYS as readonly string[]).includes('Ishraq')).toBe(true);
    expect(isNonPrayerEvent('Ishraq')).toBe(true);
  });

  it('is not a column of the month or the shared sheet', () => {
    expect(TABLE_COLUMNS).toHaveLength(9);
    expect(TABLE_COLUMNS).not.toContain('Ishraq');
  });

  it('keeps the morning’s tint while it is what comes next', () => {
    expect(tintForNextPrayerName('Ishraq')).toBe(tintForNextPrayerName('Dhuhr'));
  });
});

describe('on the widget', () => {
  const withIshraq = { ...DAY, Ishraq: '06:30' };

  it('rides with the extra rows, and the countdown may aim at it', () => {
    expect(EXTRA_ROW_KEYS).toContain('Ishraq');
    expect(COUNTDOWN_KEYS).toContain('Ishraq');
    const p = buildWidgetPayload(withIshraq, undefined, new Date(2026, 3, 9, 6, 15, 0));
    expect(p.extraRows?.map(r => r.key)).toEqual(['Ishraq']);
    expect(p.extraRows?.[0].time).toBe('06:30');
    expect(p.nextKey).toBe('Ishraq');
    expect(p.days?.[0].extraRows?.map(r => r.key)).toEqual(['Ishraq']);
  });

  it('is absent, key and all, when it is off', () => {
    const p = buildWidgetPayload(DAY, undefined, new Date(2026, 3, 9, 6, 15, 0));
    expect(p.extraRows).toBeUndefined();
    expect(p.nextKey).toBe('Dhuhr');
  });
});
