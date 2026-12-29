/**
 * A row laid out right to left, in a browser and in Electron: its scroller
 * counts down from nought at the right edge, where a phone counts up from the
 * left one. Read as it came, the Log's graph drew other weeks than those on
 * show, or none (heatmapScroll.ts).
 */
import { fromLeft, maxOffset, todayOffset, toScroller } from '../src/practice/heatmapScroll';
import { weeksOnShow } from '../src/practice/stripWindow';

const content = 3000;
const viewport = 700;
const max = maxOffset(content, viewport);

it('reads a browser’s mirrored offset as one from the left, and writes it back', () => {
  expect(fromLeft(0, max, true, true)).toBe(max);
  expect(fromLeft(-max, max, true, true)).toBe(0);
  expect(toScroller(todayOffset(true, max), max, true, true)).toBe(-max);
  for (const x of [0, 10, max]) expect(fromLeft(toScroller(x, max, true, true), max, true, true)).toBe(x);
});

it('leaves a phone’s, and a left-to-right browser’s, as they are', () => {
  expect(fromLeft(40, max, true, false)).toBe(40);
  expect(fromLeft(40, max, false, true)).toBe(40);
  expect(toScroller(40, max, true, false)).toBe(40);
});

it('has the newest weeks on show when the graph is on today', () => {
  const raw = toScroller(todayOffset(true, max), max, true, true);
  const shown = weeksOnShow({ rtl: true, offset: fromLeft(raw, max, true, true), viewportWidth: viewport, contentWidth: content, weekWidth: 100, weeks: 30 });
  expect(shown?.near).toBe(0);
});
