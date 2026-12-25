/**
 * The wait for the iqamah is the hero's, not a row of the page: from a
 * prayer's adhan to its iqamah the hero counts to the iqamah, named, and
 * then on to the next prayer (issue #149; `prayer/useIqamahWait.ts`).
 */
import fs from 'fs';
import path from 'path';
import { untilNextAdhan } from '../src/prayer/useIqamahWait';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
const home = [read('screens/HomeScreen.tsx'), read('screens/home/homeScreenStyles.ts')].join('\n');
const card = [read('screens/home/TodayCard.tsx'), read('screens/home/todayCardParts.tsx')].join('\n');
const hero = [read('screens/home/HeroToday.tsx'), read('screens/home/heroTodayParts.tsx')].join('\n');

describe('the iqamah in the hero', () => {
  it('is no row of the page or of Minimal\'s sheet any more', () => {
    expect(fs.existsSync(path.join(__dirname, '../src/screens/home/IqamahRow.tsx'))).toBe(false);
    expect(home).not.toMatch(/IqamahRow|timesSheetExtra=/);
    expect(home).toContain('iqamahWait={iqamahWait}');
  });

  it('the hero counts to it while it is ahead, before Imsak, and never over a row the reader aimed at', () => {
    expect(card).toContain('const iqamahOn = iqamahWait != null && chosenKey === null && target != null && renderClock < iqamahWait.at;');
    // First of all, then the end of ʿIshāʾ's chosen time (todayTurnWaitsForIsha), then Imsak.
    expect(card).toMatch(
      /iqamahOn && iqamahWait\s*\? \{ name: IQAMAH_WAIT, at: new Date\(iqamahWait\.at\), label: iqamahWait\.label \}\s*: ishaEndsAhead && ishaEnd\s*\? \{ name: ISHA_ENDS, at: ishaEnd \}\s*: suhoorAhead/,
    );
    // The table's emphasis stays the next prayer's.
    expect(card).toContain('isNext={isToday && target?.name === key}');
  });

  it('is named by its own label ("Dhuhr iqamah"), which no lead is put before', () => {
    expect(hero).toMatch(/target\.label \?\?\s*\(target\.name === SUHOOR_ENDS\s*\? t\('ramadan\.imsak', 'Imsak'\)/);
    expect(home).toContain("label: t('iqamah.rowName', { prayer: t(`prayer.${iqamahNow.key}`) })");
    expect(hero).toContain("export const IQAMAH_WAIT = 'Iqamah';");
  });

  it('with no wait on, looks again at the next adhan, or in half a minute', () => {
    const w = (ms: number) => ({ adhanAt: new Date(ms) }) as never;
    expect(untilNextAdhan([w(1_000_000 + 5_000)], 1_000_000)).toBe(5_000);
    expect(untilNextAdhan([w(1_000_000 + 90_000)], 1_000_000)).toBe(30_000);
    expect(untilNextAdhan([w(1_000_000 - 5_000)], 1_000_000)).toBe(30_000);
    expect(untilNextAdhan([w(1_000_000 + 10)], 1_000_000)).toBe(250);
  });
});
