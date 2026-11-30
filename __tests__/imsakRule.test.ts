/**
 * The user's Imsak (docs/ramadan-excused-plan.md §4.4, T4).
 *
 * AGENTS.md §1: nothing ships that changes a time without a test that pins
 * it. So: the default ('source') is the very same day, untouched — no one's
 * Imsak moves without a choice; each other rule pins Imsak to minutes
 * before the Fajr shown; nothing but Imsak ever changes; and every place
 * the per-prayer offsets are applied applies the rule too.
 */
jest.unmock('adhan');

import * as fs from 'fs';
import * as path from 'path';
import { applyImsakRule, coerceImsakRule, IMSAK_RULES } from '../src/providers/imsak';
import { applyOffsets } from '../src/settings/prayerOffsets';
import { validateTimings } from '../src/providers/validateTimings';
import { buildProvisionalWeek } from '../src/hooks/usePrayerDay';
import type { TimingsMap } from '../src/types/prayer';

const WITH_IMSAK: TimingsMap = {
  Imsak: '04:52',
  Fajr: '05:02',
  Sunrise: '06:40',
  Dhuhr: '12:10',
  Asr: '15:05',
  Maghrib: '17:41',
  Isha: '19:10',
};
const { Imsak: _drop, ...WITHOUT_IMSAK } = WITH_IMSAK;

describe('the rule', () => {
  test("'source' is the same object, with or without the source's own Imsak", () => {
    expect(applyImsakRule(WITH_IMSAK, 'source')).toBe(WITH_IMSAK);
    expect(applyImsakRule(WITHOUT_IMSAK, 'source')).toBe(WITHOUT_IMSAK);
    expect(applyImsakRule(WITH_IMSAK, undefined)).toBe(WITH_IMSAK);
  });

  test.each([
    [0, '05:02'],
    [5, '04:57'],
    [10, '04:52'],
    [15, '04:47'],
    [20, '04:42'],
  ] as const)('%i minutes before Fajr is %s, and nothing else moves', (rule, want) => {
    for (const day of [WITH_IMSAK, WITHOUT_IMSAK]) {
      const out = applyImsakRule(day, rule);
      expect(out.Imsak).toBe(want);
      const { Imsak: _a, ...rest } = out;
      const { Imsak: _b, ...before } = day;
      expect(rest).toEqual(before);
      expect(() => validateTimings(out)).not.toThrow();
    }
  });

  test('counts back from the Fajr shown, with the Imsak offset on top', () => {
    const offsets = { Fajr: 5, Imsak: -3 };
    const shown = applyOffsets(WITH_IMSAK, offsets);
    expect(shown.Fajr).toBe('05:07');
    // At Fajr, then three minutes earlier by the user's own Imsak offset.
    expect(applyImsakRule(shown, 0, offsets).Imsak).toBe('05:04');
    // An Imsak offset later than the rule would be after Fajr: at Fajr.
    expect(applyImsakRule(shown, 5, { Imsak: 10 }).Imsak).toBe('05:07');
  });

  test('a Fajr just after midnight puts Imsak the evening before', () => {
    const north = { ...WITH_IMSAK, Fajr: '00:05' };
    const out = applyImsakRule(north, 10);
    expect(out.Imsak).toBe('23:55');
    expect(() => validateTimings(out)).not.toThrow();
  });

  test('a day with no Fajr is left alone', () => {
    const { Fajr: _f, ...noFajr } = WITHOUT_IMSAK;
    expect(applyImsakRule(noFajr as TimingsMap, 0)).toBe(noFajr);
  });

  test('coercion', () => {
    expect(IMSAK_RULES).toEqual(['source', 0, 5, 10, 15, 20]);
    expect(coerceImsakRule(undefined)).toBe('source');
    expect(coerceImsakRule(7)).toBe('source');
    expect(coerceImsakRule('0')).toBe('source');
    expect(coerceImsakRule(15)).toBe(15);
  });
});

describe('it reaches the day', () => {
  test("Today's week: the rule is applied to every day", () => {
    const base = {
      latitude: 59.33,
      longitude: 18.06,
      calculationMethod: 3 as const,
      school: 0 as const,
      prayerOffsets: {},
      now: new Date(2027, 1, 10, 12),
    };
    const source = buildProvisionalWeek({ ...base } as never) as TimingsMap[];
    const atFajr = buildProvisionalWeek({ ...base, imsakRule: 0 } as never) as TimingsMap[];
    expect(atFajr).toHaveLength(source.length);
    atFajr.forEach((day, i) => {
      expect(day.Imsak).toBe(day.Fajr);
      expect(day.Fajr).toBe(source[i].Fajr);
      expect(day.Maghrib).toBe(source[i].Maghrib);
    });
  });

  test('every file that applies the per-prayer offsets applies the rule after them', () => {
    const SRC = path.join(__dirname, '..', 'src');
    const missing: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name)) {
          const rel = path.relative(SRC, p);
          if (rel === path.join('settings', 'prayerOffsets.ts')) continue;
          // Code, not comments: strip them before looking.
          const code = fs
            .readFileSync(p, 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/\/\/.*$/gm, '');
          if (/\bapplyOffsets\(/.test(code) && !/\bapplyImsakRule\(/.test(code)) missing.push(rel);
        }
      }
    };
    walk(SRC);
    expect(missing).toEqual([]);
  });
});
