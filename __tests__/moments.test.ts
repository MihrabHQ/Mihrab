/**
 * What is said when something is logged (`src/moments/`): the right words for
 * what was logged, nothing for what was taken back, and never a reward its
 * hadith does not promise.
 */
import { DUAS } from '../src/duas/duas';
import en from '../src/i18n/locales/en.json';
import { _resetIslamicDay, setSunsetToday } from '../src/hijri/islamicDay';
import { upsertEntry, setCongregation, type JournalPrayer } from '../src/journal/journal';
import { setSunnah } from '../src/journal/sunnah';
import { markFasted } from '../src/fasting/fasting';
import { changeOf, fastDayOf, pulsesOf, type Practice } from '../src/moments/announce';
import { cardsOf, leastRecent, MOMENT_DUAS, momentFor, NOTHING_LOGGED, type LogChange, type LogState } from '../src/moments/moments';
import {
  _resetMoments,
  closeMoment,
  companionOf,
  leaveMoment,
  openMoment,
  showMoment,
  shownMoment,
  turnMoment,
} from '../src/moments/momentStore';
import { duaSourceLink, hadithLink } from '../src/duas/duaSource';
import { REWARDS } from '../src/moments/rewards';
import { nextOf } from '../src/screens/home/useLogMore';

const change = (prayer: JournalPrayer | null, after: Partial<LogState>, rest: Partial<LogChange> = {}): LogChange => ({
  prayer,
  before: NOTHING_LOGGED,
  after: { ...NOTHING_LOGGED, ...after },
  friday: false,
  ishaBeforeInCongregation: false,
  breakingFast: false,
  fastDay: null,
  ...rest,
});

describe('momentFor', () => {
  it('leads with a dua for the prayer alone', () => {
    const m = momentFor(change('Dhuhr', { fard: 'on-time' }))!;
    expect(m.tone).toBe('dua');
    expect(cardsOf(m, {})[0]!.kind).toBe('dua');
    expect(m.logged).toEqual(['Dhuhr']);
  });

  it('leads with the reward once its sunnah is logged, however little', () => {
    const m = momentFor(change('Dhuhr', { fard: 'on-time', sunnah: 1 }))!;
    expect(m.tone).toBe('reward');
    expect(cardsOf(m, {})[0]).toEqual({ kind: 'reward', id: 'dhuhrSunnah' });
  });

  it('uses the reward that is about that very act', () => {
    const first = (c: LogChange) => cardsOf(momentFor(c)!, {})[0]!.id;
    expect(first(change('Fajr', { sunnah: 1 }))).toBe('fajrSunnah');
    expect(first(change('Fajr', { duha: true }))).toBe('duhaJoints');
    expect(first(change('Isha', { witr: true }))).toBe('witrLoved');
    expect(first(change('Isha', { qiyam: 1 }))).toBe('nightBest');
  });

  it('promises half the night and the whole night only for the congregation', () => {
    const all = (c: LogChange) => momentFor(c)!.rewards;
    const alone = all(change('Isha', { fard: 'on-time', sunnah: 1, witr: true, qiyam: 2 }));
    expect(alone).not.toContain('halfNight');
    expect(alone).not.toContain('wholeNight');
    expect(all(change('Fajr', { fard: 'on-time', sunnah: 1 }, { ishaBeforeInCongregation: true }))).not.toContain('wholeNight');
    expect(all(change('Isha', { fard: 'on-time', congregation: true }))[0]).toBe('halfNight');
    // Fajr after an Isha that was in congregation too is the whole night, whatever was shown before.
    const earned = momentFor(change('Fajr', { fard: 'on-time', congregation: true }, { ishaBeforeInCongregation: true }))!;
    expect(cardsOf(earned, { 'reward:wholeNight': 99 })[0]!.id).toBe('wholeNight');
  });

  it('does not celebrate a prayer missed or late', () => {
    const missed = momentFor(change('Asr', { fard: 'missed' }))!;
    expect(missed.tone).toBe('quiet');
    expect(missed.rewards).toEqual([]);
    const late = momentFor(change('Asr', { fard: 'late' }))!;
    expect(late.tone).toBe('dua');
    expect(late.rewards).not.toContain('onTime');
    expect(late.duas[0]).toMatch(/forgiveness|wronged/);
  });

  it('says nothing when something is taken back', () => {
    const before = { ...NOTHING_LOGGED, fard: 'on-time' as const, sunnah: 2 };
    expect(momentFor({ ...change('Dhuhr', {}), before })).toBeNull();
    expect(momentFor({ ...change('Dhuhr', { fard: 'on-time', sunnah: 1 }), before })).toBeNull();
  });

  it('gives a day its own reward for a voluntary fast, and not for one made up', () => {
    expect(momentFor(change(null, { fast: 'voluntary' }, { fastDay: 'arafah' }))!.rewards[0]).toBe('arafah');
    expect(momentFor(change(null, { fast: 'qadha' }, { fastDay: 'arafah' }))!.rewards).not.toContain('arafah');
    const broken = momentFor(change(null, { fast: 'ramadan' }, { breakingFast: true }))!;
    expect(broken.tone).toBe('dua');
    expect(cardsOf(broken, {})[0]!.id).toBe('fasting_breaking');
    expect(cardsOf(broken, { 'dua:fasting_breaking': 2, 'dua:fasting_mercy': 1 })[0]!.id).toBe('fasting_mercy');
  });

  it('has words for every card it can show', () => {
    const words = en.moments.reward as Record<string, string>;
    expect(Object.keys(words).sort()).toEqual(Object.keys(REWARDS).sort());
    for (const id of MOMENT_DUAS) expect(DUAS.some(d => d.id === id)).toBe(true);
  });

  it('uses every reward somewhere', () => {
    const states: Partial<LogState>[] = [
      { fard: 'on-time' }, { fard: 'qadha' }, { fard: 'on-time', congregation: true }, { sunnah: 1 }, { duha: true },
      { witr: true }, { qiyam: 1 }, { fast: 'voluntary' }, { fast: 'ramadan' }, { sunnah: 1, complete: true },
    ];
    const used = new Set<string>();
    for (const p of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const) {
      for (const s of states) {
        for (const fastDay of [null, 'arafah', 'ashura', 'shawwal', 'white', 'mondayThursday', 'muharram'] as const) {
          momentFor(change(p, s, { friday: true, fastDay }))?.rewards.forEach(r => used.add(r));
        }
      }
    }
    expect([...used].sort()).toEqual(Object.keys(REWARDS).sort());
  });
});

describe('the turns', () => {
  it('shows the one shown longest ago first', () => {
    expect(leastRecent('dua', ['a', 'b', 'c'], { 'dua:a': 5, 'dua:c': 2 })).toEqual(['b', 'c', 'a']);
  });
});

describe('the notice', () => {
  const settle = () => new Promise(r => setTimeout(r, 0));
  beforeEach(() => _resetMoments());

  it('brings another dua for the same prayer each time', async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 12; i++) {
      showMoment(change('Dhuhr', { fard: 'on-time' }));
      await settle();
      ids.add(shownMoment()!.cards[0]!.id);
    }
    expect(ids.size).toBe(12);
  });

  it('opens on the reward with a dua under it, turns, and comes round', async () => {
    showMoment(change('Dhuhr', { fard: 'on-time', sunnah: 1 }));
    await settle();
    openMoment();
    expect(companionOf(shownMoment()!)!.kind).toBe('dua');
    turnMoment();
    expect(shownMoment()!.at).toBe(2);
    for (let i = 3; i < shownMoment()!.cards.length; i++) turnMoment();
    turnMoment();
    expect(shownMoment()!.at).toBe(0);
  });

  it('tells of the long press three times, and never of a prayer that has no sunnah', async () => {
    const tips: boolean[] = [];
    for (const p of ['Asr', 'Dhuhr', 'Maghrib', 'Isha', 'Fajr'] as const) {
      showMoment(change(p, { fard: 'on-time' }));
      await settle();
      openMoment();
      tips.push(shownMoment()!.tip);
    }
    expect(tips).toEqual([false, true, true, true, false]);
  });

  it('is left behind when it is open and the page is not', async () => {
    showMoment(change('Dhuhr', { fard: 'on-time' }));
    await settle();
    leaveMoment();
    expect(shownMoment()).not.toBeNull();
    openMoment();
    leaveMoment();
    expect(shownMoment()).toBeNull();
  });

  it('goes when what it was about is taken back', async () => {
    showMoment(change('Dhuhr', { fard: 'on-time' }));
    await settle();
    showMoment({ ...change('Dhuhr', {}), before: { ...NOTHING_LOGGED, fard: 'on-time' } });
    expect(shownMoment()).toBeNull();
    closeMoment();
  });
});

describe('from the record', () => {
  const empty: Practice = { journal: [], sunnah: {}, fasts: [] };
  const date = '2027-01-01'; // a Friday

  it('reads what was added, and whose day it is', () => {
    const journal = setCongregation(upsertEntry([], date, 'Dhuhr', 'on-time'), date, 'Dhuhr', true);
    const c = changeOf(empty, { ...empty, journal, sunnah: setSunnah({}, date, { dhuhr: 1 }) }, date, 'Dhuhr');
    expect(c.friday).toBe(true);
    expect(momentFor(c)!.rewards).toContain('friday');
    expect(pulsesOf(c, date)).toEqual([`${date}|Dhuhr`, `${date}|Dhuhr|sunnah`, `${date}|Dhuhr|congregation`]);
  });

  it('knows the Isha of the evening before', () => {
    const eve = '2026-12-31';
    const isha = setCongregation(upsertEntry([], eve, 'Isha', 'on-time'), eve, 'Isha', true);
    const fajr = setCongregation(upsertEntry(isha, date, 'Fajr', 'on-time'), date, 'Fajr', true);
    expect(momentFor(changeOf({ ...empty, journal: isha }, { ...empty, journal: fajr }, date, 'Fajr'))!.earned).toBe('wholeNight');
  });

  it('answers no check for a prayer missed', () => {
    const c = changeOf(empty, { ...empty, journal: upsertEntry([], date, 'Asr', 'missed') }, date, 'Asr');
    expect(pulsesOf(c, date)).toEqual([]);
  });

  it('knows that the fast is being broken from Maghrib on, today only', () => {
    setSunsetToday(new Date(2027, 0, 1, 15));
    const p = { ...empty, fasts: markFasted([], date, 'voluntary') };
    const at = (h: number, d = 1) => changeOf(empty, p, date, null, new Date(2027, 0, d, h)).breakingFast;
    expect([at(14), at(16), at(16, 2)]).toEqual([false, true, false]);
    _resetIslamicDay();
  });

  it('reads a fast', () => {
    const c = changeOf(empty, { ...empty, fasts: markFasted([], date, 'voluntary') }, date, null);
    expect(pulsesOf(c, date)).toEqual([`${date}|fast`]);
    expect(fastDayOf(new Date(2026, 11, 28, 12))).toBe('mondayThursday');
  });
});

describe('the one button of the long press', () => {
  const at = (state: Partial<LogState>, rest = {}) =>
    nextOf({ state: { ...NOTHING_LOGGED, ...state }, phase: 'in-window', sunnahOf: 2, duha: false, night: false, ...rest });
  it('covers each of the four ways a prayer can stand', () => {
    expect(at({})).toEqual(['prayer', 'sunnah']);
    expect(at({ fard: 'on-time' })).toEqual(['sunnah']);
    expect(at({ sunnah: 2 })).toEqual(['prayer']);
    expect(at({ fard: 'on-time', sunnah: 2 })).toEqual([]);
  });
  it('is about Duha after Ishraq, and Witr after Isha', () => {
    expect(at({}, { duha: true, phase: 'passed' })).toEqual(['duha']);
    expect(at({ fard: 'on-time', sunnah: 2 }, { night: true })).toEqual(['witr']);
  });
  it('does not guess how a prayer whose time has passed was prayed', () => {
    expect(at({}, { phase: 'passed' })).toEqual([]);
  });
});

describe('a reward for four rak\u2019ahs', () => {
  it('is headed as one: the app does not know whether two or four were prayed', () => {
    const four = Object.entries(REWARDS).filter(([, r]) => 'four' in r).map(([id]) => id);
    expect(four.sort()).toEqual(['dhuhrGates', 'dhuhrSunnah']);
  });
});

describe('the source on a card', () => {
  it('opens the hadith for every reward, by the book it cites', () => {
    for (const [id, r] of Object.entries(REWARDS)) {
      const link = hadithLink(r.hadith, r.source);
      expect([id, link.kind === 'hadith' && link.cited !== '']).toEqual([id, true]);
    }
  });

  it('opens it for the duas too, but for those whose hadith the app does not serve', () => {
    const without = MOMENT_DUAS.filter(id => !duaSourceLink(DUAS.find(d => d.id === id)!));
    expect(without.sort()).toEqual(['afterPrayer_fire_seven', 'afterPrayer_set_right', 'fasting_mercy', 'morning_05_ilm_nafi']);
  });
});
