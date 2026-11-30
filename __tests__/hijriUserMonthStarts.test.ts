/**
 * The Ramadan and Shawwal the user confirmed, applied inside the Hijri
 * conversion (docs/ramadan-excused-plan.md §4.1, T1).
 *
 * What must hold: with no answers nothing moves; an answer moves exactly
 * the months it has to and keeps every month 29 or 30 days; a civil date
 * the user confirmed reads as day 1 whatever the adjustment; an answer the
 * calendar cannot hold is refused rather than bent; and two devices agree
 * on the answer whatever order they sync in.
 */
import { gregorianToHijri, tabularGregorianToHijri } from '../src/hijri/convert';
import {
  hijriCalendarVersion,
  setHijriCalendar,
  setHijriUserMonthStarts,
  type HijriCalendarId,
} from '../src/hijri/calendar';
import {
  coerceUserMonthStarts,
  mergeUserMonthStarts,
  withUserMonthStart,
  type UserMonthStart,
} from '../src/hijri/userMonthStarts';
import { mergeSettings } from '../src/sync/merge';

const CALENDARS: HijriCalendarId[] = ['tabular', 'mabims', 'khgt'];

function at(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
function ymd(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
function plus(s: string, n: number): string {
  const d = at(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
function h(s: string): string {
  const x = gregorianToHijri(at(s));
  return `${x.year}-${x.month}-${x.day}`;
}
function row(month: 9 | 10, start: string, year = 1448, atIso = '2027-02-06T18:00:00Z'): UserMonthStart {
  return { year, month, start, confirmed: true, at: atIso };
}
/** The civil date of day 1 of a Hijri month, by search. */
function firstDay(year: number, month: number, from = '2026-06-01', span = 1200): string | null {
  let d = from;
  for (let i = 0; i < span; i++) {
    const x = gregorianToHijri(at(d));
    if (x.year === year && x.month === month && x.day === 1) return d;
    d = plus(d, 1);
  }
  return null;
}
/**
 * The months an answer can move: Jumada al-Akhira to Dhul-Qa'da 1448.
 *
 * Continuity is checked here and not across whole years because the
 * arithmetic calendar, with no answers at all, already skips a day and
 * repeats one in every Dhul-Hijjah (`tabularFromJd` counts leap years one
 * year off from `hijriMonthLength`) — a fault of its own, reported in
 * docs/ramadan-excused-progress.md, which this file must not paper over or
 * be failed by. Outside the window, the far-before and far-after checks
 * hold the dates to what they were.
 */
const WINDOW_FROM = '2026-11-15';
const WINDOW_DAYS = 160;

/** Every civil day from `from` for `days` days moves the Hijri date by one. */
function expectContinuous(from: string, days: number): void {
  let prev = gregorianToHijri(at(from));
  let d = from;
  for (let i = 0; i < days; i++) {
    d = plus(d, 1);
    const cur = gregorianToHijri(at(d));
    const sameMonth = cur.year === prev.year && cur.month === prev.month;
    if (sameMonth) {
      expect([d, cur.day]).toEqual([d, prev.day + 1]);
    } else {
      // A month ends on its 29th or 30th and the next begins on the 1st.
      expect([d, prev.day >= 29 && prev.day <= 30]).toEqual([d, true]);
      expect([d, cur.day]).toEqual([d, 1]);
      const nextMonth = prev.month === 12 ? 1 : prev.month + 1;
      const nextYear = prev.month === 12 ? prev.year + 1 : prev.year;
      expect([d, cur.year, cur.month]).toEqual([d, nextYear, nextMonth]);
    }
    prev = cur;
  }
}

afterEach(() => {
  setHijriUserMonthStarts([]);
  setHijriCalendar('tabular', 0);
});

describe('with no answers, nothing moves', () => {
  test.each(CALENDARS)('%s: every day of 1446–1450 is what it was', id => {
    setHijriCalendar(id, 0);
    const before: string[] = [];
    let d = '2024-07-01';
    for (let i = 0; i < 1800; i++, d = plus(d, 1)) before.push(h(d));
    // Answer, then take the answer back: the conversion must be what it was.
    setHijriUserMonthStarts([row(9, plus(firstDay(1448, 9)!, 1))]);
    setHijriUserMonthStarts([]);
    d = '2024-07-01';
    for (let i = 0; i < 1800; i++, d = plus(d, 1)) expect([d, h(d)]).toEqual([d, before[i]]);
  });

  test('the arithmetic calendar with no answers is the arithmetic calendar', () => {
    let d = '2024-07-01';
    for (let i = 0; i < 1800; i++, d = plus(d, 1)) {
      expect(gregorianToHijri(at(d))).toEqual(tabularGregorianToHijri(at(d)));
    }
  });
});

describe('an answer moves the month, and only as far as it must', () => {
  test.each(CALENDARS.flatMap(id => [-1, 1, 2].map(shift => [id, shift] as const)))(
    '%s: Ramadan 1448 %i day(s) from the calendar',
    (id, shift) => {
      setHijriCalendar(id, 0);
      const R = firstDay(1448, 9)!;
      const farBefore = h('2026-01-01');
      const farAfter = h('2029-01-01');
      const start = plus(R, shift);
      setHijriUserMonthStarts([row(9, start)]);
      expect(h(start)).toBe('1448-9-1');
      const eve = gregorianToHijri(at(plus(start, -1)));
      expect([eve.year, eve.month]).toEqual([1448, 8]);
      expect([29, 30]).toContain(eve.day);
      expectContinuous(WINDOW_FROM, WINDOW_DAYS);
      // The table's edges hold it to the calendar beyond them.
      expect(h('2026-01-01')).toBe(farBefore);
      expect(h('2029-01-01')).toBe(farAfter);
    },
  );

  test.each(CALENDARS)('%s: three days off is not an announcement, and is ignored', id => {
    setHijriCalendar(id, 0);
    const R = firstDay(1448, 9)!;
    for (const shift of [3, -3]) {
      setHijriUserMonthStarts([row(9, plus(R, shift))]);
      expect(firstDay(1448, 9)).toBe(R);
    }
  });

  test.each(CALENDARS.flatMap(id => [29, 30].map(len => [id, len] as const)))(
    '%s: Ramadan and Shawwal together give a %i-day month',
    (id, len) => {
      setHijriCalendar(id, 0);
      const R = firstDay(1448, 9)!;
      setHijriUserMonthStarts([row(9, R), row(10, plus(R, len))]);
      expect(h(R)).toBe('1448-9-1');
      expect(h(plus(R, len - 1))).toBe(`1448-9-${len}`);
      expect(h(plus(R, len))).toBe('1448-10-1');
      expectContinuous(WINDOW_FROM, WINDOW_DAYS);
    },
  );

  test.each(CALENDARS)('%s: a Shawwal that would make the confirmed Ramadan 28 or 31 days is refused', id => {
    setHijriCalendar(id, 0);
    const R = firstDay(1448, 9)!;
    for (const len of [28, 31]) {
      setHijriUserMonthStarts([row(9, R), row(10, plus(R, len))]);
      expect(h(R)).toBe('1448-9-1');
      const S = firstDay(1448, 10)!;
      expect(S).not.toBe(plus(R, len));
      expect([29, 30]).toContain(Math.round((at(S).getTime() - at(R).getTime()) / 86_400_000));
    }
  });

  test('a Ramadan a day before the arithmetic calendar moves Sha’ban with it', () => {
    // Sha'ban is always 29 days in the arithmetic calendar, so the answer
    // only stands if Sha'ban begins a day earlier too.
    const R = firstDay(1448, 9)!;
    const shaban = firstDay(1448, 8)!;
    setHijriUserMonthStarts([row(9, plus(R, -1))]);
    expect(h(plus(R, -1))).toBe('1448-9-1');
    expect(firstDay(1448, 8)).toBe(plus(shaban, -1));
    expectContinuous(WINDOW_FROM, WINDOW_DAYS);
  });
});

describe('the adjustment', () => {
  test.each(CALENDARS.flatMap(id => [-2, -1, 0, 1, 2].map(a => [id, a] as const)))(
    '%s, adjusted %i: a confirmed civil date is day 1',
    (id, adjust) => {
      setHijriCalendar(id, adjust);
      const shown = firstDay(1448, 9)!;
      for (const shift of [-1, 0, 1]) {
        setHijriUserMonthStarts([row(9, plus(shown, shift))]);
        expect([adjust, shift, h(plus(shown, shift))]).toEqual([adjust, shift, '1448-9-1']);
      }
    },
  );

  test('moving the adjustment later does not move a confirmed month', () => {
    const R = firstDay(1448, 9)!;
    setHijriUserMonthStarts([row(9, R)]);
    for (const adjust of [-2, -1, 1, 2]) {
      setHijriCalendar('tabular', adjust);
      expect(h(R)).toBe('1448-9-1');
    }
  });
});

describe('module state', () => {
  test('an equal list changes nothing; a change wakes the readers', () => {
    const v0 = hijriCalendarVersion();
    setHijriUserMonthStarts([]);
    expect(hijriCalendarVersion()).toBe(v0);
    setHijriUserMonthStarts([row(9, '2027-02-08')]);
    const v1 = hijriCalendarVersion();
    expect(v1).toBeGreaterThan(v0);
    setHijriUserMonthStarts([row(9, '2027-02-08')]);
    expect(hijriCalendarVersion()).toBe(v1);
    setHijriUserMonthStarts([{ ...row(9, '2027-02-08'), confirmed: false }]);
    expect(hijriCalendarVersion()).toBeGreaterThan(v1);
  });
});

describe('coercion', () => {
  test('bad rows, other months and old years are dropped; one row per month', () => {
    const list = coerceUserMonthStarts(
      [
        row(9, '2027-02-08'),
        { ...row(9, '2027-02-09'), at: '2027-02-07T18:00:00Z' },
        { year: 1448, month: 8, start: '2027-01-09', confirmed: true, at: '2027-01-08T18:00:00Z' },
        { year: 1448, month: 10, start: '2027-02-30', confirmed: true, at: '2027-03-08T18:00:00Z' },
        { year: 1448, month: 10, start: '2027-03-09', confirmed: true, at: 'yesterday' },
        { year: 'x', month: 9, start: '2027-02-08', at: '2027-02-06T18:00:00Z' },
        row(9, '2021-04-13', 1442),
        row(9, '2023-03-23', 1444),
        null,
        'row',
      ],
      1448,
    );
    expect(list).toEqual([row(9, '2023-03-23', 1444), { ...row(9, '2027-02-09'), at: '2027-02-07T18:00:00Z' }]);
    expect(coerceUserMonthStarts('nope')).toEqual([]);
    expect(coerceUserMonthStarts([{ ...row(9, '2027-02-08'), confirmed: 'yes' }])[0].confirmed).toBe(false);
  });

  test('withUserMonthStart replaces the month it names and keeps the others', () => {
    const a = [row(9, '2027-02-08'), row(10, '2027-03-10')];
    expect(withUserMonthStart(a, row(9, '2027-02-09'))).toEqual([row(9, '2027-02-09'), row(10, '2027-03-10')]);
  });
});

describe('sync', () => {
  const phone = [row(9, '2027-02-08', 1448, '2027-02-07T18:30:00Z')];
  const mac = [
    row(9, '2027-02-09', 1448, '2027-02-06T18:30:00Z'),
    row(10, '2027-03-10', 1448, '2027-03-08T19:00:00Z'),
  ];
  const tablet = [row(9, '2027-02-07', 1448, '2027-02-07T18:30:00Z')];

  test('the newer answer wins, in either order; twice changes nothing; three devices agree', () => {
    const ab = mergeUserMonthStarts(phone, mac);
    expect(ab).toEqual([phone[0], mac[1]]);
    expect(mergeUserMonthStarts(mac, phone)).toEqual(ab);
    expect(mergeUserMonthStarts(ab, ab)).toEqual(ab);
    expect(mergeUserMonthStarts(mergeUserMonthStarts(phone, mac), tablet)).toEqual(
      mergeUserMonthStarts(phone, mergeUserMonthStarts(mac, tablet)),
    );
    // Equal times: the same row wins on both devices.
    expect(mergeUserMonthStarts(phone, tablet)).toEqual(mergeUserMonthStarts(tablet, phone));
  });

  test('settings merge takes the newer answer, not whichever device was read second', () => {
    const opts = { localLocation: {}, withLocation: false };
    const out = mergeSettings({ hijriUserMonthStarts: phone }, { hijriUserMonthStarts: mac }, opts);
    expect(out.hijriUserMonthStarts).toEqual([phone[0], mac[1]]);
    const back = mergeSettings({ hijriUserMonthStarts: mac }, { hijriUserMonthStarts: phone }, opts);
    expect(back.hijriUserMonthStarts).toEqual(out.hijriUserMonthStarts);
    // A peer from before this field leaves the answers alone.
    expect(mergeSettings({ hijriUserMonthStarts: phone }, { theme: 'dark' }, opts).hijriUserMonthStarts).toEqual(phone);
    // And none appears where neither side had one.
    expect('hijriUserMonthStarts' in mergeSettings({ theme: 'dark' }, { theme: 'light' }, opts)).toBe(false);
  });
});
