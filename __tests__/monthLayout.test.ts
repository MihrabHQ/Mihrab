/** How wide the month's columns are, and when they scroll (screens/month/monthLayout.ts). */
import { bareTime, monthLayout, scrolledTo, scrollX } from '../src/screens/month/monthLayout';
import { textWidth } from '../src/utils/textWidth';
import { TABLE_COLUMNS, type DisplayPrayerKey } from '../src/types/prayer';
import { APP_LANGUAGES } from '../src/i18n/languages';
import { weekdayNames } from '../src/utils/shortWeekdays';

const KEYS = TABLE_COLUMNS as readonly DisplayPrayerKey[];
const words = (id: string) => {
  const d = require(`../src/i18n/locales/${id}.json`);
  return {
    keys: KEYS,
    labels: KEYS.map(k => d.prayer[k] as string),
    shortLabels: KEYS.map(k => (k === 'Sunrise' ? d.month.sunriseShort : d.prayer[k]) as string),
    days: weekdayNames(id, 'short').map(x => `${x} 28`),
    longDays: weekdayNames(id, 'long').map(x => `${x} 28`),
    hijri: [6, 7].map(n => `28 ${d.hijri[`month_${n}`]}`),
    times: ['22:58'],
    fontScale: 1,
  };
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

it('a phone opens on Fajr with sunrise and the five prayers filling the width; the night is beside them', () => {
  const l = monthLayout({ width: 393, ...words('en') });
  expect(l.scrolls).toBe(true);
  expect(KEYS.slice(0, 2)).toEqual(['Midnight', 'Lastthird']);
  expect(l.rest).toBeCloseTo((l.columns[0] ?? 0) + (l.columns[1] ?? 0));
  expect(sum(l.columns.slice(2, 8))).toBeCloseTo(l.pane);
});

it('a pixel or two short, the columns give it rather than cut the last time', () => {
  const short = monthLayout({ width: 382, ...words('en') });
  expect(sum(short.columns.slice(2, 8))).toBeCloseTo(short.pane);
  // The names keep theirs: "Maghrib" broke in two.
  expect(short.columns[KEYS.indexOf('Maghrib')]).toBeGreaterThanOrEqual(textWidth('Maghrib', short.sizes.label));
});

it('a wide table shows all of it, and the days by their whole names', () => {
  const l = monthLayout({ width: 1000, ...words('en') });
  expect(l).toMatchObject({ scrolls: false, longDays: true, rest: 0 });
  expect(l.day + sum(l.columns)).toBeCloseTo(1000);
});

it('no column is ever narrower than its words and its times, in any language, clock or text size', () => {
  for (const { id } of APP_LANGUAGES) {
    for (const width of [320, 393, 600, 768, 1080]) {
      for (const [given, fontScale] of [[['22:58'], 1], [['10:58 PM'], 1], [['10:58 PM'], 1.4]] as const) {
        const w = { ...words(id), times: [...given], fontScale };
        const l = monthLayout({ width, ...w });
        if (l.blocks) continue; // a day to a block: no columns
        const times = given.map(x => (l.bareTimes ? bareTime(x) : x));
        const labels = l.shortNames ? w.shortLabels : w.labels;
        // All six of the day's times are on the page before anything is scrolled.
        if (l.scrolls) expect(sum(l.columns.slice(2, 8))).toBeLessThanOrEqual(l.pane + 0.01);
        l.columns.forEach((c, i) => {
          const need = Math.max(textWidth(times[0], l.sizes.time * fontScale), ...(labels[i] ?? '').split(' ').map(x => textWidth(x, l.sizes.label * fontScale)));
          expect(`${id} ${width} ${i} ${c >= need}`).toBe(`${id} ${width} ${i} true`);
        });
        expect(l.body >= l.pane - 0.01).toBe(true);
        // Whatever does not fit can be scrolled to.
        expect(l.scrolls).toBe(l.body > l.pane + 0.01);
      }
    }
  }
});

it('the way along is the same whichever way the table runs', () => {
  for (const rtl of [false, true]) for (const web of [false, true]) expect(scrolledTo(scrollX(120, 300, rtl, web), 300, rtl, web)).toBe(120);
  // Right to left the first column is at the right: the far end on a phone, nought in a browser.
  expect(scrollX(0, 300, true, false)).toBe(300);
  expect(Math.abs(scrollX(0, 300, true, true))).toBe(0);
});

it('the smallest iPhone shows sunrise and the five prayers side by side, in every language', () => {
  for (const { id } of APP_LANGUAGES) {
    for (const times of [['22:58'], ['10:58 PM']]) {
      const l = monthLayout({ width: 375, ...words(id), times });
      expect(`${id} ${times[0]} ${l.blocks}`).toBe(`${id} ${times[0]} false`);
      expect(sum(l.columns.slice(2, 8))).toBeLessThanOrEqual(l.pane + 0.01);
    }
  }
});

it('text too large for six columns gets a day to a block', () => {
  expect(monthLayout({ width: 375, ...words('en'), fontScale: 1.4 }).blocks).toBe(true);
  expect(monthLayout({ width: 1000, ...words('en'), fontScale: 1.4 }).blocks).toBe(false);
});

it('a time without its am or pm keeps its figures', () => {
  expect(['10:58 PM', '下午10:58', '١٠:٥٨ م', '22:58'].map(bareTime)).toEqual(['10:58', '10:58', '١٠:٥٨', '22:58']);
});
