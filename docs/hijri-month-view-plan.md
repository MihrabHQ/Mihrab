# The month's times by Hijri month: plan

Status (2026-12-27): waiting. On the maintainer's go: the marks on the Islamic dates are done; the Hijri month's own page is not.

Asked for in a Play review (Dec 2026): "a full monthly Hijri calendar view (not just the Hijri date under each
day), preferably with Islamic holidays marked". The marks are done (`Month: the Islamic dates are marked`). This is
the other half: the same table, one Hijri month to a page. Not started.

## What the reader gets
A switch on the month's times, "by month" / "by Hijri month". By Hijri month the page runs from the 1st of a Hijri
month to its last day, the title is the Hijri month and year, the line under it is the civil dates it runs through,
the arrows step a Hijri month, and in the day's cell the Hijri day leads and the civil date is the small line.
The times, the columns, the night rows, the second times and the marks are the same.

## What exists (read these first)
- `src/screens/month/useMonthTable.ts`: `viewYear`/`viewMonth` are a civil month; `loadMonthPrayerTimes(year, month, …)`
  loads one civil month; `hijriSpan` is the line under the title.
- `src/screens/month/MonthTable.tsx`: `isToday` is `isCurrentMonth && date.getDate() === todayDay`, the first
  scroll is `(todayDay - 3) * height`, and the cell's testID is `month-day-${date.getDate()}`. All three assume a
  page is one civil month with row index = day - 1.
- `src/screens/month/monthLayout.ts`: column widths are measured from sample strings (`28 Dhul-Qa'dah`).
- `src/hijri/convert.ts`: `gregorianToHijri` only. There is no Hijri-to-civil function exported.
- `src/screens/month/MonthControls.tsx`, `MonthTimesScreen.tsx`, `MonthOnToday.tsx`, `ShareMonthScreen.tsx`.

## Steps
1. **The month's civil days.** In `src/hijri/`, a function that gives the civil dates of Hijri month (y, m) by the
   calendar in use: walk civil days with `gregorianToHijri` from an estimate until the month begins and until it
   ends (29 or 30 days; never assume a length). It must agree with `hijriDayMonth` on every day, including a user
   shift of a day and the feed's calendars. Test it against `gregorianToHijri` for a span of years and each calendar.
2. **Loading.** In `useMonthTable`, a `mode` and, for Hijri, a (year, month) of its own. Load the one or two civil
   months the range touches with `loadMonthPrayerTimes`, join, keep the days in range. `injectNightTimes` and
   `injectDaruriTimes` get the joined slice. A month only half stored must show the same loading and error states.
3. **The table.** Give `MonthTable` the date that is today instead of a day number, and scroll to today's row index.
   testID by date key or keep the day number plus a month prefix; update the tests that use it.
4. **The cell and the widths.** A `leads: 'civil' | 'hijri'` on the day cell; `monthLayout` measures the widest of
   whichever leads. Check 320 pt wide, the largest font scale, Arabic and Urdu (RTL), and the vertical-bar iPhone.
5. **Controls.** The switch in `MonthControls`; title, the line under it and the arrows from the mode. "Today" goes
   to the current Hijri month. New strings in all 13 locales (`/locale-add`).
6. **What follows the page.** `useMethodCurrency`'s end date, `handleRefreshCache`'s month, and the share sheet: say
   which month it shares by Hijri month, or hide Share there until it can.
7. **Remembering the choice.** A setting (additive) or the session only: the maintainer's call.
8. **Tests.** The range function; a render in both modes; a Hijri month that crosses a civil year; the undecided
   last day of Ramadan ("30 / 1"); Minimal's pager and the desktop's `MonthOnToday` unchanged by civil mode.

## What must not move
Civil mode draws exactly what it draws today. No time changes: this is a different slice of the same rows.
