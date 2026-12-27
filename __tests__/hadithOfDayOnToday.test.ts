/**
 * The hadith of the day on Today: beside the day where Today has a side
 * column, and never under it on a phone, whose Today fits the screen
 * without scrolling by design (`screens/home/HadithOfDayCard.tsx`).
 *
 * Seen in the desktop app's dashboard on 2026-11-26; not on an iPad, a
 * Mac, a fold, or the iPhone Duo (which never shows the dashboard).
 */
import fs from 'fs';
import path from 'path';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('the hadith of the day on Today', () => {
  const home = sourceOf('src/screens/HomeScreen.tsx');
  const card = read('src/screens/home/HadithOfDayCard.tsx');

  it('is among the wide page’s cards and on the book’s second page, under the Qur’an’s card, and nowhere else', () => {
    const uses = home.split('{hadithOfDay}').length - 1;
    expect(uses).toBe(1);
    expect(home.split(/\{quranShortcut\}\s+\{hadithOfDay\}\s+\{toolsGrid\}/).length - 1).toBe(1);
    expect(home.split('{hadithOfDay}')[0].slice(-220)).toContain('styles.dashSide');
    // The wide page's own copy, which offers the way to the hadith where there are none.
    expect(home.split('<HadithOfDayCard ').length - 1).toBe(2);
    expect(home).toMatch(/wideCards[\s\S]*<AyahOfDayCard day=\{today\} \/>[\s\S]*<HadithOfDayCard day=\{today\} offer \/>[\s\S]*const dayTable/);
  });

  it('is the day’s own hadith, opened in "Agreed upon" when it is one of them; nothing where it is not on the device or in a browser', () => {
    expect(card).toContain('AGREED_OFFERED ? dailyHadithId(new Date()) : null');
    expect(card).toContain("navigation.navigate('HadithReader', { id, list: dailyHadithList(id) })");
    expect(card).toContain('if (!id || !title) return null;');
    // Asked again when the day changes.
    expect(home).toContain('<HadithOfDayCard day={new Date().toDateString()} />');
    expect(card).toMatch(/\[day\]\);/);
  });
});
