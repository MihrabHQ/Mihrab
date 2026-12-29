/**
 * The month's table names the days in the reader's language. It said "Fr 25"
 * in all thirteen until the flow in Arabic was looked at (2026-12-25).
 */
// React Native's own mock says twice the size, and there the month is blocks (monthLayout.ts).
jest.mock('../src/hooks/useFontScale', () => ({ useFontScale: () => 1 }));
import { renderApp, screen } from '../jest/render';
import { MonthTable } from '../src/screens/month/MonthTable';
import { APP_LANGUAGES } from '../src/i18n/languages';
import { useAppPalette } from '../src/hooks/useAppPalette';
import { weekdayNames } from '../src/utils/shortWeekdays';

const FRIDAY = [{ date: new Date(2026, 11, 25), timings: { Fajr: '06:04' } }] as never;

const Table = () => <MonthTable rows={FRIDAY} palette={useAppPalette().palette} isCurrentMonth todayDay={1} guess={390} />;

it.each([['en', 'Fri 25', '16 Rajab'], ['ar', 'جمعة 25', '16 رجب'], ['sv', 'fre 25', '16 Rajab'], ['fr', 'ven 25', '16 Rajab'], ['ru', 'пт 25', '16 Раджаб']])('%s: %s, %s', async (language, says, hijri) => {
  await renderApp(<Table />, { settings: { language: language as never } });
  expect(screen.getByText(says)).toBeTruthy();
  // The Hijri date is in every row, under the day.
  expect(screen.getByText(hijri)).toBeTruthy();
});

it('every language has seven different days, short enough for the column', () => {
  for (const { id } of APP_LANGUAGES) {
    const days = weekdayNames(id, 'short');
    expect(`${id} ${new Set(days).size}`).toBe(`${id} 7`);
    for (const d of days) expect(`${id} ${d}: ${[...d].length <= 7}`).toBe(`${id} ${d}: true`);
    if (id !== 'en') expect(days).not.toEqual(weekdayNames('en', 'short'));
  }
});
