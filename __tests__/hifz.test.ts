/**
 * Hifz (src/quran/hifz.ts, #121): the schedule, the marking, and the merge
 * the sync depends on.
 */
import {
  addDays,
  coerceHifz,
  EMPTY_HIFZ,
  hifzStock,
  markRange,
  markSurah,
  markUpTo,
  mergeHifz,
  nextInterval,
  portionAt,
  portionPages,
  portionSpan,
  recitedToday,
  removePortion,
  restorePortion,
  reviewPortion,
  setCap,
  surahMemorised,
  todaysRevision,
  unmarkFrom,
  unmarkRange,
  unmarkSurah,
  type HifzPortion,
  type HifzState,
} from '../src/quran/hifz';
import { hifzPagesOf, sameHifzCell } from '../src/quran/hifzPages';
import { ayahIndexOf } from '../src/quran/ayahIndex';
import { mergeQuran } from '../src/sync/merge';
import { coerceQuranState, DEFAULT_QURAN_STATE } from '../src/quran/quranState';

const TODAY = '2026-11-04';
const NOW = new Date(2026, 10, 4, 12).getTime();

describe('the schedule', () => {
  it('steps 1 → 3 → 7 → 14 → 30, fluent skips a step, again is back to daily', () => {
    expect(nextInterval(1, 'fine', 30)).toBe(3);
    expect(nextInterval(3, 'fine', 30)).toBe(7);
    expect(nextInterval(14, 'fine', 30)).toBe(30);
    expect(nextInterval(30, 'fine', 30)).toBe(30);
    expect(nextInterval(1, 'fluent', 30)).toBe(7);
    expect(nextInterval(14, 'fluent', 30)).toBe(30);
    expect(nextInterval(30, 'again', 30)).toBe(1);
  });

  it('never waits past the cap', () => {
    expect(nextInterval(7, 'fine', 7)).toBe(7);
    expect(nextInterval(7, 'fluent', 14)).toBe(14);
    expect(nextInterval(3, 'fine', 7)).toBe(7);
  });

  it('a new portion is due tomorrow; a recitation moves it on', () => {
    let s = markSurah(EMPTY_HIFZ, 112, TODAY, NOW);
    const p = s.portions[0];
    expect(p.due).toBe(addDays(TODAY, 1));
    expect(todaysRevision(s, TODAY).due).toHaveLength(0);
    const tomorrow = addDays(TODAY, 1);
    expect(todaysRevision(s, tomorrow).due.map(x => x.id)).toEqual([p.id]);
    s = reviewPortion(s, p.id, 'fine', tomorrow, NOW + 864e5);
    expect(s.portions[0].interval).toBe(3);
    expect(s.portions[0].due).toBe(addDays(tomorrow, 3));
    expect(recitedToday(s, tomorrow).map(x => x.id)).toEqual([p.id]);
    expect(todaysRevision(s, tomorrow).due).toHaveLength(0);
  });

  it("today's revision: the most overdue first, the day's budget shown, the rest counted", () => {
    let s: HifzState = { ...EMPTY_HIFZ, budget: 2 };
    for (const surah of [112, 113, 114, 67]) s = markSurah(s, surah, TODAY, NOW);
    const later = addDays(TODAY, 5);
    // All four due; one fell further behind.
    s = { ...s, portions: s.portions.map(p => (portionSpan(p).surah === 114 ? { ...p, due: addDays(TODAY, -3) } : p)) };
    const r = todaysRevision(s, later);
    // Al-Mulk is a portion a page (three of them); the last three surahs share one page.
    expect(r.due).toHaveLength(6);
    expect(portionSpan(r.due[0]).surah).toBe(114);
    // Two PAGES a day: an-Nas (6/15 of a page) and two pages of al-Mulk
    // fill it; the rest wait.
    expect(r.shown.map(x => portionSpan(x).surah)).toEqual([114, 67, 67]);
    expect(r.more).toBe(3);
  });

  it('a shorter cap brings the far-off portions in', () => {
    let s = markSurah(EMPTY_HIFZ, 112, TODAY, NOW);
    s = { ...s, portions: [{ ...s.portions[0], interval: 30, due: addDays(TODAY, 25) }] };
    s = setCap(s, 7, TODAY, NOW);
    expect(s.portions[0].due).toBe(TODAY);
    expect(s.portions[0].interval).toBe(7);
  });
});

describe('marking', () => {
  it('a whole surah, a stretch, and "up to here" joining the stretch before it', () => {
    let s = markUpTo(EMPTY_HIFZ, 78, 20, TODAY, NOW); // an-Naba 1–20
    expect(portionSpan(s.portions[0])).toMatchObject({ surah: 78, from: 1, to: 20, wholeSurah: false });
    expect(surahMemorised(s, 78)).toBe(false);
    const id = s.portions[0].id;
    s = reviewPortion(s, id, 'fine', addDays(TODAY, 1), NOW + 864e5); // its schedule has moved on
    s = markUpTo(s, 78, 30, TODAY, NOW + 2e5); // to the foot of its page
    expect(s.portions).toHaveLength(1);
    expect(s.portions[0].id).toBe(id); // the same portion, longer
    expect(s.portions[0].interval).toBe(3); // its revision not restarted
    expect(portionSpan(s.portions[0])).toMatchObject({ from: 1, to: 30 });
    // Over the page, the rest is a portion of its own: a page each.
    s = markUpTo(s, 78, 40, TODAY, NOW + 3e5);
    expect(s.portions).toHaveLength(2);
    expect(s.portions[0].id).toBe(id);
    expect(s.portions[0].interval).toBe(3);
    expect(portionSpan(s.portions[1])).toMatchObject({ surah: 78, from: 31, to: 40 });
    expect(surahMemorised(s, 78)).toBe(true);
    expect(portionAt(s, 78, 33)?.id).toBe(s.portions[1].id);
    expect(portionAt(s, 79, 1)).toBeUndefined();
  });

  it('a range across surahs is a portion a surah, and un-marking a surah keeps what lies outside it', () => {
    let s = markRange(EMPTY_HIFZ, ayahIndexOf(112, 1), ayahIndexOf(114, 6), TODAY, NOW);
    expect(s.portions.map(p => portionSpan(p).surah)).toEqual([112, 113, 114]);
    expect(s.portions.every(p => portionSpan(p).wholeSurah)).toBe(true);
    expect(surahMemorised(s, 113)).toBe(true);
    s = unmarkSurah(s, 113, NOW + 1);
    expect(surahMemorised(s, 112)).toBe(true);
    expect(surahMemorised(s, 113)).toBe(false);
    expect(surahMemorised(s, 114)).toBe(true);
    expect(s.portions).toHaveLength(2);
    expect(hifzStock(s)).toEqual({ ayahs: 4 + 6, surahs: 2 });
  });

  it('"not by heart" on an ayah ends the portion before it, and the head keeps its schedule', () => {
    let s = markSurah(EMPTY_HIFZ, 78, TODAY, NOW); // an-Naba 1–40
    const id = s.portions[0].id;
    s = reviewPortion(s, id, 'fine', addDays(TODAY, 1), NOW + 864e5);
    s = unmarkFrom(s, 78, 31, NOW + 2 * 864e5);
    expect(s.portions).toHaveLength(1);
    expect(portionSpan(s.portions[0])).toMatchObject({ surah: 78, from: 1, to: 30 });
    expect(s.portions[0].interval).toBe(3);
    expect(s.portions[0].reviews).toHaveLength(1);
    // From the first ayah, nothing of it is left.
    s = unmarkFrom(s, 78, 1, NOW + 3 * 864e5);
    expect(s.portions).toHaveLength(0);
    // An ayah not held changes nothing.
    expect(unmarkFrom(s, 1, 1, NOW)).toBe(s);
  });

  it('a portion cut short is the same portion: the shorter copy wins a merge either way', () => {
    const a = markSurah(EMPTY_HIFZ, 114, TODAY, NOW);
    const b = unmarkFrom(a, 114, 4, NOW + 1000);
    expect(b.portions[0].id).toBe(a.portions[0].id);
    expect(b.removed ?? []).toHaveLength(0);
    for (const m of [mergeHifz(a, b), mergeHifz(b, a)]) {
      expect(m?.portions).toHaveLength(1);
      expect(portionSpan(m!.portions[0]).to).toBe(3);
    }
  });

  it('unmarking the middle of a portion leaves both ends', () => {
    let s = markUpTo(EMPTY_HIFZ, 78, 30, TODAY, NOW); // an-Naba 1–30, one page
    s = unmarkRange(s, ayahIndexOf(78, 11), ayahIndexOf(78, 20), NOW + 1);
    expect(s.portions.map(p => [portionSpan(p).from, portionSpan(p).to])).toEqual([
      [1, 10],
      [21, 30],
    ]);
    expect(hifzStock(s).ayahs).toBe(20);
  });

  it('an undone removal brings the portion back, schedule and all, past a device that saw the removal', () => {
    let a = markSurah(EMPTY_HIFZ, 112, TODAY, NOW);
    a = reviewPortion(a, a.portions[0].id, 'fine', TODAY, NOW + 1);
    const before = a.portions[0];
    const removed = removePortion(a, before.id, NOW + 1000);
    const back = restorePortion(removed, before, TODAY, NOW + 2000);
    expect(back.portions).toHaveLength(1);
    expect(back.portions[0]).toMatchObject({ id: before.id, interval: before.interval, due: before.due });
    expect(back.portions[0].reviews).toHaveLength(1);
    for (const m of [mergeHifz(back, removed), mergeHifz(removed, back)]) expect(m?.portions).toHaveLength(1);
  });

  it('a removed portion stays removed through a merge with a device that still has it', () => {
    const a = markSurah(EMPTY_HIFZ, 112, TODAY, NOW);
    const b = removePortion(a, a.portions[0].id, NOW + 1000);
    expect(b.portions).toHaveLength(0);
    expect(mergeHifz(b, a)?.portions).toHaveLength(0);
    expect(mergeHifz(a, b)?.portions).toHaveLength(0);
  });
});

describe('the page scale', () => {
  const pages = (s: HifzState) => s.portions.reduce((n, p) => n + portionPages(p), 0);

  it('a long surah is a portion a page, none crossing a page or a surah', () => {
    const s = markSurah(EMPTY_HIFZ, 2, TODAY, NOW, 'known');
    expect(s.portions.length).toBeGreaterThan(40); // al-Baqarah: 48 pages
    expect(surahMemorised(s, 2)).toBe(true);
    for (const p of s.portions) {
      expect(sameHifzCell(p.start, p.end)).toBe(true);
      expect(portionPages(p)).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(pages(s)).toBeCloseTo(hifzPagesOf(ayahIndexOf(2, 1), ayahIndexOf(2, 286)), 6);
    // Known long ago: laid over the cycle, not all on tomorrow.
    const perDay = new Map<string, number>();
    for (const p of s.portions) perDay.set(p.due, (perDay.get(p.due) ?? 0) + portionPages(p));
    expect(perDay.size).toBe(30);
    expect(Math.max(...perDay.values())).toBeLessThanOrEqual(2 + 1e-9);
    // Marking it again changes nothing.
    expect(markSurah(s, 2, TODAY, NOW + 5, 'known')).toBe(s);
  });

  it('a day is so many pages: al-Ikhlas is not al-Baqarah', () => {
    let s: HifzState = { ...EMPTY_HIFZ, budget: 1 };
    for (let n = 105; n <= 114; n++) s = markSurah(s, n, TODAY, NOW);
    s = markSurah(s, 2, TODAY, NOW);
    const day = addDays(TODAY, 1);
    const r = todaysRevision(s, day);
    // One page of al-Baqarah fills the day…
    expect(r.shown).toHaveLength(1);
    expect(portionSpan(r.shown[0])).toMatchObject({ surah: 2, from: 1, to: 5 });
    // …and where the short surahs come first, several of them do.
    const short = { ...s, portions: s.portions.filter(p => portionSpan(p).surah > 2) };
    const q = todaysRevision(short, day);
    expect(q.shown.length).toBeGreaterThanOrEqual(3);
    expect(q.shown.reduce((n, p) => n + portionPages(p), 0)).toBeLessThan(2);
  });

  it('what was marked as one long portion is cut the same way on every device', () => {
    const legacy: HifzPortion = {
      id: 'old',
      start: ayahIndexOf(67, 1),
      end: ayahIndexOf(67, 30),
      interval: 30,
      due: addDays(TODAY, 4),
      reviews: [{ at: NOW - 1, grade: 'fine' }],
      memorisedAt: NOW - 5,
      updatedAt: NOW,
    };
    const a = coerceHifz({ portions: [legacy] })!;
    const b = coerceHifz({ portions: [legacy] })!;
    expect(a).toEqual(b);
    expect(a.portions.map(p => p.id)).toEqual(['old', 'old.1', 'old.2']);
    expect(a.portions.map(p => p.due)).toEqual([addDays(TODAY, 4), addDays(TODAY, 5), addDays(TODAY, 6)]);
    expect(a.portions.every(p => p.interval === 30 && p.reviews.length === 1)).toBe(true);
    expect(surahMemorised(a, 67)).toBe(true);
    // A device still holding the uncut copy changes nothing, either way round.
    const uncut: HifzState = { portions: [legacy] };
    expect(mergeHifz(a, uncut)).toEqual(a);
    expect(mergeHifz(uncut, a)).toEqual(a);
    // And a page recited or removed after the cut stays so.
    const recited = reviewPortion(a, 'old.1', 'again', TODAY, NOW + 10);
    expect(mergeHifz(recited, uncut)!.portions.find(p => p.id === 'old.1')!.interval).toBe(1);
    const gone = removePortion(a, 'old.2', NOW + 10);
    expect(mergeHifz(uncut, gone)!.portions.map(p => p.id)).toEqual(['old', 'old.1']);
    // Removed whole before it was ever cut: its pages do not come back.
    const removedWhole = removePortion(uncut, 'old', NOW + 10);
    expect(mergeHifz(removedWhole, uncut)!.portions).toHaveLength(0);
    expect(coerceHifz(JSON.parse(JSON.stringify(removedWhole)))!.portions).toHaveLength(0);
  });
});

describe('the merge', () => {
  const stateA = (): HifzState => {
    let s = markSurah(EMPTY_HIFZ, 113, TODAY, NOW);
    s = markSurah(s, 112, TODAY, NOW + 1);
    return s;
  };

  it('is the state itself when merged with itself, and the same whichever side is local', () => {
    const a = stateA();
    expect(mergeHifz(a, a)).toEqual(a);
    const b = markSurah(a, 114, TODAY, NOW + 2);
    const c = reviewPortion(a, a.portions[0].id, 'fluent', addDays(TODAY, 1), NOW + 3e5);
    expect(mergeHifz(b, c)).toEqual(mergeHifz(c, b));
    const m = mergeHifz(b, c)!;
    expect(m.portions).toHaveLength(3);
    expect(m.portions.find(p => p.id === a.portions[0].id)?.interval).toBe(7);
  });

  it('absent stays absent, and the preferences follow their stamp', () => {
    expect(mergeHifz(undefined, undefined)).toBeUndefined();
    const a = { ...stateA(), cap: 7 as const, prefsUpdatedAt: NOW };
    const b = { ...stateA(), cap: 14 as const, prefsUpdatedAt: NOW + 1 };
    expect(mergeHifz(a, b)?.cap).toBe(14);
    expect(mergeHifz(b, a)?.cap).toBe(14);
  });

  it('rides in the Qur’an blob: coerced from disk, merged by mergeQuran, absent when empty', () => {
    const a = stateA();
    const q = coerceQuranState({ ...DEFAULT_QURAN_STATE, hifz: a });
    expect(q.hifz).toEqual(a);
    expect(coerceQuranState(DEFAULT_QURAN_STATE).hifz).toBeUndefined();
    expect(coerceQuranState({ ...DEFAULT_QURAN_STATE, hifz: { portions: [] } }).hifz).toBeUndefined();
    const merged = mergeQuran(q, { ...DEFAULT_QURAN_STATE });
    expect(merged.hifz).toEqual(a);
    expect(mergeQuran(DEFAULT_QURAN_STATE, DEFAULT_QURAN_STATE).hifz).toBeUndefined();
    // A damaged portion on disk is dropped, not fatal.
    expect(coerceHifz({ portions: [{ id: 'x', start: 5, end: 2 }, a.portions[0]] })?.portions).toHaveLength(1);
  });
});

describe('the stock line', () => {
  const { hifzStockLine } = require('../src/quran/hifzLabels');
  const t = (k: string, o: { defaultValue: string; count: number }) => o.defaultValue.replace('{{count}}', String(o.count));
  it('names the surahs and the ayahs', () => {
    expect(hifzStockLine({ surahs: 2, ayahs: 10 }, t)).toBe('2 surahs · 10 ayahs by heart');
  });
  it('leaves out "0 surahs" when only a stretch is held', () => {
    expect(hifzStockLine({ surahs: 0, ayahs: 7 }, t)).toBe('7 ayahs by heart');
  });
});
