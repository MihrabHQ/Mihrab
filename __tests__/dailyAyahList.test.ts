/**
 * The ayah of the day's list, and the day it gives (src/quran/dailyAyah.ts,
 * docs/daily-cards-plan.md §1).
 *
 * The list's own checks run on whatever `src/quran/daily-list.json` holds,
 * so they hold the moment picks arrive. The day's behaviour is tested on a
 * list made here, so it is tested before there are any picks.
 */
import * as fs from 'fs';
import * as path from 'path';
import LIST from '../src/quran/daily-list.json';
import {
  anyAyahOfTheDay,
  dailyAyahPick,
  dailyAyahUnit,
  MAX_UNIT,
  verseOfTheDayRef,
  type DailyAyahPick,
} from '../src/quran/dailyAyah';
import { SURAHS } from '../src/quran/quran';
import { verseOfTheDayRef as viaSearch } from '../src/quran/search';

const picks = LIST.picks as unknown as DailyAyahPick[];
const ayahCount = (s: number) => SURAHS[s - 1].ayahCount;

describe('the list as written', () => {
  it('is what the script writes from the picks', () => {
    // The generator's own --check, run here so a hand edit fails the suite.
    const { execFileSync } = require('child_process') as typeof import('child_process');
    expect(() => execFileSync('node', [path.join(__dirname, '..', 'scripts', 'quran', 'daily-list.js'), '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('names real ayat, each once, each with a known area', () => {
    const seen = new Set<string>();
    for (const p of picks) {
      const id = `${p.s}:${p.a}`;
      expect(seen.has(id)).toBe(false);
      seen.add(id);
      expect(p.s).toBeGreaterThanOrEqual(1);
      expect(p.s).toBeLessThanOrEqual(114);
      expect(p.a).toBeGreaterThanOrEqual(1);
      expect(p.a).toBeLessThanOrEqual(ayahCount(p.s));
      expect(LIST.areas).toContain(p.area);
    }
  });

  it('keeps every unit inside its surah, around its anchor, and within the cap', () => {
    for (const p of picks) {
      const [from, to] = p.unit ?? [p.a, p.a];
      expect(from).toBeGreaterThanOrEqual(1);
      expect(to).toBeLessThanOrEqual(ayahCount(p.s));
      expect(from <= p.a && p.a <= to).toBe(true);
      expect(to - from + 1).toBeLessThanOrEqual(MAX_UNIT);
      // §1.7: al-Fātiḥah's basmalah has no ayah of its own in four riwāyāt.
      expect(p.s === 1 && from === 1).toBe(false);
    }
  });

  it('carries only tafsir groups that contain the anchor', () => {
    for (const p of picks) {
      for (const g of Object.values(p.groups ?? {})) {
        expect(g[0] <= p.a && p.a <= g[1]).toBe(true);
      }
    }
  });

  it('is unreviewed until Hassan says otherwise, and the picks file is the only place that says it', () => {
    const file = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'quran', 'daily-picks.json'), 'utf8'));
    expect(LIST.reviewed).toBe(file.reviewed === true);
  });
});

describe('the day', () => {
  const made: DailyAyahPick[] = [
    { s: 94, a: 5, unit: [5, 6], area: 'hope' },
    { s: 13, a: 28, area: 'remembrance' },
    { s: 49, a: 13, area: 'character' },
    { s: 14, a: 7, area: 'gratitude' },
    { s: 3, a: 190, unit: [190, 191], area: 'signs' },
    { s: 39, a: 53, area: 'mercy' },
  ];

  it('is the same pick all day, whatever the hour', () => {
    expect(dailyAyahPick(new Date(2027, 2, 9, 0, 0, 1), made)).toBe(dailyAyahPick(new Date(2027, 2, 9, 23, 59, 59), made));
  });

  it('shows every pick once in each cycle', () => {
    const start = new Date(2026, 0, 1);
    for (let c = 0; c < 4; c++) {
      const seen = new Set<DailyAyahPick>();
      for (let d = 0; d < made.length; d++) {
        seen.add(dailyAyahPick(new Date(start.getFullYear(), 0, 1 + c * made.length + d), made)!);
      }
      expect(seen.size).toBe(made.length);
    }
  });

  it('never gives two days running the same area, when the areas allow it', () => {
    for (let d = 0; d < 200; d++) {
      const a = dailyAyahPick(new Date(2026, 0, 1 + d), made)!;
      const b = dailyAyahPick(new Date(2026, 0, 2 + d), made)!;
      expect(a.area).not.toBe(b.area);
    }
  });

  it('is nothing for an empty list', () => {
    expect(dailyAyahPick(new Date(), [])).toBeNull();
  });

  it('gives the verse of the day from the list, or the old pick while the list is empty', () => {
    const day = new Date(2027, 4, 20);
    const ref = verseOfTheDayRef(day);
    if (picks.length) {
      expect(picks.some(p => p.s === ref.surah && p.a === ref.ayah)).toBe(true);
    } else {
      expect(ref).toEqual(anyAyahOfTheDay(day));
    }
    // Its callers import it from search.ts, where it always lived.
    expect(viaSearch(day)).toEqual(ref);
  });

  it('keeps the old pick exactly as it was', () => {
    // Worked out independently of this code, from the algorithm as it stood
    // in search.ts until 2026-12-15 and the bundled ayah counts.
    expect(anyAyahOfTheDay(new Date(2026, 6, 4))).toEqual({ surah: 75, ayah: 35 });
    expect(anyAyahOfTheDay(new Date(2026, 11, 15))).toEqual({ surah: 16, ayah: 63 });
    expect(anyAyahOfTheDay(new Date(2027, 0, 1))).toEqual({ surah: 66, ayah: 8 });
    expect(anyAyahOfTheDay(new Date(2027, 4, 20, 23, 59))).toEqual({ surah: 26, ayah: 124 });
  });
});

describe('the unit a tafsir edition gives', () => {
  const pick: DailyAyahPick = { s: 93, a: 5, unit: [4, 5], area: 'hope', groups: { wide: [1, 11], near: [3, 6] } };

  it('is the pick\'s unit with no edition, or one that does not group', () => {
    expect(dailyAyahUnit(pick)).toEqual({ from: 4, to: 5, offered: true });
    expect(dailyAyahUnit(pick, 'other')).toEqual({ from: 4, to: 5, offered: true });
  });

  it('is the union with the edition\'s group, never less than either', () => {
    expect(dailyAyahUnit(pick, 'near')).toEqual({ from: 3, to: 6, offered: true });
  });

  it('is not offered when the union is over the cap', () => {
    expect(dailyAyahUnit(pick, 'wide')).toEqual({ from: 1, to: 11, offered: false });
  });
});
