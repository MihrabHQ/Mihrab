/**
 * An unanswered "Eid, or the 30th day?" follows the date the authority
 * printed, unconfirmed (22 December 2026; docs/ramadan-excused-plan.md
 * D19) — and only that: a date that is a rule's prediction still leaves
 * the day open.
 *
 * On real dates: Umm al-Qura printed Ramadan 1447 as 30 days (18 February
 * to 19 March 2026) and Ramadan 1448 as 29 (8 February to 8 March 2027).
 * Morocco's ministry prints nothing ahead: its Ramadan 1448 is predicted.
 */
import i18n from '../src/i18n';
import {
  authorityMonthStart,
  setHijriCalendar,
  setHijriFeed,
  setHijriUserMonthStarts,
} from '../src/hijri/calendar';
import { hijriFeed, parseHijriFeed } from '../src/hijri/feedCalendars';
import { formatHijriLabel } from '../src/hijri/formatHijriLabel';
import { gregorianToHijri } from '../src/hijri/convert';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';
import { dueQuestion, printedLastDay, rowForAnswer } from '../src/ramadan/edgeQuestions';
import { eidScreenDue } from '../src/ramadan/eid';
import { fastCheckMode, voluntaryFastCheckShown } from '../src/ramadan/fastCheck';
import { planRamadanAlerts } from '../src/ramadan/ramadanAlertPlan';
import { civilFirstDayOf, eidIsUndecided, ramadanToday, ramadanYearFor } from '../src/ramadan/ramadanYear';
import type { RamadanOptions } from '../src/ramadan/ramadanSettings';
import { edgeQuestionText, edgeQuestionTitle } from '../src/screens/ramadan/useRamadanQuestion';

const bundled = hijriFeed();
beforeEach(() => {
  setHijriFeed(bundled);
  use('ummalqura');
});
afterAll(() => {
  setHijriFeed(bundled);
  setHijriUserMonthStarts([]);
  setHijriCalendar('tabular', 0);
});

function use(id: string, rows: UserMonthStart[] = [], adjust = 0): RamadanOptions {
  setHijriCalendar(id, adjust);
  setHijriUserMonthStarts(rows);
  return { confirmEdges: true, rows };
}
const at = (ymd: string, hh: number, mm = 0) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm);
};
const stand = (o: RamadanOptions, ymd: string, hh: number, mm = 0) =>
  ramadanToday(at(ymd, hh, mm), { maghrib: at(ymd, 18), fajr: at(ymd, 5) }, o);
const row = (year: number, month: 9 | 10, start: string): UserMonthStart => ({ year, month, start, confirmed: true, at: 'x' });

describe('what the authority itself gave', () => {
  it('its printed months, not a prediction, and not when the date is adjusted', () => {
    expect(authorityMonthStart(1448, 10)).toBe('2027-03-09');
    expect(authorityMonthStart(1450, 10)).toBeNull(); // not printed yet
    use('ummalqura', [], 1);
    expect(authorityMonthStart(1448, 10)).toBeNull();
    use('habous');
    expect(authorityMonthStart(1448, 7)).toBe('2026-12-11'); // announced
    expect(authorityMonthStart(1448, 10)).toBeNull(); // only predicted
  });

  it("the feed's own prediction is still a prediction", () => {
    const raw = require('../src/providers/data/hijriCalendars.json');
    setHijriFeed(
      parseHijriFeed({
        ...raw,
        calendars: { ...raw.calendars, habous: { ...raw.calendars.habous, predicted: [{ year: 1448, month: 10, start: '2027-03-10' }] } },
      })!,
    );
    const o = use('habous');
    expect(civilFirstDayOf(1448, 10)).toBe('2027-03-10');
    expect(authorityMonthStart(1448, 10)).toBeNull();
    expect(stand(o, '2027-03-09', 10).phase).toBe('pending-end');
  });

  it("Muhammadiyah's calendar is printed; the MABIMS prediction and the arithmetic one are not", () => {
    use('khgt');
    expect(authorityMonthStart(1448, 10)).toBe('2027-03-09');
    expect(authorityMonthStart(1448, 10)).toBe(civilFirstDayOf(1448, 10));
    expect(authorityMonthStart(1499, 10)).toBeNull(); // past what it has published
    for (const id of ['mabims', 'tabular']) {
      use(id);
      expect(authorityMonthStart(1448, 10)).toBeNull();
    }
  });
});

describe('nobody answered, and the printed Ramadan is 30 days (1447)', () => {
  it('the evening of the 29th is asked; from the first minute after midnight the day is the 30th, and still asked', () => {
    const o = use('ummalqura');
    expect(stand(o, '2026-03-18', 12)).toMatchObject({ phase: 'in', day: 29, question: null });
    expect(stand(o, '2026-03-18', 20)).toMatchObject({ phase: 'ask-end', day: 29, question: 'end' });
    // before Suhoor, when it has to be known
    for (const [h, m] of [[0, 1], [4, 0], [12, 0], [23, 59]]) {
      expect(stand(o, '2026-03-19', h, m)).toMatchObject({ phase: 'in', day: 30, question: 'end' });
    }
    expect(stand(o, '2026-03-20', 10)).toMatchObject({ phase: 'out', question: null });
  });

  it('the fast is kept: the check is there, the date says the 30th, and its Suhoor and log notices are planned the evening before', () => {
    const o = use('ummalqura');
    expect(fastCheckMode('2026-03-19', '2026-03-19', at('2026-03-19', 12), at('2026-03-19', 18), o)).toBe('before');
    expect(formatHijriLabel(at('2026-03-19', 12), at('2026-03-19', 12))).toBe('30 Ramadan 1447');
    const day = { Fajr: '05:00', Sunrise: '06:20', Dhuhr: '12:20', Asr: '15:45', Maghrib: '18:20', Isha: '19:50', Imsak: '04:50' };
    const kinds = planRamadanAlerts({
      now: at('2026-03-18', 18, 30),
      baseDate: at('2026-03-18', 0),
      week: [day, day, day] as never,
      opts: o,
      switches: { ask: true, fastLog: true, suhoor: true, suhoorLeadMinutes: 45, oddNight: false, makeUp: false, makeUpHour: 9 },
      fastState: () => 'blank',
      owed: 0,
    }).map(a => `${a.kind} ${a.date}`);
    expect(kinds).toContain('suhoor 2026-03-19');
    expect(kinds).toContain('fast-log 2026-03-19');
    expect(kinds).not.toContain('suhoor 2026-03-20'); // Eid
    expect(kinds).toContain('ask-end 2026-03-18');
  });

  it('"today is Eid" still wins', () => {
    const o = use('ummalqura');
    const q = dueQuestion(stand(o, '2026-03-19', 10))!;
    expect(q.moment).toBe('pending');
    const r = rowForAnswer('end-eid-today', q.year, 'x')!;
    expect(r.start).toBe('2026-03-19');
    const answered = use('ummalqura', [r]);
    expect(stand(answered, '2026-03-19', 10)).toMatchObject({ phase: 'eid', question: null });
  });
});

describe('nobody answered, and the printed Ramadan is 29 days (1448)', () => {
  it('the day after the 29th is 1 Shawwal by the calendar: no fast is asked for, the question stays, and nothing greets Eid', () => {
    const o = use('ummalqura');
    expect(stand(o, '2027-03-08', 20)).toMatchObject({ phase: 'ask-end', question: 'end' });
    expect(stand(o, '2027-03-09', 0, 1)).toMatchObject({ phase: 'out', day: null, question: 'end' });
    expect(stand(o, '2027-03-09', 10)).toMatchObject({ phase: 'out', day: null, question: 'end' });
    expect(formatHijriLabel(at('2027-03-09', 12), at('2027-03-09', 12))).toBe('1 Shawwal 1448');
    expect(fastCheckMode('2027-03-09', '2027-03-09', at('2027-03-09', 12), at('2027-03-09', 18), o)).toBeNull();
    // ...nor a voluntary one, on what is Eid by the calendar
    expect(voluntaryFastCheckShown('2027-03-09', '2027-03-09', o, true)).toBe(false);
    expect(ramadanYearFor(1448, '2027-03-09', o)).toMatchObject({ end: '2027-03-09', endConfirmed: false });
    expect(eidScreenDue('2027-03-09', o, {})).toBeNull();
    expect(eidIsUndecided(gregorianToHijri(at('2027-03-09', 12)), '2027-03-09', o)).toBe(true);
    // the day after, the question is over
    expect(stand(o, '2027-03-10', 10)).toMatchObject({ phase: 'out', question: null });
  });

  it('"today is the 30th" gives the fast back, and Eid the next day with its screen', () => {
    use('ummalqura');
    const r = rowForAnswer('end-thirtieth-today', dueQuestion(stand(use('ummalqura'), '2027-03-09', 8))!.year, 'x')!;
    const o = use('ummalqura', [r]);
    expect(stand(o, '2027-03-09', 10)).toMatchObject({ phase: 'in', day: 30, question: null });
    expect(stand(o, '2027-03-10', 10)).toMatchObject({ phase: 'eid' });
    expect(eidScreenDue('2027-03-10', o, {})?.hijriYear).toBe(1448);
  });
});

describe('where the printed date does not decide', () => {
  it('Morocco, before its announcement: the day stays open, as before', () => {
    const o = use('habous');
    const R = civilFirstDayOf(1448, 9)!;
    const [y, m, d] = R.split('-').map(Number);
    const pending = new Date(y, m - 1, d + 29, 12);
    const key = `${pending.getFullYear()}-${String(pending.getMonth() + 1).padStart(2, '0')}-${String(pending.getDate()).padStart(2, '0')}`;
    expect(stand(o, key, 12)).toMatchObject({ phase: 'pending-end', day: null, question: 'end' });
    expect(printedLastDay(dueQuestion(stand(o, key, 12))!)).toBeNull();
  });

  it('a Ramadan the reader began a day later leaves no room for the printed Shawwal: open again', () => {
    // printed 8 February to 8 March; begun on the 9th, 9 March is day 29
    const o = use('ummalqura', [row(1448, 9, '2027-02-09')]);
    expect(stand(o, '2027-03-09', 12)).toMatchObject({ phase: 'in', day: 29 });
    expect(stand(o, '2027-03-10', 12)).toMatchObject({ phase: 'pending-end', question: 'end' });
  });

  it('a date adjusted by hand: open', () => {
    const o = use('ummalqura', [], 1);
    expect(stand(o, '2027-03-08', 12)).toMatchObject({ phase: 'pending-end' });
  });

  it('the app not asking at all is as it was: the calendar, confirmed', () => {
    const o = { ...use('ummalqura'), confirmEdges: false };
    expect(stand(o, '2027-03-09', 10)).toMatchObject({ phase: 'eid', question: null });
  });
});

describe('a widget written the evening before, and not touched since', () => {
  const { buildHijriBlock } = require('../src/widget/widgetBlocks');
  const { hijriLabelForDateKey } = require('../src/notifications/liveActivity');
  const { setHijriDateFromMaghrib } = require('../src/hijri/hijriDayStart');
  afterEach(() => {
    jest.useRealTimers();
    setHijriDateFromMaghrib(false);
  });
  const evening = (ymd: string) => jest.useFakeTimers().setSystemTime(at(ymd, 20, 30));

  it('says of the next day what the app will say on it: the printed date', () => {
    evening('2027-03-08');
    use('ummalqura');
    expect(buildHijriBlock(at('2027-03-09', 12)).label).toBe('1 Shawwal 1448');
    expect(hijriLabelForDateKey('2027-03-09')).toBe('1 Shawwal 1448');
    expect(buildHijriBlock(at('2027-03-08', 12)).label).toBe('29 Ramadan 1448');
    // while the app itself, that evening, still names the day both ways
    expect(formatHijriLabel(at('2027-03-09', 12))).toBe('30 Ramadan 1448 or 1 Shawwal 1448');
    evening('2026-03-18');
    expect(buildHijriBlock(at('2026-03-19', 12)).label).toBe('30 Ramadan 1447');
  });

  it('names the day both ways where the date is only predicted', () => {
    use('habous');
    const [y, m, d] = civilFirstDayOf(1448, 9)!.split('-').map(Number);
    jest.useFakeTimers().setSystemTime(new Date(y, m - 1, d + 28, 20, 30));
    expect(buildHijriBlock(new Date(y, m - 1, d + 29, 12)).label).toBe('30 Ramadan 1448 or 1 Shawwal 1448');
  });

  it('and where the date changes at Maghrib: the label is read that evening too', () => {
    evening('2027-03-08');
    use('ummalqura');
    setHijriDateFromMaghrib(true);
    expect(buildHijriBlock(at('2027-03-09', 12)).label).toBe('30 Ramadan 1448 or 1 Shawwal 1448');
  });
});

describe('the question says whose date it is, and that it is not confirmed', () => {
  const t = i18n.t.bind(i18n) as never;
  it('the evening before, and on the day', async () => {
    await i18n.changeLanguage('en');
    const o = use('ummalqura');
    const eve = dueQuestion(stand(o, '2027-03-08', 20))!;
    expect(edgeQuestionTitle(eve, t)).toBe('Eid, or the 30th day?');
    expect(edgeQuestionText(eve, t, 'en').body).toBe(
      'Today was the 29th of Ramadan. By the calendar (Saudi Arabia — Umm al-Qura), tomorrow is 1 Shawwal 1448. What was announced where you live? If you do not answer, the app follows the calendar.',
    );
    const day = dueQuestion(stand(o, '2027-03-09', 9))!;
    expect(edgeQuestionTitle(day, t)).toBe('1 Shawwal 1448 by the calendar, not confirmed');
    expect(edgeQuestionText(day, t, 'en').body).toMatch(/^By the calendar \(Saudi Arabia — Umm al-Qura\), today is 1 Shawwal 1448\./);
    const thirtieth = dueQuestion(stand(use('ummalqura'), '2026-03-19', 9))!;
    expect(edgeQuestionTitle(thirtieth, t)).toBe('30 Ramadan 1447 by the calendar, not confirmed');
  });

  it('in every language, with both dates and the calendar filled in', async () => {
    for (const lang of ['sv', 'ar', 'bn', 'ur', 'hi', 'fr', 'es', 'de', 'tr', 'id', 'ru', 'zh', 'en']) {
      await i18n.changeLanguage(lang);
      const o = use('ummalqura');
      for (const [d, h] of [['2027-03-08', 20], ['2027-03-09', 9]] as const) {
        const q = dueQuestion(stand(o, d, h))!;
        const said = `${edgeQuestionTitle(q, t)} ${edgeQuestionText(q, t, lang).body}`;
        expect(said).not.toMatch(/\{\{|undefined|ramadan\.ask/);
      }
    }
    await i18n.changeLanguage('en');
  });
});
