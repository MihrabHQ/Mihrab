/**
 * The month's times mark the Islamic dates (asked for in a Play review, Dec
 * 2026: "a full monthly Hijri calendar view … with Islamic holidays marked").
 *
 * A day that is one of the app's listed dates (`src/hijri/events.ts`) has
 * its Hijri date in the accent colour, and the legend under the table says
 * which day it is, since a colour alone does not. The dates are found from
 * the calendar in use, the same reckoning the Hijri date under the day
 * comes from, so the test asks that reckoning where they fall instead of
 * typing Gregorian dates in.
 */
// React Native's own mock says twice the size, and there the month is blocks (monthLayout.ts).
jest.mock('../src/hooks/useFontScale', () => ({ useFontScale: () => 1 }));
import { renderApp, screen } from '../jest/render';
import { MonthTable } from '../src/screens/month/MonthTable';
import { hijriDayMonth, islamicEventOn } from '../src/hijri/formatHijriLabel';
import { ISLAMIC_EVENTS } from '../src/hijri/events';
import { useAppPalette } from '../src/hooks/useAppPalette';

const day = (d: Date) => ({ date: d, timings: { Fajr: '06:04' } });
const Table = ({ dates }: { dates: Date[] }) => (
  <MonthTable rows={dates.map(day) as never} palette={useAppPalette().palette} isCurrentMonth={false} todayDay={1} guess={390} />
);

/** Every listed date in the Hijri year after 1 Jan 2027, by the calendar in use. */
function found(): Map<string, Date> {
  const out = new Map<string, Date>();
  for (let i = 0; i < 370; i++) {
    const d = new Date(2027, 0, 1 + i);
    const e = islamicEventOn(d, new Date(2026, 11, 27));
    if (e && !out.has(e.id)) out.set(e.id, d);
  }
  return out;
}

it('finds every listed date once in a year, on the day whose Hijri date says so', () => {
  const dates = found();
  expect([...dates.keys()].sort()).toEqual(ISLAMIC_EVENTS.map(e => e.id).sort());
  for (const e of ISLAMIC_EVENTS) expect(hijriDayMonth(dates.get(e.id)!, new Date(2026, 11, 27)).day).toBe(e.hijriDay);
});

it('a marked day is named in its cell for a screen reader, and in the legend under the table', async () => {
  const eid = found().get('eidAlFitr')!;
  const before = new Date(eid.getFullYear(), eid.getMonth(), eid.getDate() - 1);
  await renderApp(<Table dates={[before, eid]} />, { settings: { language: 'en' as never } });
  expect(screen.getByTestId('month-events')).toBeTruthy();
  expect(screen.getByText(/Eid al-Fitr/)).toBeTruthy();
  expect(screen.getByTestId(`month-day-${eid.getDate()}`).props.accessibilityLabel).toMatch(/Shawwal, Eid al-Fitr$/);
  expect(screen.getByTestId(`month-day-${before.getDate()}`).props.accessibilityLabel).not.toMatch(/Eid/);
});

it('the legend is in the app\'s language', async () => {
  const eid = found().get('eidAlAdha')!;
  await renderApp(<Table dates={[eid]} />, { settings: { language: 'id' as never } });
  expect(screen.getByText(/Idul Adha|Iduladha|Eid al-Adha/i)).toBeTruthy();
});

it('a month with none of them has no legend', async () => {
  const eid = found().get('eidAlFitr')!;
  const plain = [3, 4, 5].map(n => new Date(eid.getFullYear(), eid.getMonth(), eid.getDate() + n));
  await renderApp(<Table dates={plain} />, { settings: { language: 'en' as never } });
  expect(screen.queryByTestId('month-events')).toBeNull();
});
