# Ramadan, make-up fasts and excused days — progress

One entry per task of [ramadan-excused-plan.md](ramadan-excused-plan.md),
newest last. Branch `ramadan-excused`, worktree `../Mihrab-ramadan`.

---

## T0 — Set up, and prove the baseline

**What changed for the user.** Nothing.

**Files.** This file.

**Tests added.** None.

**Commands run and their result.**
- `git worktree add ../Mihrab-ramadan -b ramadan-excused main`, then
  `git merge origin/main` (the accuracy-figures bot had moved it to
  `d1f201ac`).
- `npm ci --no-audit`: all five patches applied.
- `npm run preflight` on the untouched branch: **green** — 757 suites,
  10,981 tests passed (96 skipped). The compiler differential reports 13
  failing render tests both as written and compiled; that is the
  baseline the script compares against, and it exits 0.
- The calendar dates later tasks and the review use, computed with
  `gregorianToHijri` on this branch (not typed from memory):

  | Calendar | 1 Ramadan 1448 | 1 Shawwal 1448 |
  |---|---|---|
  | `tabular` (default) | 2027-02-07 | 2027-03-09 |
  | `mabims` | 2027-02-08 | 2027-03-10 |
  | `khgt` | 2027-02-08 | 2027-03-09 |

**Checked on a device.** `Mihrab_Shots_37` (API 37) booted headless. The
clock recipe of plan §6 works: `auto_time 0`, `date 020718302027.00` read
back `Sun Feb 7 18:30:00 CET 2027`; `auto_time 1` brought it back to the
real time within seconds (`Mon Nov 30 19:57 CET 2026`). Clock put back.

**Not verified.** The branch's debug build had not been installed by the
end of T0: the new worktree has no `android/local.properties` (ignored by
git), so the first Gradle run failed with "SDK location not found". Copied
from the main checkout during T1; the install is recorded in the first
entry that needed it.

**Differences from the plan and why.** None.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** None.

---

## T1 — The user's month starts

**What changed for the user.** Nothing visible yet. The app can now hold
the Ramadan and Shawwal a user confirms (setting `hijriUserMonthStarts`,
empty by default) and every Hijri date follows them. Nothing writes the
setting until T5.

**Files.**
- `src/hijri/userMonthStarts.ts` (new): the row type, coercion (one row
  per month, newest `at`; bad rows, other months and rows more than five
  Hijri years old dropped), `mergeUserMonthStarts`, `withUserMonthStart`.
- `src/hijri/calendar.ts`: module state `setHijriUserMonthStarts` /
  `hijriUserMonthStarts`, `hijriUserStartEntries` (rows placed at
  `jd + adjustDays`), `settleUserStarts`; `monthTable` applies them after
  the server's announcements; `setHijriCalendar` now also drops cached
  tables when the adjustment changes.
- `src/hijri/convert.ts`: `tabularMonthStartJd`, and a table for the
  arithmetic calendar built around the user's months, read only inside
  its span.
- `src/settings/types.ts`, `storage.ts`, `src/context/PrayerSettingsContext.tsx`:
  the setting, its coercion, and handing it to the calendar beside
  `setHijriCalendar` (on load and on every change).
- `src/sync/merge.ts` (`mergeSettings`): per-month newest-wins for this
  field; `docs/sync-conflict-rules.md`: the row.

**Tests added.** `__tests__/hijriUserMonthStarts.test.ts` (47 tests):
nothing moves with no answers (1,800 days, all three calendars, and the
arithmetic calendar equal to `tabularGregorianToHijri`); Ramadan −1, +1, +2
days in each calendar lands on the given date with Sha'ban 29 or 30 days
before it and the far dates unchanged; ±3 days ignored; Ramadan + Shawwal
give 29 and 30 days; a Shawwal making the confirmed Ramadan 28 or 31 days
refused; Sha'ban moved with a Ramadan a day early in the arithmetic
calendar; with the adjustment at −2…+2 a confirmed civil date is day 1,
and changing the adjustment later does not move it; version bumps only on
a real change; coercion; merge commutative, idempotent, associative, and
`mergeSettings` taking the newer answer in both orders.

**Commands run and their result.** `npx jest` on the new file and the two
existing Hijri suites: 122 passed. `npm run preflight`: green — 758
suites, 11,028 tests passed; compiler differential unchanged (13/13).

**Checked on a device.** Nothing: T1 has no UI and nothing writes the
setting yet.

**Not verified.**
- A user row for a year past the end of the bundled MABIMS or KHGT table
  is ignored (the table's edge holds). The tables run well past 1448;
  not tested at their far end.
- Web and Electron builds not run (no platform code touched).

**Differences from the plan and why.**
1. **Not `applyOverrides`, but `settleUserStarts`.** The plan said to
   append the user's rows to `applyOverrides`. That function only moves
   the months *after* an announcement and refuses one that would make the
   month before it shorter than 29 days. In the arithmetic calendar Sha'ban
   is always 29 days, so "Ramadan began today", one day before the
   calendar, would have been silently dropped — the answer the user just
   gave. `settleUserStarts` moves the months on both sides, each as little
   as it can, keeps every month 29 or 30 days, and refuses a start more
   than two days off or one that would move a month the user already
   confirmed. The server's corrections still go through `applyOverrides`,
   unchanged. The plan's test "one that would make Sha'ban 28 or 31 days,
   is ignored" became "Sha'ban moves with it"; the refusal is tested on
   Shawwal against a confirmed Ramadan instead.
2. **The arithmetic table is built from each month's start
   (`tabularMonthStartJd`), not by adding month lengths** — see the bug
   below.
3. `setHijriUserMonthStarts` bumps the calendar version when `confirmed`
   changes as well as the dates, because the Ramadan core (T2) reads it.

**For the maintainer to decide.**
- **A bug in the default (arithmetic) Hijri calendar, there before this
  work:** every year it skips one day and repeats one, in Dhul-Hijjah after
  the 25th. With no settings changed, 13 June 2026 goes from 26 to 28
  Dhul-Hijjah 1447, and 2 June 2027 shows 26 Dhul-Hijjah 1448 twice. The
  year start in `tabularFromJd` counts leap years one year off from the
  leap list in `isHijriLeap`/`hijriMonthLength`, and the month walk makes
  up the difference at the end of the year. It does not touch Eid al-Adha
  (the 10th) or Ramadan, but every Hijri label in those days is wrong, and
  fixing it may move other arithmetic dates by a day in some years. Fixing
  it changes what every user on the default calendar sees, so it is left
  as it is. T1's continuity tests are limited to Jumada II–Dhul-Qa'da 1448
  so they neither hide it nor fail on it.

**Strings needing native review.** None.
