/** The month under Today: on a computer, in the browser and on a tablet, never on a phone (month/MonthOnToday.tsx). */
import fs from 'fs';
import path from 'path';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const home = sourceOf('src/screens/HomeScreen.tsx');

it('is asked for by the wide page, a tablet held upright and an iPad, and by nothing else', () => {
  expect(home.split('<MonthOnToday ').length - 1).toBe(1);
  expect(home).toMatch(/const month = isWidePage \|\| isRoomy \|\| \(Platform\.OS === 'ios' && Platform\.isPad && [^)]*screenWidth >= BREAKPOINT_REGULAR\) \? \(/);
});

it('is read again when Today’s own times change, so the page never shows two answers', () => {
  expect(home).toContain('stamp={JSON.stringify(view.table.week)}');
  expect(read('src/screens/month/useMonthTable.ts')).toMatch(/lat, lng, t, stamp\]\);/);
});

it('is the month screen’s own table', () => {
  for (const f of ['src/screens/month/MonthOnToday.tsx', 'src/screens/MonthTimesScreen.tsx']) expect(read(f)).toMatch(/useMonthTable\(/);
});
