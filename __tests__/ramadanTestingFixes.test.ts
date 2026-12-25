/**
 * What the language, excused and layout pass on the emulator found
 * (docs/ramadan-excused-progress.md, "The missing testing").
 */
import fs from 'fs';
import path from 'path';
import { fastExcusedFn } from '../src/excused/excusedRamadan';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf-8');
const LOCALES = 'en sv ar bn de es fr hi id ru tr ur zh'.split(' ');

describe('the Suhoor/Iftar countdown inside a right-to-left line', () => {
  const card = read('src/screens/home/RamadanCountdownCard.tsx');

  it('is isolated, so Urdu does not draw "10h 45m" as "h 45m10"', () => {
    // FSI … PDI around the whole countdown: first-strong takes the direction
    // from the unit letter (Latin in Urdu, Arabic in Arabic).
    expect(card).toMatch(/const countdown = `\\u2068\$\{formatCountdown\(remainingSeconds\)/);
    expect(card).toMatch(/\}\\u2069`;/);
  });

  it('leaves the isolates out of what a screen reader is given', () => {
    expect(card).toMatch(/accessibilityLabel|a11yLabel/);
    expect(card).toMatch(/a11yLabel = .*countdown\.replace\(\/\[\\u2068\\u2069\]\/g, ''\)/);
  });
});

describe("the Log's Ramadan fast row", () => {
  const log = [read('src/screens/LogScreen.tsx'), read('src/screens/log/logScreenParts.ts')].join('\n');

  it('wraps its header, so a long "All upcoming →" is not cut at the card edge', () => {
    expect(log).toContain('styles.prayerHead, styles.ramadanHead');
    expect(log).toMatch(/ramadanHead: \{ flexWrap: 'wrap'/);
    expect(log).toMatch(/ramadanLink: \{ marginStart: 'auto' \}/);
  });

  it('says the fast is excused instead of offering Fasted / Not fasted', () => {
    // Only on a Ramadan day (`fastLocked`): a voluntary fast is not owed,
    // so a period never greys it out — the foot row takes no such state.
    expect(log).toContain("fastLocked(excusedStore, selected, ramadanDay != null)");
    expect(log).not.toMatch(/disabled=\{dayFastExcused\}/);
    // Whatever was recorded for the day: excused wins, and the record is kept.
    expect(log).toMatch(/\{dayFastExcused \? \(/);
  });

  it.each(LOCALES)('has the excused-fast line in %s', (l) => {
    const json = JSON.parse(read(`src/i18n/locales/${l}.json`));
    expect(typeof json.excused?.fastExcusedRow).toBe('string');
    expect(json.excused.fastExcusedRow.length).toBeGreaterThan(0);
  });

  it('never gives a reason or a gender in Russian', () => {
    const ru = JSON.parse(read('src/i18n/locales/ru.json'));
    expect(ru.excused.fastExcusedRow).not.toMatch(/молитв/);
  });
});

describe('the practice strip read aloud', () => {
  it('does not call a day that has not come "Excused"', () => {
    const strip = read('src/practice/PracticeStrip.tsx');
    expect(strip).toMatch(/!day\.future && day\.excused\?\.some\(Boolean\) \? t\('log\.excusedLegend'/);
  });
});

describe('fastExcusedFn', () => {
  it('is a function of a store', () => {
    expect(typeof fastExcusedFn).toBe('function');
  });
});

describe('the fast in words that name nobody', () => {
  const json = (l: string) => JSON.parse(read(`src/i18n/locales/${l}.json`));

  it('agrees with the fast, not with a person, where the language has gender', () => {
    // "exenta" / "dispensée" / "معفاة" were copied from the prayer's chip
    // (feminine nouns); the fast is masculine in all three, so beside it
    // they read as addressing a woman.
    expect(json('es').excused.fastExcusedRow).toBe('Ayuno: exento');
    expect(json('fr').excused.fastExcusedRow).toBe('Jeûne : dispensé');
    expect(json('ar').excused.fastExcusedRow).not.toMatch(/معفاة/);
  });

  it('does not say "he fasted" in Russian', () => {
    expect(read('src/i18n/locales/ru.json')).not.toMatch(/[Пп]остился/);
  });
});
