/**
 * Ramadan on the Minimal Today: no rows, the words already there change
 * (`src/ramadan/minimalRamadan.ts`).
 */
import fs from 'fs';
import path from 'path';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { minimalRamadan } from '../src/ramadan/minimalRamadan';
import { addDaysKey, civilFirstDayOf, ramadanToday } from '../src/ramadan/ramadanYear';
import type { TimingsMap } from '../src/types/prayer';

const DAY = { Imsak: '04:30', Fajr: '04:30', Sunrise: '06:30', Dhuhr: '12:00', Asr: '14:30', Maghrib: '17:00', Isha: '19:00' } as unknown as TimingsMap;
const EARLY = { ...DAY, Imsak: '04:20' } as TimingsMap;
const AT = '2027-01-01T00:00:00.000Z';

let R = '';
let rows: { year: number; month: 9 | 10; start: string; confirmed: boolean; at: string }[] = [];
beforeEach(() => {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts([]);
  R = civilFirstDayOf(1448, 9) as string;
  rows = [{ year: 1448, month: 9, start: R, confirmed: true, at: AT }];
  setHijriUserMonthStarts(rows);
});
afterEach(() => setHijriUserMonthStarts([]));

function at(day: number, hh: number, mm = 0): Date {
  const [y, m, d] = addDaysKey(R, day - 1).split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}
function on(now: Date, map: TimingsMap = DAY, r = rows) {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const hm = (s: string) => new Date(dayStart.getTime() + (Number(s.slice(0, 2)) * 60 + Number(s.slice(3))) * 60_000);
  const today = ramadanToday(now, { maghrib: hm(map.Maghrib as string), fajr: hm(map.Fajr as string) }, { confirmEdges: true, rows: r });
  return minimalRamadan(today, map, map, now);
}

describe('the line under the countdown', () => {
  it('is Iftar through the day and Suhoor ends through the night', () => {
    expect(on(at(5, 10)).lead).toEqual({ prayer: 'Maghrib' });
    expect(on(at(5, 3)).lead).toEqual({ prayer: 'Fajr', imsak: null, imsakAt: null });
    expect(on(at(5, 21)).lead).toEqual({ prayer: 'Fajr', imsak: null, imsakAt: null });
  });

  it('gives Imsak its time when it is set before Fajr', () => {
    expect(on(at(5, 3), EARLY).lead).toEqual({ prayer: 'Fajr', imsak: '04:20', imsakAt: at(5, 4, 20) });
    // After Maghrib it is tomorrow's; and once it has passed, the day's fast is on (Iftar).
    expect(on(at(5, 21), EARLY).lead).toEqual({ prayer: 'Fajr', imsak: '04:20', imsakAt: at(6, 4, 20) });
    expect(on(at(5, 4, 25), EARLY).lead).toEqual({ prayer: 'Maghrib' });
  });

  it('says nothing outside Ramadan, and begins on its eve', () => {
    expect(on(at(-5, 10)).lead).toBeNull();
    expect(on(at(0, 10)).lead).toBeNull();
    expect(on(at(0, 20)).lead).toEqual({ prayer: 'Fajr', imsak: null, imsakAt: null });
  });
});

describe('a fast the hero says nothing about', () => {
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function skipping(now: Date, date: string, map: TimingsMap = DAY) {
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const hm = (s: string) => new Date(dayStart.getTime() + (Number(s.slice(0, 2)) * 60 + Number(s.slice(3))) * 60_000);
    const today = ramadanToday(now, { maghrib: hm(map.Maghrib as string), fajr: hm(map.Fajr as string) }, { confirmEdges: true, rows });
    return minimalRamadan(today, map, map, now, d => d === date).lead;
  }

  it('is the day\'s own through the day: excused or not fasting, no Iftar', () => {
    expect(skipping(at(5, 10), key(at(5, 0)))).toBeNull();
    // Another day's answer changes nothing today.
    expect(skipping(at(5, 10), key(at(6, 0)))).toEqual({ prayer: 'Maghrib' });
  });

  it('is tomorrow\'s after Maghrib, and this morning\'s before Fajr', () => {
    expect(skipping(at(5, 21), key(at(6, 0)))).toBeNull();
    expect(skipping(at(5, 21), key(at(5, 0)))).toEqual({ prayer: 'Fajr', imsak: null, imsakAt: null });
    expect(skipping(at(5, 3), key(at(5, 0)))).toBeNull();
  });
});

describe('where it is said', () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const home = [read('src/screens/HomeScreen.tsx'), read('src/screens/home/homeScreenStyles.ts')].join('\n');
  const card = [read('src/screens/home/TodayCard.tsx'), read('src/screens/home/todayCardParts.tsx')].join('\n');
  const hero = [read('src/screens/home/HeroToday.tsx'), read('src/screens/home/heroTodayParts.tsx')].join('\n');

  it('in the hero on both layouts, and a fast that is excused or not kept is left out', () => {
    expect(home).not.toMatch(/const ramadanOnMinimal = !minimal/);
    expect(home).toMatch(/excused\(date\) \|\| fastStateOf\(findFastEntry\(practiceForHero\.fasts, date\)\) === 'not-fasted'/);
    expect(home).toContain('captionLead={minimal ? minimalCaptionLead : heroLead}');
    expect(home).toContain('suhoorEndsAt={suhoorEndsAt}');
  });

  it('Suhoor ending at Fajr is a word on Fajr\'s line; ending before it, a count of its own', () => {
    expect(home).toMatch(/if \(lead\.imsakAt\) suhoorEndsAt = lead\.imsakAt\.getTime\(\);\s*else heroLead = \{ Fajr: t\('ramadan\.imsak', 'Imsak'\) \};/);
    // Only once Fajr is next, never over a row the reader aimed at.
    expect(card).toMatch(/chosenKey === null &&\s*target\?\.name === 'Fajr' &&\s*renderClock < suhoorEndsAt &&\s*suhoorEndsAt < target\.at\.getTime\(\)/);
    expect(card.match(/target=\{heroTarget \?\? target\}/g)).toHaveLength(2);
    // The table's emphasis stays the prayer's.
    expect(card).toContain('isNext={isToday && target?.name === key}');
    expect(hero).toMatch(/target\.name === SUHOOR_ENDS\s*\? t\('ramadan\.imsak', 'Imsak'\)/);
    expect(hero).toContain('prayer: leadWord ? `${leadWord} · ${targetLabel}` : targetLabel,');
  });

  it('and no row of the fast or the odd night is under the table on the phone', () => {
    expect(home).toMatch(/\{bare \? null : \(\s*<RamadanCountdownCard/);
    expect(home.match(/<RamadanCountdownCard/g)).toHaveLength(1);
    expect(home).toContain('ramadanRowsHeight({ ...ramadanShown, question: 0, countdown: false, night: false }, fontScale)');
  });

  it('an odd night is a chip on the hero\'s eyebrow, the heart a line above it; Minimal\'s footer opens the Dua', () => {
    const chip = read('src/screens/home/HeroNightChip.tsx');
    expect(hero).toMatch(/<HeroNightChip night=\{night\} ink=\{ink\} \/>[\s\S]{0,420}styles\.heroHeartRaised/);
    expect(read('src/screens/home/todayCardStyles.ts')).toContain("heroHeartRaised: { position: 'absolute', end: 0, bottom: '100%', marginBottom: SPACING.sm + 6 },");
    // Always whole: nothing animated, and "Dua" with its arrow never gives way.
    expect(chip).not.toMatch(/Animated/);
    expect(chip).toMatch(/action: \{ flexShrink: 0,/);
    expect(chip).toContain("isRtlLanguage(i18n.language) ? '←' : '→'");
    expect(card.match(/night=\{minimal \? null : heroNight\}/g)).toHaveLength(2);
    expect(home).toContain('onFooterPress={minimal && oddNight != null ? openNightDua : undefined}');
  });
});

describe('the footer', () => {
  it('names an odd night from its Maghrib to its Fajr', () => {
    expect(on(at(20, 16)).night).toBeNull();
    expect(on(at(20, 18)).night).toBe(21);
    expect(on(at(21, 3)).night).toBe(21);
    expect(on(at(21, 10)).night).toBeNull();
  });

  it('asks the question on the evening it is due, and not once answered', () => {
    expect(on(at(0, 20), DAY, []).question).toBe('start');
    expect(on(at(0, 20)).question).toBeNull();
    expect(on(at(29, 20)).question).toBe('end');
    expect(on(at(29, 10)).question).toBeNull();
  });
});

describe('the wiring', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf-8');
  it('puts the lead before the prayer on the caption, and the rows in the sheet', () => {
    expect([read('src/screens/home/HeroToday.tsx'), read('src/screens/home/heroTodayParts.tsx')].join('\n')).toContain('captionLead?.[target.name]');
    const home = [read('src/screens/HomeScreen.tsx'), read('src/screens/home/homeScreenStyles.ts')].join('\n');
    // The question is a notice over the page now, on Minimal as on the full page.
    expect(home).not.toContain('onMinimalFooterPress');
  });
  it.each('en sv ar bn de es fr hi id ru tr ur zh'.split(' '))('has "Imsak" in %s, the word the setting uses', l => {
    const j = JSON.parse(read(`src/i18n/locales/${l}.json`));
    expect(j.ramadan.imsak).toBeTruthy();
    expect(j.ramadan.imsak).toBe(j.settings.imsakRule);
  });
});
