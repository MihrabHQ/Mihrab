/**
 * The hadith of the day did not move when its cycle did.
 *
 * The cycle (the seeded shuffle, the spacing by area, the day arithmetic)
 * left `src/hadith/daily.ts` for `src/daily/cycle.ts`, so the ayah of the
 * day can use the same one (docs/daily-cards-plan.md §1.6). "The same
 * hadith for everyone on a given day" is the whole promise of that code,
 * so the days were written down BEFORE the move — 400 of them from
 * 15 December 2026, with the list as it stood (104 ids) — and are compared
 * here after it.
 *
 * The recorded days are tied to that list: when the list is rebuilt its
 * length changes and so does every day (daily.ts's header says so). The
 * fixture therefore carries the ids and areas it was recorded with, and
 * the comparison runs on those, not on whatever the list is today.
 *
 * To record again (only after a deliberate change to the cycle itself):
 *   RECORD_DAILY_CYCLE=1 npx jest --testPathPattern=dailyCycleUnchanged
 */
import * as fs from 'fs';
import * as path from 'path';
import { cycleOrder } from '../src/daily/cycle';
import { DAILY_AREAS, DAILY_IDS, dailyHadithId, dailyIndex, dayNumber } from '../src/hadith/daily';

const FIXTURE = path.join(__dirname, 'fixtures', 'dailyCycle400.json');
const DAYS = 400;
const FROM = { year: 2026, month: 12, day: 15 };

type Recorded = { from: typeof FROM; ids: string[]; areas: string[]; index: number[] };

function indexes(ids: readonly string[], areas: readonly string[]): number[] {
  const first = dayNumber(FROM.year, FROM.month, FROM.day);
  return Array.from({ length: DAYS }, (_, i) => dailyIndex(first + i, ids.length, areas));
}

describe('the cycle after its move', () => {
  if (process.env.RECORD_DAILY_CYCLE === '1') {
    it('records the days', () => {
      const rec: Recorded = {
        from: FROM,
        ids: [...DAILY_IDS],
        areas: [...DAILY_AREAS],
        index: indexes(DAILY_IDS, DAILY_AREAS),
      };
      fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
      fs.writeFileSync(FIXTURE, `${JSON.stringify(rec)}\n`);
      expect(rec.index).toHaveLength(DAYS);
    });
    return;
  }

  const rec = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Recorded;

  it('gives the same place in the list on each of 400 days', () => {
    expect(indexes(rec.ids, rec.areas)).toEqual(rec.index);
  });

  it('and so the same hadith, through the function the app calls', () => {
    // Local dates, as the app builds them: no clock, no zone arithmetic.
    for (const i of [0, 1, 17, 103, 104, 105, 208, 399]) {
      const date = new Date(FROM.year, FROM.month - 1, FROM.day + i);
      expect(dailyHadithId(date, rec.ids)).toBe(
        `h:${rec.ids[dailyIndex(dayNumber(date.getFullYear(), date.getMonth() + 1, date.getDate()), rec.ids.length)]}`,
      );
    }
  });

  it('shows every hadith once in a cycle', () => {
    const cycle = Math.floor(dayNumber(FROM.year, FROM.month, FROM.day) / rec.ids.length) + 1;
    const first = cycle * rec.ids.length;
    const seen = new Set(Array.from({ length: rec.ids.length }, (_, i) => dailyIndex(first + i, rec.ids.length, rec.areas)));
    expect(seen.size).toBe(rec.ids.length);
  });

  it('keeps two lists of one length apart: each gets the order of its own areas', () => {
    // The hadith's list and the ayah's share the cycle. With one length and
    // different areas, asking for one and then the other must not hand the
    // second the first one's remembered order.
    const a = Array.from({ length: 30 }, (_, i) => String(i % 3));
    const b = Array.from({ length: 30 }, (_, i) => String(Math.floor(i / 10)));
    const alone = { a: [...cycleOrder(5, 30, [...a])], b: [...cycleOrder(5, 30, [...b])] };
    expect(alone.a).not.toEqual(alone.b);
    expect([...cycleOrder(5, 30, a)]).toEqual(alone.a);
    expect([...cycleOrder(5, 30, b)]).toEqual(alone.b);
    expect([...cycleOrder(5, 30, a)]).toEqual(alone.a);
  });
});
