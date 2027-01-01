/**
 * Hifz (src/quran/hifz.ts, #121): the schedule, the marking, and the merge
 * the sync depends on.
 */
import {
  ackLaid,
  addDays,
  autoBudget,
  coerceHifz,
  daysBetween,
  dayOf,
  demotePortions,
  ensureLaid,
  hifzBehind,
  pauseHifz,
  practiseAhead,
  rebuildStock,
  resumeHifz,
  weekAhead,
  EMPTY_HIFZ,
  HIFZ_REV,
  hifzStock,
  markRange,
  markSurah,
  markUpTo,
  mergeHifz,
  hifzPace,
  nextInterval,
  portionAt,
  portionPages,
  portionSpan,
  recitedToday,
  removePortion,
  relayOld,
  restartCycle,
  restorePortion,
  reviewPortion,
  runsOf,
  setBudget,
  setCap,
  setDays,
  strandOf,
  surahMemorised,
  todaysRevision,
  unmarkFrom,
  unmarkRange,
  unmarkSurah,
  type HifzPortion,
  type HifzState,
} from '../src/quran/hifz';
import { hifzPagesOf, sameHifzCell } from '../src/quran/hifzPages';
import { hifzRunName } from '../src/quran/hifzLabels';
import { ayahIndexOf } from '../src/quran/ayahIndex';
import { mergeQuran } from '../src/sync/merge';
import { coerceQuranState, DEFAULT_QURAN_STATE } from '../src/quran/quranState';

const TODAY = '2026-11-04';
const NOW = new Date(2026, 10, 4, 12).getTime();

// The day stands still: what was removed is forgotten some months on, and these tests' removals
// have dates of their own (found by running the suite on 2 January 2028).
beforeAll(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['performance', 'queueMicrotask', 'nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
});
afterAll(() => {
  jest.useRealTimers();
});

describe('the schedule', () => {
  it('steps 1 → 3 → 7 → 14 → 30, fluent skips a step; a slip is two steps down, a second one daily', () => {
    expect(nextInterval(1, 'fine', 30)).toBe(3);
    expect(nextInterval(3, 'fine', 30)).toBe(7);
    expect(nextInterval(14, 'fine', 30)).toBe(30);
    expect(nextInterval(30, 'fine', 30)).toBe(30);
    expect(nextInterval(1, 'fluent', 30)).toBe(7);
    expect(nextInterval(14, 'fluent', 30)).toBe(30);
    // One slip on a page held for a month: back in a week, not every day.
    expect(nextInterval(30, 'again', 30)).toBe(7);
    expect(nextInterval(14, 'again', 30)).toBe(3);
    expect(nextInterval(7, 'again', 30)).toBe(1);
    expect(nextInterval(3, 'again', 30)).toBe(1);
    // Twice running is not a slip.
    expect(nextInterval(7, 'again', 30, true)).toBe(1);
    // A cycle that is not on the ladder is its own top step.
    expect(nextInterval(14, 'fine', 20)).toBe(20);
    expect(nextInterval(7, 'fine', 10)).toBe(10);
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
    for (const surah of [112, 113, 114, 67]) s = markSurah(s, surah, TODAY, NOW, 'known');
    const later = addDays(TODAY, 40);
    // All of it due; one fell further behind.
    s = { ...s, portions: s.portions.map(p => ({ ...p, due: portionSpan(p).surah === 114 ? addDays(TODAY, -3) : TODAY })) };
    const r = todaysRevision(s, later);
    // Al-Mulk is two portions (its last four ayahs go with the page before); the last three surahs one each.
    expect(r.due).toHaveLength(5);
    expect(portionSpan(r.due[0]).surah).toBe(114);
    // Two PAGES a day: an-Nas (6/15 of a page) and the two portions of
    // al-Mulk fill it; the rest wait.
    expect(r.shown.map(x => portionSpan(x).surah)).toEqual([114, 67, 67]);
    expect(r.more).toBe(2);
  });

  it("the lesson comes first, then the most overdue; the recent before the old, the weak before the sound", () => {
    let s: HifzState = { ...EMPTY_HIFZ, budget: 20 };
    for (const surah of [110, 112, 114]) s = markSurah(s, surah, TODAY, NOW, 'known');
    s = markSurah(s, 103, TODAY, NOW); // being learned: daily
    s = markSurah(s, 108, TODAY, NOW);
    const day = addDays(TODAY, 1);
    const of = (n: number) => s.portions.find(p => portionSpan(p).surah === n)!;
    s = {
      ...s,
      portions: s.portions.map(p => {
        const n = portionSpan(p).surah;
        if (n === 108) return { ...p, interval: 7, due: day }; // recent
        if (n === 112) return { ...p, due: day, missed: [p.start] }; // old, weak
        if (n === 110 || n === 114) return { ...p, due: n === 114 ? addDays(day, -2) : day };
        return p;
      }),
    };
    expect(strandOf(of(103), 30)).toBe('new');
    expect(strandOf(of(108), 30)).toBe('recent');
    expect(strandOf(of(110), 30)).toBe('old');
    expect(todaysRevision(s, day).shown.map(p => portionSpan(p).surah)).toEqual([103, 114, 108, 112, 110]);
  });

  it('a shorter cap brings the far-off portions in', () => {
    let s = markSurah(EMPTY_HIFZ, 112, TODAY, NOW);
    s = { ...s, portions: [{ ...s.portions[0], interval: 30, due: addDays(TODAY, 25) }] };
    s = setCap(s, 7, TODAY, NOW);
    expect(s.portions[0].interval).toBe(7);
    // Within the new cycle — and not "all of it today", which is what a
    // shorter cycle used to do to a whole stock.
    expect(daysBetween(TODAY, s.portions[0].due)).toBeGreaterThanOrEqual(1);
    expect(daysBetween(TODAY, s.portions[0].due)).toBeLessThanOrEqual(7);
    let all: HifzState = EMPTY_HIFZ;
    for (let n = 78; n <= 114; n++) all = markSurah(all, n, TODAY, NOW, 'known');
    all = setCap(all, 7, TODAY, NOW + 1);
    const days = new Set(all.portions.map(p => p.due));
    expect(days.size).toBe(7);
    expect(all.portions.every(p => p.interval === 7)).toBe(true);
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
    // Two portions, not three: its last four ayahs, alone at the head of a
    // third page, go with the page before them.
    expect(a.portions.map(p => p.id)).toEqual(['old', 'old.1']);
    expect(a.portions.map(p => [portionSpan(p).from, portionSpan(p).to])).toEqual([[1, 12], [13, 30]]);
    expect(a.portions.map(p => p.due)).toEqual([addDays(TODAY, 4), addDays(TODAY, 5)]);
    expect(a.portions.every(p => p.interval === 30 && p.reviews.length === 1)).toBe(true);
    expect(surahMemorised(a, 67)).toBe(true);
    // A device still holding the uncut copy changes nothing, either way round.
    const uncut: HifzState = { portions: [legacy] };
    expect(mergeHifz(a, uncut)).toEqual(a);
    expect(mergeHifz(uncut, a)).toEqual(a);
    // And a page recited or removed after the cut stays so.
    const recited = reviewPortion(a, 'old.1', 'again', TODAY, NOW + 10);
    expect(mergeHifz(recited, uncut)!.portions.find(p => p.id === 'old.1')!.interval).toBe(7);
    const gone = removePortion(a, 'old.1', NOW + 10);
    expect(mergeHifz(uncut, gone)!.portions.map(p => p.id)).toEqual(['old']);
    // Removed whole before it was ever cut: its pages do not come back.
    const removedWhole = removePortion(uncut, 'old', NOW + 10);
    expect(mergeHifz(removedWhole, uncut)!.portions).toHaveLength(0);
    expect(coerceHifz(JSON.parse(JSON.stringify(removedWhole)))!.portions).toHaveLength(0);
  });
});

describe('the grid: no crumbs', () => {
  it('a few ayahs spilling over a page go with their neighbour; a short surah stays whole', () => {
    // Al-Mutaffifin: 1–4 at the foot of one page, 34–36 at the head of a third.
    const s = markSurah(EMPTY_HIFZ, 83, TODAY, NOW, 'known');
    expect(s.portions).toHaveLength(1);
    expect(portionSpan(s.portions[0]).wholeSurah).toBe(true);
    // The whole muṣḥaf: nothing under a third of a page but whole surahs.
    let all: HifzState = EMPTY_HIFZ;
    for (let n = 1; n <= 114; n++) all = markSurah(all, n, TODAY, NOW, 'known');
    const crumbs = all.portions.filter(p => portionPages(p) < 1 / 3 - 1e-9 && !portionSpan(p).wholeSurah);
    expect(crumbs).toEqual([]);
    expect(Math.max(...all.portions.map(portionPages))).toBeLessThan(1.7);
    expect(all.portions.reduce((n, p) => n + portionPages(p), 0)).toBeCloseTo(604, 6);
  });

  it('portions that were cut at the bare page are joined the same way on every device', () => {
    const at = (id: string, from: number, to: number, due: string, interval: number, stamp: number): HifzPortion => ({
      id,
      start: ayahIndexOf(83, from),
      end: ayahIndexOf(83, to),
      interval,
      due,
      reviews: [],
      memorisedAt: NOW,
      updatedAt: stamp,
    });
    const paged = { portions: [at('m', 1, 4, addDays(TODAY, 9), 30, NOW), at('m.1', 5, 33, addDays(TODAY, 3), 14, NOW + 5), at('m.2', 34, 36, addDays(TODAY, 20), 30, NOW)] };
    const a = coerceHifz(paged)!;
    const b = coerceHifz(JSON.parse(JSON.stringify(paged)))!;
    expect(a).toEqual(b);
    expect(a.portions).toHaveLength(1);
    // The first keeps its id; the sooner day and the shorter interval are kept.
    expect(a.portions[0]).toMatchObject({ id: 'm', due: addDays(TODAY, 3), interval: 14 });
    expect(portionSpan(a.portions[0]).wholeSurah).toBe(true);
    expect((a.removed ?? []).map(r => r.id).sort()).toEqual(['m.1', 'm.2']);
    // A device that has not joined them merges cleanly, either way round, and it stays put.
    expect(mergeHifz(a, paged)).toEqual(a);
    expect(mergeHifz(paged, a)).toEqual(a);
    expect(coerceHifz(JSON.parse(JSON.stringify(a)))).toEqual(a);
    // One of the pieces recited on the other device since: what it learned is kept.
    const later = { portions: [{ ...paged.portions[1], interval: 3, due: addDays(TODAY, 1), updatedAt: NOW + 99 }] };
    const m = mergeHifz(a, later)!;
    expect(m.portions).toHaveLength(1);
    expect(m.portions[0]).toMatchObject({ id: 'm', interval: 3, due: addDays(TODAY, 1) });
  });
});

describe('the rota', () => {
  const juz30 = () => {
    let s: HifzState = EMPTY_HIFZ;
    for (let n = 78; n <= 114; n++) s = markSurah(s, n, TODAY, NOW, 'known');
    return s;
  };

  it('known stock is laid over the cycle in the muṣḥaf’s order, a share a day', () => {
    const s = juz30();
    // In order, round the cycle: reading through the muṣḥaf the day only
    // goes back once, where the cycle starts over.
    const dues = [...s.portions].sort((a, b) => a.start - b.start).map(p => p.due);
    expect(dues.filter((d, k) => k > 0 && d < dues[k - 1]).length).toBeLessThanOrEqual(1);
    expect(dues.every(d => daysBetween(TODAY, d) >= 1 && daysBetween(TODAY, d) <= 30)).toBe(true);
    // Marked in one go, it starts at the beginning, tomorrow.
    const once = markRange(EMPTY_HIFZ, ayahIndexOf(78, 1), ayahIndexOf(114, 6), TODAY, NOW, 'known');
    const inOrder = [...once.portions].sort((a, b) => a.start - b.start).map(p => p.due);
    expect(inOrder).toEqual([...inOrder].sort());
    expect(inOrder[0]).toBe(addDays(TODAY, 1));
    expect(s.laid).toBe(2);
    // A day's share is one stretch: one row.
    for (const day of new Set(dues)) expect(runsOf(s.portions.filter(p => p.due === day))).toHaveLength(1);
  });

  it('holds itself: recited as asked for a year, each day is still one stretch', () => {
    let s = juz30();
    let rows = 0;
    let most = 0;
    for (let d = 1; d <= 365; d++) {
      const day = addDays(TODAY, d);
      const shown = todaysRevision(s, day).shown;
      if (d > 300 && shown.length > 0) {
        rows += runsOf(shown).length;
        most = Math.max(most, runsOf(shown).length);
      }
      shown.forEach((p, k) => {
        s = reviewPortion(s, p.id, 'fine', day, NOW + d * 864e5 + k);
      });
    }
    expect(most).toBe(1);
    expect(rows).toBeGreaterThan(20);
    expect(todaysRevision(s, addDays(TODAY, 365)).due).toHaveLength(0);
  });

  it('adding a surah moves what is already scheduled as little as it can', () => {
    let s = juz30();
    const before = new Map(s.portions.map(p => [p.id, p.due]));
    s = markSurah(s, 77, TODAY, NOW + 1, 'known');
    const moved = s.portions.filter(p => before.has(p.id)).map(p => Math.abs(daysBetween(before.get(p.id)!, p.due)));
    expect(Math.max(...moved)).toBeLessThanOrEqual(3);
    // And the newcomer is at its place: before an-Naba, not after an-Nas.
    const dues = [...s.portions].sort((a, b) => a.start - b.start).map(p => p.due);
    const turn = dues.filter((d, k) => k > 0 && d < dues[k - 1]).length;
    expect(turn).toBeLessThanOrEqual(1); // the cycle wraps once at most
  });

  it('portions made in one millisecond never share an id, whatever the dice say', () => {
    // The CI failure of 2026-12-09: `Math.random` gave two of a juz's
    // portions the same id, and the rota above wrapped twice.
    const spy = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      const s = juz30();
      expect(new Set(s.portions.map(p => p.id)).size).toBe(s.portions.length);
      const dues = [...markSurah(s, 77, TODAY, NOW + 1, 'known').portions].sort((a, b) => a.start - b.start).map(p => p.due);
      expect(dues.filter((d, k) => k > 0 && d < dues[k - 1]).length).toBeLessThanOrEqual(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('a page that slipped rejoins its neighbours when it is back', () => {
    let s = juz30();
    const naba = s.portions.filter(p => portionSpan(p).surah === 78);
    expect(naba).toHaveLength(2);
    const day = naba[0].due;
    // The first page needed help; the second was fine.
    s = reviewPortion(s, naba[0].id, 'again', day, NOW + 1);
    s = reviewPortion(s, naba[1].id, 'fine', day, NOW + 2);
    expect(s.portions.find(p => p.id === naba[0].id)!.interval).toBe(7);
    expect(s.portions.find(p => p.id === naba[1].id)!.due).toBe(addDays(day, 30));
    // 7, then 14, then it is back at the cycle length — on its neighbour's day.
    const d1 = addDays(day, 7);
    s = reviewPortion(s, naba[0].id, 'fine', d1, NOW + 3);
    const d2 = addDays(d1, 14);
    s = reviewPortion(s, naba[0].id, 'fine', d2, NOW + 4);
    const back = s.portions.find(p => p.id === naba[0].id)!;
    expect(back.interval).toBe(30);
    expect(back.due).toBe(s.portions.find(p => p.id === naba[1].id)!.due);
  });

  it('recited the evening before its day, an old portion keeps its day in the rota', () => {
    const s = juz30();
    const first = [...s.portions].sort((x, y) => x.due.localeCompare(y.due) || x.start - y.start)[0];
    expect(first.due).toBe(addDays(TODAY, 1));
    // Practised today, and counted.
    const early = reviewPortion(s, first.id, 'fine', TODAY, NOW + 1).portions.find(p => p.id === first.id)!;
    expect(early.due).toBe(addDays(first.due, 30));
    expect(early.reviews).toHaveLength(1);
    // Three weeks early is a recitation like any other: a cycle from today.
    const far = [...s.portions].sort((x, y) => y.due.localeCompare(x.due))[0];
    expect(reviewPortion(s, far.id, 'fine', TODAY, NOW + 1).portions.find(p => p.id === far.id)!.due).toBe(addDays(TODAY, 30));
  });

  it('restarting the cycle lays an overdue stock out from tomorrow; nothing is marked recited', () => {
    const s = juz30();
    const late = addDays(TODAY, 90);
    expect(todaysRevision(s, late).due.length).toBe(s.portions.length);
    const again = restartCycle(s, late, NOW + 9);
    expect(todaysRevision(again, late).due).toHaveLength(0);
    expect(again.portions.every(p => p.reviews.length === 0)).toBe(true);
    expect([...again.portions].sort((a, b) => a.start - b.start)[0].due).toBe(addDays(late, 1));
    expect(relayOld(again, late, NOW + 10)).toBe(again);
  });
});

describe('runs, the amount, and the days', () => {
  it('portions that follow on are one run, in the order asked for', () => {
    let s: HifzState = EMPTY_HIFZ;
    for (const n of [112, 113, 114, 78, 36]) s = markSurah(s, n, TODAY, NOW);
    const by = (n: number) => s.portions.filter(p => portionSpan(p).surah === n);
    const runs = runsOf([...by(113), ...by(36), ...by(112), ...by(78), ...by(114)]);
    expect(runs.map(r => [portionSpan(r.portions[0]).surah, r.portions.length])).toEqual([
      [112, 3],
      [36, by(36).length],
      [78, 2],
    ]);
    expect(runs[0].pages).toBeCloseTo(1, 6);
  });

  it('the amount follows the stock unless the reader sets one', () => {
    let s: HifzState = EMPTY_HIFZ;
    for (let n = 78; n <= 114; n++) s = markSurah(s, n, TODAY, NOW, 'known');
    expect(hifzPace(s)).toBeCloseTo(23 / 30, 2);
    expect(autoBudget(s)).toBe(1);
    expect(todaysRevision(s, addDays(TODAY, 1)).shown.length).toBeGreaterThan(0);
    const fixed = setBudget(s, 5, NOW + 1);
    expect(fixed.budget).toBe(5);
    expect(setBudget(fixed, null, NOW + 2).budget).toBeUndefined();
    // What is being learned daily counts in full.
    const learner = markSurah(s, 67, TODAY, NOW + 3);
    expect(hifzPace(learner)).toBeGreaterThan(hifzPace(s) + 2);
  });

  it('recitation days: the shares fall on them, and the amount is sized for them', () => {
    let s: HifzState = EMPTY_HIFZ;
    for (let n = 78; n <= 114; n++) s = markSurah(s, n, TODAY, NOW, 'known');
    const all = autoBudget(s);
    s = setDays(s, [6, 0], TODAY, NOW + 1); // Saturday and Sunday
    expect(s.days).toEqual([0, 6]);
    for (const p of s.portions) expect([0, 6]).toContain(new Date(`${p.due}T12:00:00`).getDay());
    expect(autoBudget(s)).toBeGreaterThan(all * 2);
    // Every day again: the field goes.
    expect(setDays(s, [0, 1, 2, 3, 4, 5, 6], TODAY, NOW + 2).days).toBeUndefined();
    // It travels: coerced and merged as a preference.
    expect(coerceHifz(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(mergeHifz({ portions: [], prefsUpdatedAt: 1 }, s)!.days).toEqual([0, 6]);
  });

  it('the day turns at three in the morning', () => {
    expect(dayOf(new Date(2026, 10, 5, 0, 30).getTime())).toBe('2026-11-04');
    expect(dayOf(new Date(2026, 10, 5, 2, 59).getTime())).toBe('2026-11-04');
    expect(dayOf(new Date(2026, 10, 5, 3, 0).getTime())).toBe('2026-11-05');
    expect(addDays('2026-11-04', 1)).toBe('2026-11-05');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('a sitting remembers what it missed, and forgets it after a clean one', () => {
    let s = markSurah(EMPTY_HIFZ, 112, TODAY, NOW);
    const id = s.portions[0].id;
    const first = s.portions[0].start;
    s = reviewPortion(s, id, 'fine', TODAY, NOW + 1, [first + 1, 9999]);
    expect(s.portions[0].missed).toEqual([first + 1]);
    expect(coerceHifz(JSON.parse(JSON.stringify(s)))!.portions[0].missed).toEqual([first + 1]);
    // No marks given: what is remembered stands.
    s = reviewPortion(s, id, 'fine', TODAY, NOW + 2);
    expect(s.portions[0].missed).toEqual([first + 1]);
    s = reviewPortion(s, id, 'fine', TODAY, NOW + 3, []);
    expect(s.portions[0].missed).toBeUndefined();
    // Three recitations are kept, no more.
    for (let k = 0; k < 6; k++) s = reviewPortion(s, id, 'fine', TODAY, NOW + 10 + k);
    expect(s.portions[0].reviews).toHaveLength(3);
  });
});

describe('away, weak, forgotten', () => {
  const juz30 = () => markRange(EMPTY_HIFZ, ayahIndexOf(78, 1), ayahIndexOf(114, 6), TODAY, NOW, 'known');

  it('paused: nothing is asked for, and resuming moves every date on by the days away', () => {
    const s = juz30();
    const paused = pauseHifz(s, TODAY, NOW + 1);
    const later = addDays(TODAY, 40);
    expect(todaysRevision(paused, later).due).toHaveLength(0);
    expect(practiseAhead(paused, later)).toHaveLength(0);
    expect(hifzBehind(paused, later)).toBe(0);
    expect(weekAhead(paused, later).every(w => w.pages === 0)).toBe(true);
    // It travels.
    expect(coerceHifz(JSON.parse(JSON.stringify(paused)))).toEqual(paused);
    expect(mergeHifz(s, paused)!.pausedAt).toBe(TODAY);
    const back = resumeHifz(paused, later, NOW + 2);
    expect(back.pausedAt).toBeUndefined();
    const before = new Map(s.portions.map(p => [p.id, p.due]));
    for (const p of back.portions) expect(p.due).toBe(addDays(before.get(p.id)!, 40));
    // The same order, the same stretches; and not behind for having been away.
    expect(hifzBehind(back, later)).toBe(0);
    expect(resumeHifz(s, later, NOW)).toBe(s);
  });

  it('"it has weakened" and "I have forgotten it" send a portion down the ladder; its history stays', () => {
    let s = juz30();
    const p = s.portions[0];
    s = reviewPortion(s, p.id, 'fine', TODAY, NOW + 1);
    const weak = demotePortions(s, [p.id], 'recent', TODAY, NOW + 2);
    expect(weak.portions[0]).toMatchObject({ interval: 7, due: addDays(TODAY, 1) });
    expect(weak.portions[0].reviews).toHaveLength(1);
    expect(strandOf(weak.portions[0], 30)).toBe('recent');
    const forgot = demotePortions(s, [p.id], 'new', TODAY, NOW + 2);
    expect(forgot.portions[0]).toMatchObject({ interval: 1, due: addDays(TODAY, 1) });
    expect(strandOf(forgot.portions[0], 30)).toBe('new');
    expect(forgot.portions.slice(1)).toEqual(s.portions.slice(1));
  });

  it('rebuild: in order from tomorrow, a step below the cycle, so each share is re-earned', () => {
    const s = juz30();
    const late = addDays(TODAY, 200);
    const r = rebuildStock(s, late, NOW + 5);
    expect(r.portions.every(p => p.interval === 14)).toBe(true);
    const dues = [...r.portions].sort((a, b) => a.start - b.start).map(p => p.due);
    expect(dues).toEqual([...dues].sort());
    expect(dues[0]).toBe(addDays(late, 1));
    expect(todaysRevision(r, late).due).toHaveLength(0);
    // What goes well is back in the long cycle.
    const first = [...r.portions].sort((a, b) => a.start - b.start)[0];
    expect(reviewPortion(r, first.id, 'fine', addDays(late, 1), NOW + 6).portions.find(p => p.id === first.id)!.interval).toBe(30);
  });

  it('the week ahead: today is what is still to recite, then each day’s share', () => {
    const s = juz30();
    const w = weekAhead(s, TODAY);
    expect(w).toHaveLength(7);
    expect(w[0]).toEqual({ day: TODAY, pages: 0 });
    expect(w[1].pages).toBeGreaterThan(0.4);
    expect(w.reduce((n, x) => n + x.pages, 0)).toBeGreaterThan(3);
    // Left a day, yesterday's share is today's too.
    const late = weekAhead(s, addDays(TODAY, 2));
    expect(late[0].pages).toBeCloseTo(w[1].pages + w[2].pages, 6);
  });

  it('stock laid out the old way is re-laid once, and the reader is told once', () => {
    // As the page scale left it: every page on a day of its own, anywhere.
    const scattered: HifzState = {
      portions: juz30().portions.map((p, k) => ({ ...p, due: addDays(TODAY, 1 + ((k * 7) % 30)) })),
    };
    expect(scattered.laid).toBeUndefined();
    const laid = ensureLaid(scattered, TODAY, NOW + 1);
    expect(laid.laid).toBe(1);
    const dues = [...laid.portions].sort((a, b) => a.start - b.start).map(p => p.due);
    expect(dues.filter((d, k) => k > 0 && d < dues[k - 1]).length).toBeLessThanOrEqual(1);
    expect(ensureLaid(laid, TODAY, NOW + 2)).toBe(laid);
    const told = ackLaid(laid);
    expect(told.laid).toBe(2);
    // Told on one device is told on both; and it survives storage.
    expect(mergeHifz(laid, told)!.laid).toBe(2);
    expect(mergeHifz(told, laid)!.laid).toBe(2);
    expect(coerceHifz(JSON.parse(JSON.stringify(told)))!.laid).toBe(2);
    // A first marking was in order from the start: nothing to tell.
    expect(juz30().laid).toBe(2);
    // Marking more onto stock that was never re-laid does it, and owes the word.
    expect(markSurah(scattered, 77, TODAY, NOW + 3, 'known').laid).toBe(1);
  });
});

describe('taking stock away, and a device on an older build', () => {
  const juz30 = () => markRange(EMPTY_HIFZ, ayahIndexOf(78, 1), ayahIndexOf(114, 6), TODAY, NOW, 'known');
  const layout = (s: HifzState) =>
    [...s.portions].sort((a, b) => a.start - b.start).map(p => `${portionSpan(p).surah}:${daysBetween(TODAY, p.due)}`);
  /** The longest run of days in the cycle with nothing due. */
  const longestGap = (s: HifzState) => {
    const days = [...new Set(s.portions.map(p => daysBetween(TODAY, p.due)))].sort((a, b) => a - b);
    return Math.max(...days.map((d, k) => (k === 0 ? d - 1 : d - days[k - 1] - 1)));
  };

  it('a mark that is undone is undone: no hole where the surahs were, the rest where it was', () => {
    // What happened on the phone on 6 December: two surahs before Juz' 30
    // marked and unmarked. It left five empty days and moved every share.
    const s = juz30();
    let slip = markSurah(s, 64, TODAY, NOW + 1, 'known');
    slip = markSurah(slip, 65, TODAY, NOW + 2, 'known');
    expect(longestGap(unmarkSurah(unmarkSurah(slip, 64, NOW + 3), 65, NOW + 4))).toBeLessThanOrEqual(2);
    slip = unmarkSurah(unmarkSurah(slip, 64, NOW + 3), 65, NOW + 4);
    expect(slip.portions.map(p => p.id)).toEqual(s.portions.map(p => p.id));
    expect(layout(slip)).toEqual(layout(s));
    // The same through the Remove button, and its Undo.
    const one = s.portions.find(p => portionSpan(p).surah === 90)!;
    const without = removePortion(s, one.id, NOW + 5);
    expect(longestGap(without)).toBeLessThanOrEqual(2);
    const back = restorePortion(without, one, TODAY, NOW + 6);
    expect(layout(back)).toEqual(layout(s));
    // What is being learned comes and goes without touching the rota.
    const lesson = markSurah(s, 67, TODAY, NOW + 7);
    expect(layout(unmarkSurah(lesson, 67, NOW + 8))).toEqual(layout(s));
  });

  /**
   * What 2.42.0 writes back after reading a blob: the fields it knows, no
   * more (its `coerceHifz` and `mergeHifz`, v2.42.0:src/quran/hifz.ts).
   * It does not cut or join portions; it rebuilds the preferences.
   */
  const through242 = (s: HifzState, change?: Partial<HifzState>): HifzState => {
    const cap = s.cap === 7 || s.cap === 14 || s.cap === 30 ? s.cap : undefined;
    const budget = s.budget === undefined ? undefined : Math.max(1, Math.min(20, Math.round(s.budget)));
    return {
      portions: s.portions.map(({ missed: _m, ...p }) => ({ ...p, interval: Math.min(30, p.interval) })),
      ...(s.removed ? { removed: s.removed } : {}),
      ...(cap !== undefined ? { cap } : {}),
      ...(budget !== undefined ? { budget } : {}),
      ...(s.prefsUpdatedAt ? { prefsUpdatedAt: s.prefsUpdatedAt } : {}),
      ...change,
    };
  };

  it('a round trip through an older build loses nothing here', () => {
    let s: HifzState = { ...juz30(), rev: HIFZ_REV };
    s = setDays(s, [1, 3, 5], TODAY, NOW + 1);
    s = setCap(s, 20, TODAY, NOW + 2);
    s = setBudget(s, 1.5, NOW + 3);
    s = pauseHifz(s, TODAY, NOW + 4);
    s = { ...s, portions: s.portions.map((p, k) => (k === 0 ? { ...p, missed: [p.start] } : p)) };
    const old = through242(s);
    expect(old.days).toBeUndefined();
    // Either way round, it is still what it was.
    expect(mergeHifz(s, old)).toEqual(s);
    expect(mergeHifz(old, s)).toEqual(s);
  });

  it('a cycle changed on the older device arrives; the days and the pause it never knew of stay', () => {
    let s: HifzState = { ...juz30(), rev: HIFZ_REV };
    s = pauseHifz(setDays(s, [1, 3, 5], TODAY, NOW + 1), TODAY, NOW + 2);
    const old = through242(s, { cap: 14, prefsUpdatedAt: NOW + 50 });
    for (const m of [mergeHifz(s, old)!, mergeHifz(old, s)!]) {
      expect(m.cap).toBe(14);
      expect(m.days).toEqual([1, 3, 5]);
      expect(m.pausedAt).toBe(TODAY);
      expect(m.rev).toBe(HIFZ_REV);
      // Nothing waits longer than the cycle that arrived.
      expect(m.portions.every(p => p.interval <= 14)).toBe(true);
    }
    // Between two builds that both know them, the newer preferences are simply the newer.
    const cleared = { ...setDays(resumeHifz(s, TODAY, NOW + 60), null, TODAY, NOW + 61), rev: HIFZ_REV };
    expect(mergeHifz(s, cleared)!.days).toBeUndefined();
    expect(mergeHifz(s, cleared)!.pausedAt).toBeUndefined();
  });

  it('what the older device marks or joins is cut to the grid here, the same on every device', () => {
    const s: HifzState = { ...markSurah(EMPTY_HIFZ, 67, TODAY, NOW, 'known'), rev: HIFZ_REV };
    expect(s.portions).toHaveLength(2);
    // 2.42.0 marks a whole surah as one portion…
    const whole: HifzPortion = {
      id: 'k',
      start: ayahIndexOf(68, 1),
      end: ayahIndexOf(68, 52),
      interval: 30,
      due: addDays(TODAY, 9),
      reviews: [],
      memorisedAt: NOW + 5,
      updatedAt: NOW + 5,
    };
    // …and "memorised up to here" there joins this build's two portions of
    // al-Mulk into one, with a tombstone for the other.
    const [a, b] = s.portions;
    const joined: HifzPortion = { ...a, end: b.end, updatedAt: NOW + 6 };
    const old = through242({ portions: [joined, whole], removed: [{ id: b.id, at: NOW + 6 }], prefsUpdatedAt: s.prefsUpdatedAt });
    const m1 = mergeHifz(s, old)!;
    const m2 = mergeHifz(old, s)!;
    expect(m1).toEqual(m2);
    // Al-Mulk is two portions again (a new id for the second: the old one was removed there)…
    const mulk = m1.portions.filter(p => portionSpan(p).surah === 67);
    expect(mulk.map(p => p.id)).toEqual([a.id, `${a.id}.1`]);
    // …al-Qalam is cut by the page, and it all stays put on the next round.
    expect(m1.portions.filter(p => portionSpan(p).surah === 68).length).toBeGreaterThan(1);
    expect(mergeHifz(m1, through242(m1))).toEqual(m1);
    expect(mergeHifz(m1, old)).toEqual(m1);
  });
});

describe('a row’s name', () => {
  // The default strings, filled in: enough to read the names by.
  const t = ((_k: string, o: Record<string, unknown>) =>
    String(o.defaultValue).replace(/\{\{(\w+)\}\}/g, (_m, k) => String(o[k]))) as never;
  const run = (from: [number, number], to: [number, number]) => ({
    portions: [{ id: 'a' }, { id: 'b' }] as never,
    start: ayahIndexOf(...from),
    end: ayahIndexOf(...to),
    pages: 1,
  });
  it('names each end by itself: a whole surah without its last ayah’s number', () => {
    expect(hifzRunName(run([72, 14], [73, 20]), t, 'en')).toBe('Al-Jinn 14 – Al-Muzzammil');
    expect(hifzRunName(run([112, 1], [114, 6]), t, 'en')).toBe('Al-Ikhlas – An-Nas');
    expect(hifzRunName(run([74, 1], [74, 18]), t, 'en')).toBe('Al-Muddaththir 1–18');
    expect(hifzRunName(run([72, 1], [73, 10]), t, 'en')).toBe('Al-Jinn – Al-Muzzammil 10');
    expect(hifzRunName(run([78, 1], [114, 6]), t, 'en')).toBe("Juz' 30");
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
  const t = (_k: string, o: { defaultValue: string; count: number }) => o.defaultValue.replace('{{count}}', String(o.count));
  it('names the surahs and the ayahs', () => {
    expect(hifzStockLine({ surahs: 2, ayahs: 10 }, t)).toBe('2 surahs · 10 ayahs by heart');
  });
  it('leaves out "0 surahs" when only a stretch is held', () => {
    expect(hifzStockLine({ surahs: 0, ayahs: 7 }, t)).toBe('7 ayahs by heart');
  });
});
