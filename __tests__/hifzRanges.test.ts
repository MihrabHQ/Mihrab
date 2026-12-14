/**
 * Several ranges of one surah by heart (#157, src/quran/hifz.ts).
 *
 * A surah is often memorised in pieces that do not meet. The schedule has
 * always kept portions that way (a portion is a stretch of one page); what
 * was missing was the reader's side of it: adding a range beside another
 * without the first being taken out, seeing the ranges as ranges, and
 * taking one out — or the middle of one — without losing the rest.
 *
 * Held here: every way two ranges can stand to each other (apart, meeting,
 * overlapping, one inside the other, on one page or across many), that
 * nothing outside a range is ever touched by marking or unmarking it, that
 * what is left of a cut portion is as known as it was, and that two
 * devices that each added or cut ranges arrive at the same stock.
 */
import {
  EMPTY_HIFZ,
  ayahRangeOf,
  coerceHifz,
  hifzStock,
  isWeak,
  markAyahs,
  markSurah,
  mergeHifz,
  portionAt,
  portionsOfSurah,
  rangeEndingAt,
  restorePortions,
  reviewPortion,
  runsOf,
  surahMemorised,
  stockBySurah,
  surahRanges,
  surahShare,
  todaysRevision,
  unmarkAyahs,
  unmarkFrom,
  weakInterval,
  setCap,
  resumeHifz,
  pauseHifz,
  strandOf,
  capOf,
  unmarkSurah,
  type HifzAyahRange,
  type HifzState,
} from '../src/quran/hifz';
import { hifzAyahsName, hifzElsewhereInSurah, hifzPortionName, hifzRunName } from '../src/quran/hifzLabels';
import { ayahCount, ayahIndexOf } from '../src/quran/ayahIndex';
import { sameHifzCell } from '../src/quran/hifzPages';

const TODAY = '2026-12-11';
const NOW = new Date(2026, 11, 11, 12).getTime();
const r = (from: number, to: number): HifzAyahRange => ({ from, to });
const pairs = (s: HifzState, surah: number) => surahRanges(s, surah).map(x => [x.from, x.to]);
const add = (s: HifzState, surah: number, from: number, to: number, at = NOW, as: 'known' | 'weak' | 'learning' = 'known') =>
  markAyahs(s, surah, r(from, to), TODAY, at, as);
const held = (s: HifzState, surah: number) => {
  const out: number[] = [];
  for (let a = 1; a <= ayahCount(surah); a++) if (portionAt(s, surah, a)) out.push(a);
  return out;
};
const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k);
/** No two portions overlap, none crosses a cell of the grid, and none shares an id. */
const sound = (s: HifzState) => {
  const ps = [...s.portions].sort((a, b) => a.start - b.start);
  expect(new Set(ps.map(p => p.id)).size).toBe(ps.length);
  ps.forEach((p, k) => {
    expect(p.end).toBeGreaterThanOrEqual(p.start);
    expect(sameHifzCell(p.start, p.end)).toBe(true);
    if (k > 0) expect(p.start).toBeGreaterThan(ps[k - 1].end);
    for (const m of p.missed ?? []) expect(m >= p.start && m <= p.end).toBe(true);
  });
};
const t = (_k: string, o: { defaultValue: string } & Record<string, unknown>) =>
  o.defaultValue.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => String(o[name]));

describe('ranges of a surah', () => {
  it('the reporter’s case: 1–15, 20–30 and 100–150 of one surah, each added beside the others', () => {
    let s = add(EMPTY_HIFZ, 2, 1, 15);
    s = add(s, 2, 20, 30, NOW + 1);
    s = add(s, 2, 100, 150, NOW + 2);
    expect(pairs(s, 2)).toEqual([
      [1, 15],
      [20, 30],
      [100, 150],
    ]);
    expect(held(s, 2)).toEqual([...span(1, 15), ...span(20, 30), ...span(100, 150)]);
    expect(hifzStock(s).ayahs).toBe(15 + 11 + 51);
    expect(surahShare(s, 2)).toBeCloseTo(77 / 286, 6);
    expect(surahMemorised(s, 2)).toBe(false);
    sound(s);
  });

  it('adding a range touches nothing outside it', () => {
    // Being learned: the portions already there are the very same objects.
    const a = add(EMPTY_HIFZ, 2, 1, 15, NOW, 'learning');
    const b = add(a, 2, 100, 150, NOW + 5, 'learning');
    for (const p of a.portions) expect(b.portions).toContain(p);
    // Known for long: the rota is laid again with the new pages in it, which
    // may give a portion another day — and changes nothing else about it.
    const k = add(EMPTY_HIFZ, 2, 1, 15);
    const l = add(k, 2, 100, 150, NOW + 5);
    for (const p of k.portions) {
      expect(l.portions.find(q => q.id === p.id)).toMatchObject({ start: p.start, end: p.end, interval: p.interval, reviews: p.reviews });
    }
  });

  it('two ranges on one page are two portions, each with a day of its own, and two rows', () => {
    // An-Naba is a page and a half; 1–10 and 20–30 lie on its first page.
    let s = add(EMPTY_HIFZ, 78, 1, 10);
    s = add(s, 78, 20, 30, NOW + 1);
    expect(s.portions).toHaveLength(2);
    expect(sameHifzCell(s.portions[0].start, s.portions[1].start)).toBe(true);
    const runs = runsOf(s.portions);
    expect(runs).toHaveLength(2);
    expect(runs.map(x => hifzRunName(x, t as never, 'en'))).toEqual(['An-Naba 1–10', 'An-Naba 20–30']);
    // One of them recited: the other's day does not move.
    const other = s.portions[1];
    const after = reviewPortion(s, s.portions[0].id, 'fine', TODAY, NOW + 10);
    expect(after.portions.find(p => p.id === other.id)).toBe(other);
  });

  it('a range that meets one held joins it; one that leaves a gap of a single ayah does not', () => {
    let s = add(EMPTY_HIFZ, 78, 1, 10);
    s = add(s, 78, 12, 20, NOW + 1);
    expect(pairs(s, 78)).toEqual([
      [1, 10],
      [12, 20],
    ]);
    s = add(s, 78, 11, 11, NOW + 2);
    expect(pairs(s, 78)).toEqual([[1, 20]]);
    expect(s.portions).toHaveLength(1);
    sound(s);
  });

  it('overlapping, inside, and around: the result is the union, whatever the order', () => {
    const ways: Array<Array<[number, number]>> = [
      [
        [5, 15],
        [10, 25],
      ],
      [
        [10, 25],
        [5, 15],
      ],
      [
        [5, 25],
        [10, 12],
      ],
      [
        [10, 12],
        [5, 25],
      ],
      [
        [5, 9],
        [20, 25],
        [8, 21],
      ],
    ];
    for (const way of ways) {
      let s: HifzState = EMPTY_HIFZ;
      way.forEach(([a, b], k) => {
        s = add(s, 78, a, b, NOW + k);
      });
      expect(pairs(s, 78)).toEqual([[5, 25]]);
      sound(s);
    }
  });

  it('a range already held, added again, changes nothing at all', () => {
    const a = add(add(EMPTY_HIFZ, 2, 1, 15), 2, 20, 30, NOW + 1);
    expect(add(a, 2, 20, 30, NOW + 99)).toBe(a);
    expect(add(a, 2, 3, 9, NOW + 99)).toBe(a);
  });

  it('a long range is a portion a page and still one range; a second range pages away is another', () => {
    let s = add(EMPTY_HIFZ, 2, 1, 100);
    expect(s.portions.length).toBeGreaterThan(10);
    expect(pairs(s, 2)).toEqual([[1, 100]]);
    s = add(s, 2, 200, 286, NOW + 1);
    expect(pairs(s, 2)).toEqual([
      [1, 100],
      [200, 286],
    ]);
    sound(s);
  });

  it('the ranges that fill a surah make it whole, and the whole surah is one range', () => {
    let s = add(EMPTY_HIFZ, 78, 1, 10);
    s = add(s, 78, 21, 40, NOW + 1);
    expect(surahMemorised(s, 78)).toBe(false);
    s = add(s, 78, 11, 20, NOW + 2);
    expect(surahMemorised(s, 78)).toBe(true);
    expect(pairs(s, 78)).toEqual([[1, 40]]);
    expect(pairs(markSurah(EMPTY_HIFZ, 112, TODAY, NOW), 112)).toEqual([[1, 4]]);
  });

  it('ranges stop at the surah: its neighbours held whole do not lengthen them', () => {
    let s = markSurah(EMPTY_HIFZ, 113, TODAY, NOW);
    s = add(s, 114, 1, 3, NOW + 1);
    s = add(s, 112, 2, 4, NOW + 2);
    expect(pairs(s, 114)).toEqual([[1, 3]]);
    expect(pairs(s, 112)).toEqual([[2, 4]]);
    expect(pairs(s, 113)).toEqual([[1, 5]]);
    expect(pairs(s, 111)).toEqual([]);
  });

  it('a single ayah is a range, and is named as one ayah', () => {
    const s = add(EMPTY_HIFZ, 2, 255, 255);
    expect(pairs(s, 2)).toEqual([[255, 255]]);
    expect(hifzPortionName(s.portions[0], t as never, 'en')).toBe('Al-Baqarah 255');
  });
});

describe('a stretch of a surah, named', () => {
  it('is the surah when it is all of it, one ayah when it is one, a range otherwise', () => {
    expect(hifzAyahsName(112, 1, 4, t as never, 'en')).toBe('Al-Ikhlas');
    expect(hifzAyahsName(2, 38, 38, t as never, 'en')).toBe('Al-Baqarah 38');
    expect(hifzAyahsName(2, 1, 15, t as never, 'en')).toBe('Al-Baqarah 1–15');
  });

  it('is what every place that names a stretch uses: none builds "38–38" for itself', () => {
    const fs = require('fs');
    const path = require('path');
    for (const f of [
      'src/quran/recite/mushafReview.tsx',
      'src/quran/mushaf/AyahActionSheet.tsx',
      'src/screens/quran/HifzEntry.tsx',
      'src/screens/quran/TranslationSurahScreen.tsx',
    ]) {
      const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8') as string;
      expect(src).toContain('hifzAyahsName(');
      expect(src).not.toContain("t('hifz.range'");
    }
  });
});

describe('taking ranges out', () => {
  const three = () => add(add(add(EMPTY_HIFZ, 2, 1, 15), 2, 20, 30, NOW + 1), 2, 100, 150, NOW + 2);

  it('one range out leaves the others exactly as they were', () => {
    const a = three();
    const b = unmarkAyahs(a, 2, r(20, 30), NOW + 10);
    expect(pairs(b, 2)).toEqual([
      [1, 15],
      [100, 150],
    ]);
    const kept = a.portions.filter(p => p.end < ayahIndexOf(2, 20) || p.start > ayahIndexOf(2, 30));
    // Old stock taken away closes the rota, which may move a day; nothing else of a portion changes.
    for (const p of kept) expect(b.portions.find(q => q.id === p.id)).toMatchObject({ start: p.start, end: p.end, reviews: p.reviews });
    sound(b);
  });

  it('the middle of a range out makes two ranges, both as known as the one was', () => {
    let s = add(EMPTY_HIFZ, 78, 1, 30, NOW, 'learning');
    s = reviewPortion(s, s.portions[0].id, 'fine', TODAY, NOW + 1, [ayahIndexOf(78, 5), ayahIndexOf(78, 25)]);
    const was = s.portions[0];
    s = unmarkAyahs(s, 78, r(11, 20), NOW + 2);
    expect(pairs(s, 78)).toEqual([
      [1, 10],
      [21, 30],
    ]);
    const [head, tail] = s.portions;
    expect(head.id).toBe(was.id);
    expect(tail.id).not.toBe(was.id);
    for (const p of [head, tail]) {
      expect(p).toMatchObject({ interval: was.interval, due: was.due, memorisedAt: was.memorisedAt });
      expect(p.reviews).toEqual(was.reviews);
    }
    // Each keeps the ayahs missed in ITS part, and neither one the other's.
    expect(head.missed).toEqual([ayahIndexOf(78, 5)]);
    expect(tail.missed).toEqual([ayahIndexOf(78, 25)]);
    sound(s);
  });

  it('cutting away the ayahs that were missed leaves a portion that is not weak for them', () => {
    let s = add(EMPTY_HIFZ, 78, 1, 30, NOW, 'learning');
    s = reviewPortion(s, s.portions[0].id, 'fine', TODAY, NOW + 1, [ayahIndexOf(78, 28)]);
    expect(isWeak(s.portions[0])).toBe(true);
    s = unmarkAyahs(s, 78, r(21, 30), NOW + 2);
    expect(s.portions[0].missed).toBeUndefined();
    expect(isWeak(s.portions[0])).toBe(false);
  });

  it('a join keeps what was missed in either part', () => {
    let s = add(EMPTY_HIFZ, 78, 1, 10, NOW, 'learning');
    s = add(s, 78, 12, 20, NOW + 1, 'learning');
    const second = s.portions[1];
    s = reviewPortion(s, second.id, 'fine', TODAY, NOW + 2, [ayahIndexOf(78, 15)]);
    s = add(s, 78, 11, 11, NOW + 3, 'learning');
    expect(s.portions).toHaveLength(1);
    expect(s.portions[0].missed).toEqual([ayahIndexOf(78, 15)]);
    expect(s.portions[0].memorisedAt).toBe(NOW);
    sound(s);
  });

  it('a range out that takes in parts of two ranges and all of a third', () => {
    const b = unmarkAyahs(three(), 2, r(10, 120), NOW + 10);
    expect(pairs(b, 2)).toEqual([
      [1, 9],
      [121, 150],
    ]);
    sound(b);
  });

  it('taking out what is not held changes nothing', () => {
    const a = three();
    expect(unmarkAyahs(a, 2, r(40, 90), NOW + 10)).toBe(a);
    expect(unmarkAyahs(a, 3, r(1, 200), NOW + 10)).toBe(a);
  });

  it('the whole surah out takes every range of it and nothing of its neighbours', () => {
    let s = three();
    s = markSurah(s, 1, TODAY, NOW + 3, 'known');
    s = add(s, 3, 1, 10, NOW + 4);
    s = unmarkSurah(s, 2, NOW + 10);
    expect(pairs(s, 2)).toEqual([]);
    expect(pairs(s, 1)).toEqual([[1, 7]]);
    expect(pairs(s, 3)).toEqual([[1, 10]]);
  });

  it('undo brings back a range taken out whole, and a range cut in the middle, with the schedule it had', () => {
    let s = add(EMPTY_HIFZ, 78, 1, 30, NOW, 'learning');
    s = add(s, 78, 35, 40, NOW + 1, 'learning');
    s = reviewPortion(s, s.portions[0].id, 'fluent', TODAY, NOW + 2);
    const before = portionsOfSurah(s, 78);
    // Cut in the middle.
    const cut = unmarkAyahs(s, 78, r(11, 20), NOW + 3);
    const back = restorePortions(cut, before, TODAY, NOW + 4);
    expect(pairs(back, 78)).toEqual([
      [1, 30],
      [35, 40],
    ]);
    expect(back.portions[0]).toMatchObject({ id: before[0].id, interval: before[0].interval, due: before[0].due });
    expect(back.portions[0].reviews).toEqual(before[0].reviews);
    // Taken out whole.
    const gone = unmarkAyahs(s, 78, r(35, 40), NOW + 3);
    const again = restorePortions(gone, before, TODAY, NOW + 4);
    expect(pairs(again, 78)).toEqual([
      [1, 30],
      [35, 40],
    ]);
    expect(again.portions[1]).toMatchObject({ id: before[1].id, due: before[1].due });
    // Nothing gone: nothing done.
    expect(restorePortions(s, before, TODAY, NOW + 4)).toBe(s);
    sound(back);
    sound(again);
  });
});

describe('"not by heart from here"', () => {
  it('ends the RANGE, across its pages, not the page the ayah is on', () => {
    let s = add(EMPTY_HIFZ, 2, 1, 100);
    s = add(s, 2, 200, 220, NOW + 1);
    expect(s.portions.length).toBeGreaterThan(10);
    s = unmarkFrom(s, 2, 40, NOW + 2);
    expect(pairs(s, 2)).toEqual([
      [1, 39],
      [200, 220],
    ]);
    sound(s);
  });
  it('from a range’s first ayah takes the range, and nothing of the next surah though it follows on', () => {
    let s = markSurah(EMPTY_HIFZ, 113, TODAY, NOW);
    s = markSurah(s, 114, TODAY, NOW + 1);
    s = unmarkFrom(s, 113, 1, NOW + 2);
    expect(pairs(s, 113)).toEqual([]);
    expect(pairs(s, 114)).toEqual([[1, 6]]);
  });
  it('on an ayah that is not held does nothing', () => {
    const s = add(EMPTY_HIFZ, 2, 1, 15);
    expect(unmarkFrom(s, 2, 16, NOW + 1)).toBe(s);
  });
});

describe('known, but weakly', () => {
  it('goes into the recent strand: not daily, not left a whole cycle', () => {
    const s = add(EMPTY_HIFZ, 78, 1, 30, NOW, 'weak');
    expect(s.portions[0].interval).toBe(7);
    expect(strandOf(s.portions[0], capOf(s))).toBe('recent');
    expect(todaysRevision(s, '2026-12-12').due).toHaveLength(1);
  });
  it('pages marked together are laid a day apart across the step, none later than it', () => {
    const s = add(EMPTY_HIFZ, 2, 1, 141, NOW, 'weak');
    const days = s.portions.map(p => p.due);
    expect(new Set(days).size).toBe(7);
    expect([...days].sort()[0]).toBe('2026-12-12');
    expect([...days].sort().pop()).toBe('2026-12-18');
  });
  it('the step follows the cycle: a week on thirty days, three days on a week', () => {
    expect([30, 14, 10, 7, 3].map(weakInterval)).toEqual([7, 7, 7, 3, 1]);
  });
  it('leaves the old stock’s rota alone', () => {
    const a = add(EMPTY_HIFZ, 78, 1, 40);
    const b = add(a, 67, 1, 30, NOW + 1, 'weak');
    for (const p of a.portions) expect(b.portions).toContain(p);
  });
});

describe('the stock by surah', () => {
  it('is one row a surah in the muṣḥaf’s order, with its ranges, its share and its soonest day', () => {
    let s = add(EMPTY_HIFZ, 78, 1, 10, NOW, 'learning');
    s = add(s, 2, 100, 150, NOW + 1);
    s = add(s, 2, 1, 15, NOW + 2);
    s = markSurah(s, 112, TODAY, NOW + 3, 'known');
    const rows = stockBySurah(s);
    expect(rows.map(x => x.surah)).toEqual([2, 78, 112]);
    expect(rows[0]).toMatchObject({ ranges: [r(1, 15), r(100, 150)], held: 66, total: 286 });
    expect(rows[1]).toMatchObject({ ranges: [r(1, 10)], held: 10, total: 40 });
    expect(rows[2]).toMatchObject({ held: 4, total: 4 });
    for (const row of rows) {
      const days = portionsOfSurah(s, row.surah).map(p => p.due).sort();
      expect(row.soonest.due).toBe(days[0]);
    }
    expect(stockBySurah(EMPTY_HIFZ)).toEqual([]);
  });
});

describe('a surah as a line', () => {
  const { stripPieces } = require('../src/quran/HifzRangeStrip');
  it('is held and not held in turn, by length, from the first ayah to the last', () => {
    expect(stripPieces([r(1, 15), r(20, 30), r(100, 150)], 286)).toEqual([
      { held: true, length: 15 },
      { held: false, length: 4 },
      { held: true, length: 11 },
      { held: false, length: 69 },
      { held: true, length: 51 },
      { held: false, length: 136 },
    ]);
    expect(stripPieces([], 7)).toEqual([{ held: false, length: 7 }]);
    expect(stripPieces([r(1, 7)], 7)).toEqual([{ held: true, length: 7 }]);
    expect(stripPieces([r(3, 7)], 7)).toEqual([
      { held: false, length: 2 },
      { held: true, length: 5 },
    ]);
  });
});

describe('what the reader types', () => {
  it('orders the two ends and keeps them inside the surah', () => {
    expect(ayahRangeOf(2, 30, 20)).toEqual(r(20, 30));
    expect(ayahRangeOf(2, 0, 9999)).toEqual(r(1, 286));
    expect(ayahRangeOf(114, 4, 4)).toEqual(r(4, 4));
  });
  it('one end left empty means the surah’s own end; both empty is no range', () => {
    expect(ayahRangeOf(2, null, 15)).toEqual(r(1, 15));
    expect(ayahRangeOf(2, 280, null)).toEqual(r(280, 286));
    expect(ayahRangeOf(2, null, null)).toBeNull();
    expect(ayahRangeOf(2, NaN, NaN)).toBeNull();
  });
});

describe('opened from an ayah in the reader', () => {
  it('offers from the surah’s first ayah when nothing is held before it', () => {
    expect(rangeEndingAt(EMPTY_HIFZ, 2, 30)).toEqual(r(1, 30));
  });
  it('offers from the ayah after the last range held before it, not over that range and not over the gap’s far side', () => {
    const s = add(add(EMPTY_HIFZ, 2, 1, 15), 2, 100, 150, NOW + 1);
    expect(rangeEndingAt(s, 2, 30)).toEqual(r(16, 30));
    expect(rangeEndingAt(s, 2, 160)).toEqual(r(151, 160));
    expect(rangeEndingAt(s, 2, 16)).toEqual(r(16, 16));
  });
  it('on an ayah already held, names that ayah', () => {
    const s = add(EMPTY_HIFZ, 2, 1, 15);
    expect(rangeEndingAt(s, 2, 9)).toEqual(r(9, 9));
  });
  it('another surah’s ranges do not come into it', () => {
    const s = markSurah(EMPTY_HIFZ, 1, TODAY, NOW);
    expect(rangeEndingAt(s, 2, 5)).toEqual(r(1, 5));
  });
});

describe('the reader’s ayah sheet', () => {
  const read = (f: string) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8') as string;
  const sheet = read('src/quran/mushaf/AyahActionSheet.tsx');

  it('has a row that closes the sheet and pushes the Hifz page on the surah’s ranges, as a stretch being learned', () => {
    expect(sheet).toContain('testID="sheet-hifz-ranges"');
    expect(sheet).toContain("const ranges = { surah, ...rangeEndingAt(state.hifz ?? { portions: [] }, surah, ayah), as: 'learning' as const };");
    expect(sheet).toContain("navigation.dispatch(StackActions.push('Hifz', { ranges }));");
  });

  it('does not draw the ranges over itself: inside this sheet’s modal a press on Add landed on the field above it', () => {
    expect(sheet).not.toContain('<HifzRangesSheet');
  });

  it('offers the rows on an ayah that is held and on one that is not', () => {
    // After the held / not-held branches, not inside either.
    const row = sheet.indexOf('testID="sheet-hifz-ranges"');
    const branches = sheet.indexOf("action={t('recite.memoriseStart', 'Start')}");
    expect(row).toBeGreaterThan(branches);
    expect(sheet.slice(branches, row)).toContain('</>\n          )}');
    expect(sheet.slice(branches, row)).toContain('testID="sheet-hifz-from-here"');
  });

  it('"Memorised from here to…" waits on the page for the other end, and the range picked is marked as being learned', () => {
    expect(sheet).toContain("startRangePick(surah, ayah, 'hifz');\n                onClose();");
    expect(sheet).toContain("if (picked.purpose === 'hifz') setHifzPick({ from: picked.from, to: picked.to });");
    expect(sheet).toContain('updateHifz(prev => markRange(prev, ayahIndexOf(surah, picked.from), ayahIndexOf(surah, picked.to), dayOf(now), now));');
  });

  it('the page draws the ranges outside its scroll view, which would take a tap on Add to close the keyboard', () => {
    const page = read('src/screens/quran/HifzScreen.tsx');
    expect(page.indexOf('<HifzRangesSheet request={part}')).toBeGreaterThan(page.indexOf('</ScrollView>'));
  });
});

describe('picking a range’s end on the page', () => {
  const { startRangePick, takeRangePick, getRangePick, cancelRangePick } = require('../src/quran/audio/rangePick');
  afterEach(() => cancelRangePick());

  it('says what the range is for, and is in page order whichever end was tapped first', () => {
    startRangePick(2, 30, 'hifz');
    expect(getRangePick()).toMatchObject({ surah: 2, from: 30, purpose: 'hifz' });
    expect(takeRangePick(2, 20)).toEqual({ from: 20, to: 30, purpose: 'hifz' });
    expect(getRangePick()).toBeNull();
  });
  it('is for playing unless said otherwise', () => {
    startRangePick(2, 5);
    expect(takeRangePick(2, 9)).toEqual({ from: 5, to: 9, purpose: 'play' });
  });
  it('a tap in another surah is not its other end', () => {
    startRangePick(2, 5, 'hifz');
    expect(takeRangePick(3, 9)).toBeNull();
    expect(getRangePick()).not.toBeNull();
  });
});

describe('what is by heart, on the muṣḥaf', () => {
  const { ayahTint, withAlpha, NO_AYAH_TINT } = require('../src/quran/ayahMarks');
  const { HIFZ_COLOR } = require('../src/quran/hifz');
  const base = { accentColor: '#885500', nightMode: false };
  const stock = () => add(add(EMPTY_HIFZ, 2, 1, 15), 2, 20, 30, NOW + 1);

  it('is a ground under the ayahs held, and nothing under the gaps between them', () => {
    const tint = ayahTint({ ...base, held: stock().portions });
    const ground = withAlpha(HIFZ_COLOR, 0.055);
    expect([1, 15, 16, 19, 20, 30, 31].map(a => tint(2, a))).toEqual([ground, ground, null, null, ground, ground, null]);
    expect(tint(1, 1)).toBeNull();
    expect(tint(3, 1)).toBeNull();
  });

  it('is fainter than every mark, and stronger at night as the others are', () => {
    expect(ayahTint({ ...base, nightMode: true, held: stock().portions })(2, 1)).toBe(withAlpha(HIFZ_COLOR, 0.11));
  });

  it('yields to anything else on the ayah: the selection, the reciter, a khatmah mark', () => {
    const tint = ayahTint({ ...base, held: stock().portions, selected: { surah: 2, ayah: 3 }, khatmahPosition: { surah: 2, ayah: 4 } });
    expect(tint(2, 3)).toBe(withAlpha('#885500', 0.18));
    expect(tint(2, 4)).not.toBe(withAlpha(HIFZ_COLOR, 0.055));
    expect(tint(2, 5)).toBe(withAlpha(HIFZ_COLOR, 0.055));
  });

  it('is not there at all with nothing held, or turned off', () => {
    expect(ayahTint({ ...base, held: [] })).toBe(NO_AYAH_TINT);
    expect(ayahTint({ ...base, held: null })).toBe(NO_AYAH_TINT);
    expect(ayahTint(base)).toBe(NO_AYAH_TINT);
  });

  it('the page asks the Hifz itself, and only once a switch on the Hifz page turns it on', () => {
    const surface = require('fs').readFileSync(require('path').join(__dirname, '../src/quran/MushafTextPageSurface.tsx'), 'utf8') as string;
    expect(surface.match(/const heldShown = useQuranPrefs\(\)\.hifzTint === true;/g)).toHaveLength(2);
    expect(surface.match(/^        held,$/gm)).toHaveLength(2);
    const { coerceQuranState, DEFAULT_QURAN_STATE } = require('../src/quran/quranState');
    // Off until asked for: nobody's muṣḥaf changes colour with an update.
    expect(DEFAULT_QURAN_STATE.prefs.hifzTint).toBe(false);
    expect(coerceQuranState({ ...DEFAULT_QURAN_STATE, prefs: { ...DEFAULT_QURAN_STATE.prefs, hifzTint: true } }).prefs.hifzTint).toBe(true);
    const { hifzTint: _absent, ...older } = DEFAULT_QURAN_STATE.prefs;
    expect(coerceQuranState({ ...DEFAULT_QURAN_STATE, prefs: older }).prefs.hifzTint).toBe(false);
  });
});

describe('ranges and the day’s revision', () => {
  it('a range just memorised is asked for tomorrow; one known for long joins the cycle; neither moves the other', () => {
    let s = add(EMPTY_HIFZ, 2, 1, 15, NOW, 'known');
    const known = s.portions.map(p => ({ id: p.id, due: p.due }));
    s = add(s, 2, 20, 30, NOW + 1, 'learning');
    const fresh = s.portions.find(p => p.start === ayahIndexOf(2, 20))!;
    expect(fresh.interval).toBe(1);
    expect(todaysRevision(s, '2026-12-12').due.map(p => p.id)).toContain(fresh.id);
    for (const k of known) expect(s.portions.find(p => p.id === k.id)?.due).toBe(k.due);
  });
});

describe('two devices', () => {
  const base = () => add(EMPTY_HIFZ, 2, 1, 15);

  it('each adds a different range: both are there after the sync, either way round', () => {
    const a = add(base(), 2, 20, 30, NOW + 10);
    const b = add(base(), 2, 100, 150, NOW + 20);
    for (const m of [mergeHifz(a, b)!, mergeHifz(b, a)!]) {
      expect(pairs(m, 2)).toEqual([
        [1, 15],
        [20, 30],
        [100, 150],
      ]);
      sound(m);
    }
  });

  it('each adds a range that overlaps the other’s: one stretch, no ayah held twice', () => {
    const start = base();
    const a = add(start, 2, 20, 26, NOW + 10);
    const b = add(start, 2, 24, 30, NOW + 20);
    const ab = mergeHifz(a, b)!;
    const ba = mergeHifz(b, a)!;
    for (const m of [ab, ba]) {
      expect(pairs(m, 2)).toEqual([
        [1, 15],
        [20, 30],
      ]);
      sound(m);
    }
    expect(ab.portions.map(p => [p.id, p.start, p.end])).toEqual(ba.portions.map(p => [p.id, p.start, p.end]));
    // And it stays so: merged again with either side, nothing comes apart.
    expect(pairs(mergeHifz(ab, a)!, 2)).toEqual(pairs(ab, 2));
    expect(pairs(mergeHifz(ab, b)!, 2)).toEqual(pairs(ab, 2));
  });

  it('one takes a range out while the other adds one elsewhere: the removal holds and the addition arrives', () => {
    const start = add(base(), 2, 20, 30, NOW + 1);
    const a = unmarkAyahs(start, 2, r(20, 30), NOW + 10);
    // OLD stock, added after the removal and before the sync: the rota is
    // laid again there and the removed portions get another day. That used
    // to restamp them, and a portion stamped after its removal came back.
    const b = add(start, 2, 100, 150, NOW + 20, 'known');
    expect(b.portions.some(p => p.end <= ayahIndexOf(2, 30) && p.start >= ayahIndexOf(2, 20) && (p.laidAt ?? 0) > 0)).toBe(true);
    for (const m of [mergeHifz(a, b)!, mergeHifz(b, a)!]) {
      expect(pairs(m, 2)).toEqual([
        [1, 15],
        [100, 150],
      ]);
    }
  });

  it('the app moving a day is not the reader holding the portion: a removal outlasts a rota laid again, a cycle changed, and a pause ended', () => {
    const start = add(add(EMPTY_HIFZ, 78, 1, 40), 67, 1, 30, NOW + 1);
    const gone = unmarkAyahs(start, 78, r(1, 40), NOW + 10);
    const moved: Array<[string, HifzState]> = [
      ['cycle', setCap(start, 14, TODAY, NOW + 20)],
      ['pause', resumeHifz(pauseHifz(start, TODAY, NOW + 20), '2026-12-20', NOW + 30)],
    ];
    for (const [what, other] of moved) {
      // The other device did restamp an-Naba's schedule…
      expect([what, other.portions.filter(p => p.start >= ayahIndexOf(78, 1) && p.end <= ayahIndexOf(78, 40)).every(p => p.updatedAt <= NOW + 1)]).toEqual([what, true]);
      // …and it is still gone after the sync, either way round.
      for (const m of [mergeHifz(gone, other)!, mergeHifz(other, gone)!]) expect([what, pairs(m, 78)]).toEqual([what, []]);
    }
  });

  it('a schedule the app moved reaches the other device: the later-laid copy of the same portion is the one kept', () => {
    const start = add(EMPTY_HIFZ, 78, 1, 40);
    const other = setCap(start, 14, TODAY, NOW + 20);
    const days = (s: HifzState) => s.portions.map(p => [p.id, p.interval, p.due]);
    expect(days(other)).not.toEqual(days(start));
    expect(days(mergeHifz(start, other)!)).toEqual(days(other));
    expect(days(mergeHifz(other, start)!)).toEqual(days(other));
  });

  it('a recitation still outranks a removal made elsewhere before it, and a rota laid elsewhere does not undo the recitation', () => {
    const start = add(EMPTY_HIFZ, 78, 1, 30, NOW, 'learning');
    const id = start.portions[0].id;
    const gone = unmarkAyahs(start, 78, r(1, 30), NOW + 10);
    const recited = reviewPortion(start, id, 'fine', TODAY, NOW + 20);
    for (const m of [mergeHifz(gone, recited)!, mergeHifz(recited, gone)!]) expect(pairs(m, 78)).toEqual([[1, 30]]);
    const laidElsewhere = { ...start, portions: start.portions.map(p => ({ ...p, due: '2027-01-30', laidAt: NOW + 99 })) };
    for (const m of [mergeHifz(laidElsewhere, recited)!, mergeHifz(recited, laidElsewhere)!]) {
      expect(m.portions[0].due).toBe(recited.portions[0].due);
    }
  });

  it('the schedule’s stamp survives the disk', () => {
    const s = setCap(add(EMPTY_HIFZ, 78, 1, 40), 14, TODAY, NOW + 20);
    expect(s.portions.every(p => p.laidAt === NOW + 20)).toBe(true);
    expect(coerceHifz(JSON.parse(JSON.stringify(s)))!.portions.map(p => p.laidAt)).toEqual(s.portions.map(p => p.laidAt));
  });

  it('both cut the same middle out: the stock is the same on each, with no ayah held twice', () => {
    const start = add(EMPTY_HIFZ, 78, 1, 30, NOW, 'learning');
    const a = unmarkAyahs(start, 78, r(11, 20), NOW + 10);
    const b = unmarkAyahs(start, 78, r(11, 20), NOW + 20);
    for (const m of [mergeHifz(a, b)!, mergeHifz(b, a)!]) {
      expect(pairs(m, 78)).toEqual([
        [1, 10],
        [21, 30],
      ]);
      sound(m);
    }
  });

  it('survives the disk: ranges written and read back are the same ranges', () => {
    const s = add(add(add(EMPTY_HIFZ, 2, 1, 15), 2, 20, 30, NOW + 1), 78, 5, 9, NOW + 2);
    const read = coerceHifz(JSON.parse(JSON.stringify(s)))!;
    expect(pairs(read, 2)).toEqual(pairs(s, 2));
    expect(pairs(read, 78)).toEqual([[5, 9]]);
    sound(read);
  });
});

describe('the rest of a surah, outside the sitting (#162)', () => {
  // All of al-Jinn held is two pages: 1–13 (572) and 14–28 (573).
  const jinn = markSurah(EMPTY_HIFZ, 72, '2026-12-01', 1);
  const [first, second] = jinn.portions;
  const later = [first, { ...second, due: '2026-12-03' }];
  const tt = (k: string, o: string | ({ defaultValue: string } & Record<string, unknown>)) =>
    typeof o === 'string' ? o : t(k, o);

  it('is the two pages of the reporter’s al-Jinn', () => {
    expect(jinn.portions.map(p => [p.start, p.end])).toEqual([
      [ayahIndexOf(72, 1), ayahIndexOf(72, 13)],
      [ayahIndexOf(72, 14), ayahIndexOf(72, 28)],
    ]);
  });

  it('names what is held elsewhere and when it comes round', () => {
    expect(hifzElsewhereInSurah(later, 72, [first.id], '2026-12-02', tt as never, 'en')).toBe(
      'The rest of Al-Jinn you know comes round on its own day: 14–28 (Tomorrow).',
    );
    expect(hifzElsewhereInSurah(later, 72, [second.id], '2026-12-02', tt as never, 'en')).toBe(
      'The rest of Al-Jinn you know comes round on its own day: 1–13 (Due today).',
    );
  });

  it('says nothing when the sitting is everything held of the surah', () => {
    expect(hifzElsewhereInSurah(later, 72, [first.id, second.id], '2026-12-02', tt as never, 'en')).toBeNull();
    // Another surah's portions are not this one's.
    expect(hifzElsewhereInSurah(later, 71, [], '2026-12-02', tt as never, 'en')).toBeNull();
  });
});
