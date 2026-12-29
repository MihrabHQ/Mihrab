/**
 * In Arabic on Android the month could open with its times under other
 * columns' names: "Fajr" over the middle of the night (27 Dec 2026, on the
 * emulator, with the month opened from inside a running app).
 *
 * Android's horizontal scroller, when it is laid out right to left, moves
 * itself to its right edge once its content has a size
 * (ReactHorizontalScrollView.adjustPositionForContentChangeRTL). That can
 * come after the table has gone to Fajr, and the headings, which are moved
 * by the same number, stay behind. So there the scroller runs left to right
 * and its columns right to left.
 */
// React Native's own mock says twice the size, and there the month is blocks (monthLayout.ts).
jest.mock('../src/hooks/useFontScale', () => ({ useFontScale: () => 1 }));
import { Platform, StyleSheet } from 'react-native';
import { renderApp, screen } from '../jest/render';
import { MonthTable } from '../src/screens/month/MonthTable';
import { useAppPalette } from '../src/hooks/useAppPalette';

const Table = () => (
  <MonthTable rows={[{ date: new Date(2027, 0, 4), timings: { Fajr: '06:04' } }] as never} palette={useAppPalette().palette} isCurrentMonth={false} todayDay={1} guess={390} />
);
const was = Platform.OS;
afterEach(() => {
  Platform.OS = was;
});

/** The direction set on the scroller, and on any view inside it. */
function directions() {
  const all: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    const node = n as { props?: { style?: never }; children?: unknown[] };
    const d = (StyleSheet.flatten(node.props?.style) as { direction?: string } | undefined)?.direction;
    if (d) all.push(d);
    (node.children ?? []).forEach(walk);
  };
  walk(screen.getByTestId('month-sideways'));
  return all;
}

it.each([
  ['android', 'ar', ['ltr', 'rtl']],
  ['android', 'ur', ['ltr', 'rtl']],
  ['android', 'en', []],
  ['ios', 'ar', []],
])('%s in %s', async (os, language, expected) => {
  Platform.OS = os as never;
  await renderApp(<Table />, { settings: { language: language as never } });
  expect(directions()).toEqual(expected);
});
