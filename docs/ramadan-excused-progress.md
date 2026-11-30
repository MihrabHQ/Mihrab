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

---

## T2 — The Ramadan core

**What changed for the user.**
- The Ramadan accent (the crescent, the widget's Ramadan flag, the
  Suhoor/Iftar card's gate) follows the Islamic day: it comes on at Maghrib
  on the eve of 1 Ramadan and goes off at Maghrib on the last day, by the
  month the user confirmed. It used to follow the civil date.
- The "odd night of the last ten" flag is on from Maghrib before the
  nights of the 21st, 23rd, 25th, 27th and 29th until their Fajr. It was on
  for the daytime of those days and off on the night itself.
- The "Laylat al-Qadr (observed)" event on the 27th is gone from the
  events list (the home banner no longer names a single night).
- The Eid al-Fitr flag is set only for a confirmed 1 Shawwal, or for the
  calendar's when the questions are switched off. Nothing showed it before
  and nothing shows it yet (the Eid screen is T9).
- New setting `ramadanConfirmEdges` (default on), with no UI yet (T5).

**Files.**
- `src/ramadan/ramadanYear.ts` (new): `ramadanYearFor`, `ramadanToday`
  (phase, day, question, `oddNight`, `ramadanIslamicDay`),
  `ramadanDayOfDate`, `civilFirstDayOf`, day arithmetic.
- `src/ramadan/ramadanSettings.ts` (new): `setRamadanConfirmEdges`,
  `currentRamadanOptions()` — module state, set beside the calendar.
- `src/seasonal/treatments.ts`, `src/hijri/useTodaysIslamicEvent.ts`,
  `src/fasting/fasting.ts` (`ramadanDayNumber`): ask the core.
- `src/hijri/events.ts`: the 27th row removed (the locale key stays).
- `src/widget/republishWidgetPayload.ts`: sets the calendar, the user's
  month starts and `ramadanConfirmEdges` from the settings it was handed
  before computing the seasonal flags.
- `src/settings/types.ts`, `storage.ts`, `PrayerSettingsContext.tsx`:
  `ramadanConfirmEdges`.

**Tests added.** `__tests__/ramadanYear.test.ts` (40 tests, ten cases in
each of Europe/Stockholm, Asia/Jakarta, America/Los_Angeles,
Pacific/Chatham): the year undecided until asked, and the calendar
standing from R + 30; nobody answering (eve, day 1, day 29 morning and
evening, the pending day, the calendar's 1 Shawwal with no Eid); a
confirmed 29- and 30-day month; the five odd nights from Maghrib to Fajr,
and the 19th and an even night not; a month begun a day late moving the
nights; "not yet" asking again; the questions switched off; no times
(18:00 and 05:00, and a Maghrib from another day ignored);
`ramadanDayOfDate`. Two cases added to `republishWidgetPayload.test.ts`:
the headless republish stamps `seasonal.ramadan` by the user's month.

**Commands run and their result.** The new suites and the existing
`featureModules*`, `islamicDay`, `republishWidgetPayload`: all pass.
`npm run preflight`: green — 759 suites, 11,070 tests passed.

**Checked on a device.** The branch's debug build (`assembleFdroidDebug`,
arm64) installs on `Mihrab_Shots_37`. T2 changes no screen, so nothing
was looked at.

**What still decides on Ramadan by itself** (`grep -rn "isRamadan\|month
=== 9\|month !== 9" src`, outside `src/ramadan/` and `src/hijri/`):
- `src/screens/FastingScreen.tsx` — rewritten in T7.
- `src/notifications/fastingReminders.ts` — T8.
- `src/providers/localAdhan.ts` — the offline Umm al-Qura Isha (120 min
  after Maghrib in Ramadan). It reads the Hijri layer, so since T1 it
  already follows a month the user confirmed. Left alone: it is a prayer
  time (plan §1.5). See below.
- `src/widget/lockScreenPayload.ts` takes the flag as an argument and has
  no callers.

**Not verified.** Web and Electron builds (no platform code touched).

**Differences from the plan and why.**
1. `ask-start` covers day 1 itself and still carries `day: 1`: the plan's
   T6 shows the fast check only in `in`/`ask-end`, which would hide it on
   the first day whenever the start was not confirmed. T6 will show it
   whenever `day` is set.
2. The odd nights and the Ramadan accent turn at Maghrib whatever the
   "Islamic day from Maghrib" setting says. That setting decides which day
   the khatmah and the labels count; a night beginning at Maghrib is not a
   display preference.
3. The day rule writes nothing (as revised in the plan before work began):
   from R + 30 the calendar's 1 Shawwal stands, unconfirmed.

**For the maintainer to decide.**
- The offline Umm al-Qura Isha: with a Ramadan the user confirmed a day
  off the calendar, the 120-minute Isha moves with it (since T1). That is
  arguably right — it is that person's Ramadan — but it is a prayer time
  changing with an answer to a Ramadan question. Only Umm al-Qura, only
  offline, only for someone who answered. Say if it should keep reading
  the calendar's own month instead.

**Strings needing native review.** None.

---

## T3 — Fasting: three states, one writer, the balance

**What changed for the user.** Nothing visible. Marking and unmarking a
fast on the Log works as before, through the new writer. A day can now be
stored as "not fasted" and counted as owed; nothing offers that yet (T6,
T7).

**Files.**
- `src/fasting/fasting.ts`: optional `missed` and `via` on `FastEntry`
  (coerced; `missed` only beside `completed: false`); `upsertFastEntry`
  drops `missed` when a patch completes the fast and drops `via` on any
  edit that does not set it; `fastStateOf`, `markFasted`, `markNotFasted`.
- `src/fasting/balance.ts` (new): `fastBalance` — owed per Hijri year,
  each completed `qadha` fast paying one day of the oldest year still owed
  whose Ramadan had ended.
- `src/fasting/fastWrites.ts` (new): `changeFasts` (strict read, change,
  prime, write, put back on failure; serialised), `writeFasted`,
  `writeNotFasted`, `writeFastCleared`.
- `src/screens/LogScreen.tsx`: `persistFasts` removed; `toggleFast` keeps
  the screen's hydration lock and writes through `fastWrites`; the row
  says "kept" only for a fasted day, not for one marked not fasted.

**Tests added.** `fastStates.test.ts` (the states and transitions, an old
`completed: false` row is blank, `via` dropped by a hand edit, coercion, a
`missed` row never counted by fast stats, practice stats or the widget
block, `mergeFasting` with and without the new fields in both orders);
`fastBalance.test.ts` (two years with make-up fasts during, between and
after; a stray or cleared or later-fasted day not owed; an old
`completed: false` not owed); `fastWrites.test.ts` (reads before writing,
refuses an unreadable store, a failed write puts the cache back, two
changes in quick succession, a no-op writes nothing, and a source scan of
who writes `FASTING_KEY`).

Changed: `quickLogHydration.test.ts` checked `persistFasts` for its
hydration lock. The guarantee is kept and pointed at the new code: the
Log never writes `FASTING_KEY` itself, and `toggleFast` checks the lock
before calling the writer.

**Commands run and their result.** `npm run preflight`: green — 762
suites, 11,089 tests passed.

**Checked on a device.** Not in this task: no screen changed in what it
shows. The Log's fast toggle on a device is part of T7's check.

**Not verified.** The Fasting screen still has its own key and its own
write (T7 removes them; the source scan in `fastWrites.test.ts` lists it
as the one exception and must be updated then).

**Differences from the plan and why.**
- The writer reads the store strictly before every change, including the
  Log's taps, rather than writing the screen's in-memory copy. One code
  path for the screens and for the background handlers of T8, at the cost
  of one small decrypt per tap.

**For the maintainer to decide.**
- Existing, not changed: `mergeFasting` keys rows by `(date, type)`, but a
  device keeps one row per date. Changing a day from voluntary to make-up
  on one phone can leave both rows on the other after a sync, and which
  one the Log shows is whichever comes first. With make-up fasts now
  counted, that could pay a day twice or not at all. A fix is a change to
  the merge rule (key by date, newest wins), which touches every synced
  record of fasts; I left it for you.

**Strings needing native review.** None.

---

## T4 — Imsak

**What changed for the user.** Settings › Prayer times has an "Imsak" row
with six choices: as the source gives it (the default — what the app has
always shown), at Fajr, or 5, 10, 15 or 20 minutes before Fajr. With the
default nothing moves for anyone.

**Files.**
- `src/providers/imsak.ts`: `ImsakRule`, `IMSAK_RULES`, `coerceImsakRule`,
  `applyImsakRule`.
- Applied at all seven places the per-prayer offsets are:
  `src/hooks/usePrayerDay.ts` (`applyOffsetsToWeek` and
  `buildProvisionalWeek`, five call sites, and the load's dependency
  list), `src/widget/republishWidgetPayload.ts` (2),
  `src/notifications/afterUpdate.ts` (2), `src/screens/LogScreen.tsx` (1,
  and its effect's dependencies), `src/onboarding/sourceDay.ts` (1).
- `src/settings/types.ts`, `storage.ts`: `imsakRule` (default `'source'`).
- `src/screens/settings/ImsakRuleModal.tsx` (new, with `imsakRuleLabel`),
  `CalculationCard.tsx`: the row; the sheet is mounted only while open.
- 13 locales: `settings.imsakRule`, `imsakRuleHelp`, `imsakRule_source`,
  `imsakRule_atFajr`, `imsakRule_before`.

**Tests added.** `__tests__/imsakRule.test.ts` (32 with `imsak.test.ts`):
`'source'` returns the very same object, with and without the source's own
Imsak; each of 0/5/10/15/20 pins Imsak and changes nothing else, and
`validateTimings` accepts it; the rule counts back from the Fajr shown with
the user's Imsak offset on top (and never past Fajr); a Fajr just after
midnight puts Imsak the evening before; a day with no Fajr is left alone;
coercion; Today's week (`buildProvisionalWeek`, real adhan.js) has
Imsak = Fajr for every day with "at Fajr" and the other times unchanged;
a source scan that every file applying `applyOffsets(` also applies
`applyImsakRule(`.

**Commands run and their result.** `npm run preflight`: green — 763
suites, 11,101 tests. Two failures fixed on the way: a missing effect
dependency in the Log (lint), and the new sheet calling the safe-area hook
while hidden, which broke `daruriAlertChips.test.tsx`'s render of the card
(now mounted only while open, like the screen's other sheets).

**Checked on a device.** `Mihrab_Shots_37`, the branch's debug build with
Metro from the worktree, English: the row reads "Imsak · As the source
gives it" with its help line; the sheet lists the six choices; "At Fajr"
is saved and shown; set back to the default afterwards. Screenshots in
`~/Downloads/mihrab-ramadan-review/T4/`. Arabic not looked at for this row.

**Not verified.**
- Imsak itself is shown nowhere outside Ramadan (only the Suhoor
  countdown reads it), so the resulting time on a screen is checked in T6.
- The widget payload does not carry Imsak, and no notification uses it
  until T8; the scan test is what holds those paths to the rule.
- Web and Electron builds.

**Differences from the plan and why.**
1. The rule is applied **after** the per-prayer offsets, not before:
   applied first, "at Fajr" would be at the unadjusted Fajr, minutes off
   the Fajr the user sees whenever they have a Fajr offset. The user's own
   Imsak offset is still laid on top.
2. The row's help line describes the setting rather than printing today's
   resulting time: the settings page has no timetable in hand, and loading
   one there for a help line is out of proportion.

**For the maintainer to decide.** Nothing new.

**Strings needing native review.** `settings.imsakRule*` in all twelve
languages other than English. The Turkish wording avoids "imsak" for
Fajr's start (Diyanet calls the start of Fajr "imsak"), using "sabah
vakti" instead; Indonesian uses "Subuh" for Fajr.

---

## Between T4 and T5 — the three bugs found so far, fixed

Asked for by the maintainer after T4 ("fix the three found bugs").

**1. The standard Hijri calendar skipped a day each Dhul-Hijjah** (T1's
finding; in the released app). Fixed on `main` (`d3722cc8`), merged here.
`isHijriLeap` is now derived from the year starts `tabularFromJd` uses —
years 3, 6, 8, 11, 14, 17, 19, 22, 25, 27, 30 of the cycle — instead of
the textbook list one year off from them. The starts were kept, not the
list: measured against ICU's `islamic-umalqura` for 1429–1470, the app's
calendar places 1 Ramadan, 1 Shawwal and 10 Dhul-Hijjah on Umm al-Qura's
day 89 times in 126, the textbook (`islamic-civil`) 70. Switching to the
textbook would have moved about a third of all dates and made those worse.
`__tests__/hijriTabularContinuity.test.ts`: every civil day 1900–2100
moves the date by one; nothing before the 19th of Dhul-Hijjah moved; the
three dates people keep did not move 1440–1460. Two assertions in
`featureModules.test.ts` that pinned the textbook list now pin the
derived one. T1's continuity tests on this branch now cover 1,300 days
across two year ends.

**2. Sync could leave two fasts on one day** (T3's finding; in the
released app). Fixed on `main` (`12847a05`), merged here. `mergeFasting`
keys by date alone; `pickFastEntry` decides (newest `loggedAt`; in the
same instant a clear, then a completed fast, then one marked not fasted,
then text order); `coerceFastEntries` collapses a pair an earlier sync left
behind. `__tests__/fastOnePerDay.test.ts`; one test in
`quranStateCharacterization.test.ts` asserted the old two-rows-per-day
shape and now asserts one. `docs/sync-conflict-rules.md` updated.

**3. A Ramadan answer moved the offline Umm al-Qura Isha** (T2's
finding; only on this branch). `calendarGregorianToHijri` (`convert.ts`)
reads the chosen calendar with its adjustment and the server's
announcements but not the user's answers (`baseMonthTable` in
`calendar.ts`); `localAdhan.ts` reads that for the 120-minute Isha. Test in
`calculationMethods.test.ts`, checked to fail with the old read.

**Commands run.** Preflight green on `main` (759 suites, 10,995 tests)
and on this branch after the merge (765 suites, 11,110 tests).

**Not verified.** On a device: none of the three shows on a screen today
(late Dhul-Hijjah, a re-typed fast synced between two devices, Umm
al-Qura offline in Ramadan). Web and Electron builds not run.

**For the maintainer.** The two `main` commits and the changelog commit
(`bb645f99`) are local and not pushed. The plan said a stored-format or
rule change goes to you first; the merge rule change was asked for here.
The plan's §4.5 line "`mergeFasting` is unchanged" is out of date.
