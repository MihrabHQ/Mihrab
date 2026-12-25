/**
 * The month's table names the days in the reader's language. It said "Fr 25"
 * in all thirteen until the flow in Arabic was looked at (2026-12-25).
 */
import { renderApp, screen } from '../jest/render';
import { MonthRow } from '../src/screens/month/MonthTable';
import { APP_LANGUAGES } from '../src/i18n/languages';
import { useAppPalette } from '../src/hooks/useAppPalette';
import { shortWeekdays } from '../src/utils/shortWeekdays';

const FRIDAY = { date: new Date(2026, 11, 25), timings: { Fajr: '06:04' } } as never;

const Row = () => <MonthRow item={FRIDAY} palette={useAppPalette().palette} isCurrentMonth todayDay={1} />;

it.each([['en', 'Fr 25'], ['ar', 'جمعة 25'], ['sv', 'fre 25'], ['fr', 'ven 25'], ['ru', 'пт 25']])('%s: %s', async (language, says) => {
  await renderApp(<Row />, { settings: { language: language as never } });
  expect(screen.getByLabelText(says)).toBeTruthy();
  // The number on its own, so that a long name beside it never costs it.
  expect(screen.getByText('25')).toBeTruthy();
});

it('every language has seven different days, short enough for the column', () => {
  for (const { id } of APP_LANGUAGES) {
    const days = shortWeekdays(id);
    expect(`${id} ${new Set(days).size}`).toBe(`${id} 7`);
    for (const d of days) expect(`${id} ${d}: ${[...d].length <= 7}`).toBe(`${id} ${d}: true`);
    if (id !== 'en') expect(days).not.toEqual(shortWeekdays('en'));
  }
});
