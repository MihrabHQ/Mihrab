/**
 * The Eid screen's "Your Ramadan": counts of what was logged in that month
 * and nothing else — and the screen's shape for someone who logged and
 * someone who did not.
 */
import * as fs from 'fs';
import * as path from 'path';
import { ramadanEffort } from '../src/ramadan/eid';
import type { RamadanYear } from '../src/ramadan/ramadanYear';
import type { FastEntry } from '../src/fasting/fasting';
import type { JournalEntry, JournalPrayer, JournalStatus } from '../src/journal/journal';
import { EMPTY_DAY, type SunnahLog } from '../src/journal/sunnah';
import { findDua } from '../src/duas/duas';

const YEAR: RamadanYear = {
  hijriYear: 1448,
  start: '2027-02-07',
  startConfirmed: true,
  end: '2027-03-08',
  endConfirmed: true,
  length: 29,
};
const fast = (date: string, over: Partial<FastEntry> = {}): FastEntry =>
  ({ date, type: 'ramadan', completed: true, loggedAt: 'x', ...over }) as FastEntry;
const prayer = (date: string, p: JournalPrayer, status: JournalStatus): JournalEntry => ({
  date,
  prayer: p,
  status,
  loggedAt: 'x',
});
const NONE = { fasts: [], journal: [], sunnah: {} as SunnahLog };

describe('ramadanEffort', () => {
  test('nothing logged: nothing to say', () => {
    expect(ramadanEffort(NONE, YEAR)).toEqual({ fasted: 0, prayed: 0, onTime: 0, qiyamNights: 0, logged: false });
  });

  test('counts the month only: the eve, Eid and other months are outside it', () => {
    const e = ramadanEffort(
      {
        fasts: [fast('2027-02-06'), fast('2027-02-07'), fast('2027-03-07'), fast('2027-03-08')],
        journal: [
          prayer('2027-02-06', 'Isha', 'on-time'),
          prayer('2027-02-07', 'Fajr', 'on-time'),
          prayer('2027-03-07', 'Isha', 'late'),
          prayer('2027-03-08', 'Fajr', 'on-time'),
        ],
        sunnah: {
          '2027-02-06': { ...EMPTY_DAY, qiyam: 2 },
          '2027-02-20': { ...EMPTY_DAY, qiyam: 8 },
          '2027-03-08': { ...EMPTY_DAY, qiyam: 2 },
        },
      },
      YEAR,
    );
    expect(e).toEqual({ fasted: 2, prayed: 2, onTime: 1, qiyamNights: 1, logged: true });
  });

  test('prayed is what was prayed: on time, late or made up — not missed, not cleared', () => {
    const e = ramadanEffort(
      {
        ...NONE,
        journal: [
          prayer('2027-02-10', 'Fajr', 'on-time'),
          prayer('2027-02-10', 'Dhuhr', 'late'),
          prayer('2027-02-10', 'Asr', 'qadha'),
          prayer('2027-02-10', 'Maghrib', 'missed'),
          prayer('2027-02-10', 'Isha', 'cleared'),
        ],
      },
      YEAR,
    );
    expect([e.prayed, e.onTime, e.logged]).toEqual([3, 1, true]);
  });

  test('a fast is one recorded kept: not a day marked not fasted, a make-up or a deleted one', () => {
    const e = ramadanEffort(
      {
        ...NONE,
        fasts: [
          fast('2027-02-10'),
          fast('2027-02-11', { completed: false }),
          fast('2027-02-12', { type: 'qadha' }),
          fast('2027-02-13', { cleared: true } as Partial<FastEntry>),
        ],
      },
      YEAR,
    );
    expect(e.fasted).toBe(1);
  });

  test('only missed prayers logged: not a month to recite back', () => {
    const e = ramadanEffort({ ...NONE, journal: [prayer('2027-02-10', 'Fajr', 'missed')] }, YEAR);
    expect(e.logged).toBe(false);
  });

  test('Qiyam alone does not make the block appear (fasts and prayers do)', () => {
    const e = ramadanEffort({ ...NONE, sunnah: { '2027-02-20': { ...EMPTY_DAY, qiyam: 2 } } }, YEAR);
    expect([e.qiyamNights, e.logged]).toEqual([1, false]);
  });

  test('a month whose end is not known yet counts to the end of what there is', () => {
    const e = ramadanEffort({ ...NONE, fasts: [fast('2027-03-08')] }, { ...YEAR, end: null, length: null });
    expect(e.fasted).toBe(1);
  });
});

describe('the Eid screen', () => {
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'ramadan', 'EidScreen.tsx'), 'utf8');

  test('the personal block is only for someone who logged, and only lines with something on them', () => {
    expect(SRC).toMatch(/const personal = store\.hydrated && effort\.logged;/);
    expect(SRC).toMatch(/\{personal \? \(/);
    expect(SRC).toMatch(/\.filter\(\(\[, n\]\) => n > 0\)/);
  });

  test('no totals, nothing missed, no balance', () => {
    expect(SRC).not.toMatch(/ramadanCounts|owed|missed|toMakeUp|summaryLine/);
  });

  test('the greeting is the Duas page’s own entry, and the door opens its Eid category', () => {
    expect(SRC).toMatch(/findDua\('eid_taqabbal'\)/);
    expect(findDua('eid_taqabbal')?.source).toBeTruthy();
    expect(SRC).toMatch(/navigate\('DhikrTab', \{\s*view: 'duas',\s*category: 'eid',/);
  });

  test('everyone gets the message and the door, logged or not', () => {
    const personalAt = SRC.indexOf('{personal ? (');
    expect(SRC.indexOf("'ramadan.eidMessage'")).toBeLessThan(personalAt);
    expect(SRC.indexOf('onPress={openDuas}')).toBeGreaterThan(personalAt);
    expect(SRC.slice(0, personalAt)).not.toMatch(/effort\.logged \?/);
  });

  test('its strings are in every language, and Russian says намаз', () => {
    const dir = path.join(__dirname, '..', 'src', 'i18n', 'locales');
    const keys = ['eidGreetingMeaning', 'eidMessage', 'eidYours', 'eidRowFasted', 'eidRowPrayers', 'eidRowOnTime', 'eidRowQiyam', 'eidAccept', 'eidWhatToSay'];
    for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
      const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).ramadan;
      for (const k of keys) expect([f, k, typeof r[k] === 'string' && r[k].length > 0]).toEqual([f, k, true]);
    }
    const ru = JSON.parse(fs.readFileSync(path.join(dir, 'ru.json'), 'utf8')).ramadan;
    expect(ru.eidRowPrayers + ru.eidRowOnTime).toMatch(/намаз/);
    expect(keys.map(k => ru[k]).join(' ')).not.toMatch(/молитв/);
  });
});
