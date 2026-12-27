/** The shared month's Hijri dates are the app's (screens/ShareMonthScreen.tsx), in the sheet's language. */
import fs from 'fs';
import path from 'path';
import i18n, { ensureLanguage } from '../src/i18n';
import { gregorianToHijri } from '../src/hijri/convert';
import { hijriDayMonth, hijriMonthSpan } from '../src/hijri/formatHijriLabel';

const now = new Date(2026, 11, 26, 12);
const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src/screens', f), 'utf8');

it('gives a day the date the rest of the app gives it, whatever language the sheet is in', () => {
  for (const lng of ['ar', 'sv']) {
    ensureLanguage(lng);
    for (let d = 1; d <= 31; d++) {
      const date = new Date(2026, 11, d);
      const h = gregorianToHijri(date);
      const got = hijriDayMonth(date, now, lng);
      expect(got.day).toBe(h.day);
      expect(got.month).toBe(i18n.getFixedT(lng)(`hijri.month_${h.month}` as never));
    }
  }
  expect(hijriDayMonth(now, now, 'ar').text).toMatch(/^[٠-٩]+ رجب$/);
  expect(hijriDayMonth(now, now, 'sv').number).toMatch(/^[0-9]+$/);
});

it('names both Hijri months a month runs through', () => {
  const span = (lng: string) => hijriMonthSpan(new Date(2026, 11, 1), new Date(2026, 11, 31), lng);
  expect(span('en')).toBe('Jumada II – Rajab 1448');
  expect(span('ar')).toContain('رجب ١٤٤٨');
});

it("never asks the phone for an Islamic date of its own", () => {
  for (const f of ['ShareMonthScreen.tsx', 'share/ShareTable.tsx']) expect(read(f)).not.toContain('ca-islamic');
});
