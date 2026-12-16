/**
 * The hadith of the day (`src/hadith/daily.ts`): one a day, the same for
 * everyone on that day, from the picked list: hadith al-Bukhārī or Muslim
 * reports, graded ṣaḥīḥ, that fit a card (D43).
 */
jest.mock('../src/hadith/packs', () => ({
  loadPack: jest.fn(async () => null),
  packStatus: jest.fn(() => ({ state: 'absent' })),
  packsRevision: () => 0,
  readyPackKeys: () => [],
}));

import fs from 'fs';
import path from 'path';
import { AGREED_IDS } from '../src/hadith/catalog';
import { cycleOrder, DAILY_AREAS, DAILY_IDS, dailyHadithId, dailyIndex, dayNumber } from '../src/hadith/daily';

describe('the hadith of the day', () => {
  it('is one of the picked hadith', () => {
    for (let d = 0; d < 400; d++) {
      const id = dailyHadithId(new Date(2026, 10, 26 + d));
      expect(id).toMatch(/^h:\d+$/);
      expect(DAILY_IDS).toContain(id!.slice(2));
    }
  });

  it('is the same all day, whatever the hour, and another the next day', () => {
    const morning = dailyHadithId(new Date(2026, 10, 26, 0, 1));
    expect(dailyHadithId(new Date(2026, 10, 26, 23, 59))).toBe(morning);
    expect(dailyHadithId(new Date(2026, 10, 27, 0, 1))).not.toBe(morning);
  });

  it('goes by the calendar day, not by how many hours have passed', () => {
    // A day an hour short and a day an hour long are each one day.
    expect(dayNumber(2026, 3, 30) - dayNumber(2026, 3, 29)).toBe(1);
    expect(dayNumber(2026, 10, 26) - dayNumber(2026, 10, 25)).toBe(1);
    expect(dayNumber(2026, 1, 1)).toBe(0);
    expect(dayNumber(2025, 12, 31)).toBe(-1);
    expect(dayNumber(2028, 3, 1) - dayNumber(2028, 2, 28)).toBe(2);
  });

  const n = DAILY_IDS.length;
  /** The list's positions, day by day, for `cycles` whole cycles from cycle `from`. */
  const days = (from: number, cycles: number) =>
    Array.from({ length: n * cycles }, (_, k) => dailyIndex(from * n + k, n, DAILY_AREAS));

  it('shows every hadith once in each cycle, before any comes twice — cycle after cycle', () => {
    for (const from of [-3, 0, 1, 7, 40]) {
      const seq = days(from, 3);
      for (let c = 0; c < 3; c++) expect(new Set(seq.slice(c * n, (c + 1) * n)).size).toBe(n);
    }
    // And for lists of any length.
    for (const len of [1, 2, 3, 5, 104, 613, 1243]) {
      const seen = new Set(Array.from({ length: len }, (_, d) => dailyIndex(len * 4 + d, len)));
      expect([len, seen.size]).toEqual([len, len]);
    }
  });

  it('is shuffled: another order every cycle, and not the list\'s own order or a fixed step', () => {
    const orders = [0, 1, 2, 3].map(c => cycleOrder(c, n, DAILY_AREAS).join());
    expect(new Set(orders).size).toBe(4);
    const seq = days(0, 1);
    // Not the list walked in its order, nor at a fixed step (it was 11 back, every day).
    const steps = new Set(seq.slice(1).map((p, i) => (p - seq[i] + n) % n));
    expect(steps.size).toBeGreaterThan(n / 3);
    let neighbours = 0;
    for (let k = 1; k < n; k++) if (Math.abs(seq[k] - seq[k - 1]) <= 1) neighbours++;
    expect(neighbours).toBeLessThanOrEqual(6);
  });

  it('is the same for everyone: the same date, the same hadith, however often it is asked', () => {
    const a = days(5, 2);
    cycleOrder(99, n, DAILY_AREAS); // another cycle asked for in between
    expect(days(5, 2)).toEqual(a);
  });

  it('never the same hadith two days running, across the join of two cycles too', () => {
    const seq = days(-2, 12);
    for (let k = 1; k < seq.length; k++) expect(seq[k]).not.toBe(seq[k - 1]);
  });

  it('two days running are not of one subject area, cycle after cycle', () => {
    expect(DAILY_AREAS.length).toBe(n);
    const seq = days(-2, 12);
    const clashes = seq.slice(1).filter((p, i) => DAILY_AREAS[p] === DAILY_AREAS[seq[i]]).length;
    expect(clashes).toBe(0);
  });

  it('works for a day before the first, and says nothing of an empty list', () => {
    expect(dailyIndex(-1, 10)).toBeGreaterThanOrEqual(0);
    expect(dailyIndex(-1, 10)).toBeLessThan(10);
    expect(dailyHadithId(new Date(2026, 0, 1), [])).toBeNull();
    expect(dailyHadithId(new Date(2026, 0, 1), ['7'])).toBe('h:7');
  });
});

describe('on the Hadith tab', () => {
  const screen = fs.readFileSync(path.join(__dirname, '..', 'src/screens/HadithScreen.tsx'), 'utf8');

  it('is at the top of Learn, and opens in the list it is from', () => {
    expect(screen).toMatch(/<View style=\{styles\.stack\}>\s+<DailyHadith navigation=\{navigation\} lang=\{lang\} id=\{dailyId\} \/>/);
    expect(screen).toContain("onPress={() => navigation.push('HadithReader', { id, list: dailyHadithList(id) })}");
  });

  it('shows nothing until the day’s hadith is on the device, and is not offered in a browser', () => {
    expect(screen).toContain('const dailyId = useMemo(() => (AGREED_OFFERED ? dailyHadithId(new Date()) : null), []);');
    expect(screen).toContain('if (!id || !title) return null;');
  });

  it('"Continue reading" stays away while it is the hadith of the day', () => {
    expect(screen).toContain('{resume && resumeTitle && resume.id !== dailyId ? (');
  });
});

describe('the hadith of the day is picked from the card candidates', () => {
  const { DAILY_IDS } = require('../src/hadith/daily') as typeof import('../src/hadith/daily');
  const { candidates, INCLUDE, EXCLUDE } = require('../scripts/hadith/daily-list.js') as {
    candidates: (ids: string[], en: unknown, tree: unknown, longest?: number) => Array<{ id: string }>;
    INCLUDE: string[];
    EXCLUDE: string[];
  };
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

  const draft = JSON.parse(read('scripts/hadith/daily-card-draft.json')) as {
    rule: { include: string[]; exclude: string[] };
    candidates: Array<{ id: string; explanation: boolean }>;
  };
  const draftIds = draft.candidates.map(c => c.id);

  it('comes from its own list, every one a card candidate, none twice', () => {
    expect(DAILY_IDS.length).toBeGreaterThanOrEqual(60);
    for (const id of DAILY_IDS) expect(draftIds).toContain(id);
    expect(new Set(DAILY_IDS).size).toBe(DAILY_IDS.length);
    for (let d = 0; d < 400; d++) expect(DAILY_IDS).toContain(dailyHadithId(new Date(2026, 11, 1 + d))!.slice(2));
  });

  it('the list is the picks, as the script writes it (in the candidates\' order)', () => {
    const picks = JSON.parse(read('scripts/hadith/daily-picks.json'));
    expect(picks.reviewed).toBe(true);
    expect([...DAILY_IDS].sort()).toEqual([...picks.picks].sort());
    const order = DAILY_IDS.map(id => draftIds.indexOf(id));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // The review page names every pick.
    const doc = read('docs/hadith/daily-review.md');
    for (const id of DAILY_IDS) expect(doc).toMatch(new RegExp(`\\| ${id}( ¹)? \\|`));
  });

  it('names the picks whose explanation does not fit a card, and the draft used these topics', () => {
    const list = JSON.parse(read('src/hadith/daily-list.json')) as { noExplanation: string[] };
    const without = new Set(draft.candidates.filter(c => !c.explanation).map(c => c.id));
    expect(list.noExplanation).toEqual(DAILY_IDS.filter(id => without.has(id)));
    expect([...draft.rule.include].sort()).toEqual([...INCLUDE].sort());
    expect([...draft.rule.exclude].sort()).toEqual([...EXCLUDE].sort());
  });

  it('opens in "Agreed upon" when it is one of them, and alone when not', () => {
    const { dailyHadithList } = require('../src/hadith/daily') as typeof import('../src/hadith/daily');
    const { AGREED_LIST } = require('../src/hadith/catalog') as typeof import('../src/hadith/catalog');
    const inAgreed = DAILY_IDS.find(id => AGREED_IDS.includes(id))!;
    const notInAgreed = DAILY_IDS.find(id => !AGREED_IDS.includes(id));
    expect(dailyHadithList(`h:${inAgreed}`)).toBe(AGREED_LIST);
    if (notInAgreed) expect(dailyHadithList(`h:${notInAgreed}`)).toBeUndefined();
  });

  it('is not the card it was: no punishment, no family law, no battle', () => {
    // 1 December 2026 opened on "The hand is to be cut off for a quarter of a dinar".
    expect(DAILY_IDS).not.toContain('2964');
    expect(AGREED_IDS).toContain('2964');
    for (const k of ['128', '127', '124', '403']) expect(EXCLUDE).toContain(k);
  });

  describe('the rule that makes the candidates', () => {
    // A small tree: 5 Virtues > 265; 4 Jurisprudence > 121 Worship > 134 Prayer; 4 > 128 Punishments.
    const tree = {
      items: [
        ['5', null, 'Virtues and Manners', 0],
        ['265', '5', 'Virtues', 0],
        ['277', '265', 'Merits of Good Deeds', 0],
        ['4', null, 'Jurisprudence', 0],
        ['121', '4', 'Worship', 0],
        ['134', '121', 'Prayer', 0],
        ['128', '4', 'Prescribed Punishments', 0],
      ],
    };
    const e = (id: string, c: string[], h = 'Short and whole.') => ({ id, t: id, h, c });
    const en = {
      entries: [
        e('virtue', ['277']),
        e('prayerOnly', ['134']),
        e('prayerAndVirtue', ['134', '277']),
        e('virtueAndPunishment', ['277', '128']),
        e('tooLong', ['277'], 'x'.repeat(601)),
      ],
    };
    const got = candidates(['virtue', 'prayerOnly', 'prayerAndVirtue', 'virtueAndPunishment', 'tooLong', 'noEnglish'], en, tree, 600).map(c => c.id);

    it('takes a virtue, and a prayer hadith that is also a virtue', () => {
      expect(got).toEqual(['virtue', 'prayerAndVirtue']);
    });
    it('leaves out worship alone, anything under an excluded topic, a long text, and one with no English', () => {
      for (const id of ['prayerOnly', 'virtueAndPunishment', 'tooLong', 'noEnglish']) expect(got).not.toContain(id);
    });
    it('includes and excludes no topic both ways', () => {
      expect(INCLUDE.filter(k => EXCLUDE.includes(k))).toEqual([]);
    });
  });
});
