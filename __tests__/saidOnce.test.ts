/** A few pages that said a thing twice, or as a debt. */
import { headingIsText } from '../src/hadith/heading';
import { hifzDueLabel } from '../src/quran/hifzLabels';
import { cutMidRow } from '../src/screens/settings/LanguageModal';
import type { HifzPortion } from '../src/quran/hifz';

describe('a hadith’s title', () => {
  const said = 'Actions are judged by intentions';
  it('is left out where it is the hadith, with the narrator before it', () => {
    expect(headingIsText(said, `Umar reported that the Prophet said: "${said}."`)).toBe(true);
  });
  it('stays where the hadith goes on, and where it is a title of its own', () => {
    expect(headingIsText(said, `${said}. ${'and so on with many more words '.repeat(12)}`)).toBe(false);
    expect(headingIsText('On intentions', `The Prophet said: "${said}."`)).toBe(false);
  });
});

describe('a portion long overdue', () => {
  const t = ((_k: string, o: string | { defaultValue: string; count: number }) =>
    typeof o === 'string' ? o : o.defaultValue.replace('{{count}}', String(o.count))) as never;
  const due = (d: string) => hifzDueLabel({ due: d } as HifzPortion, '2026-12-29', t);
  it('is counted for a week, and is then simply due', () => {
    expect(due('2026-12-26')).toBe('3 days overdue');
    expect(due('2026-12-22')).toBe('7 days overdue');
    expect(due('2026-10-24')).toBe('Due today');
    expect(due('2026-12-29')).toBe('Due today');
  });
});

describe('a list with more than fits', () => {
  it('ends half way down a row', () => {
    const h = cutMidRow({ head: 60, row: 50, rows: 13, foot: 20, most: 480 })!;
    expect((h - 60 - 20) % 50).toBe(25);
    expect(h).toBeLessThanOrEqual(480);
  });
  it('is left alone where all of it fits, or before it is measured', () => {
    expect(cutMidRow({ head: 60, row: 50, rows: 3, foot: 0, most: 480 })).toBeNull();
    expect(cutMidRow({ head: 60, row: 0, rows: 13, foot: 0, most: 480 })).toBeNull();
  });
});
