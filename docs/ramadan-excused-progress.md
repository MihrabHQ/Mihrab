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

---

## T5 — The two questions

**What changed for the user.**
- From Maghrib on the evening before the calendar's 1 Ramadan, a row on
  Today asks "Has Ramadan been announced?". Answers: "Yes, it begins
  tomorrow", "It began today", "Not announced yet" (which moves the start
  a day, shows that day as the 30th of Sha'ban and asks again the next
  evening). Unanswered on the first day itself: "Yes, it began today" or
  "No, it begins tomorrow". The first time each year the sheet also offers
  the Imsak choice.
- From Maghrib on the 29th: "Eid, or the 30th day?" — "Eid is tomorrow",
  "Tomorrow is the 30th", "Not announced yet". Unanswered, the next day
  asks "Today is Eid" / "Today is the 30th".
- Settings › Prayer times › Ramadan: the switch "Ask when Ramadan begins
  and ends" (on by default), and from three days before the month until a
  month after Eid, the two dates in force ("· confirmed" or "· by the
  calendar"), each correctable: the calendar's first day or a day either
  side; Eid after 29 or 30 days; or back to the calendar's.

**Files.**
- `src/ramadan/edgeQuestions.ts` (new, pure): `dueQuestion`,
  `rowForAnswer`, `settingsRamadanYear`, `startChoices`, `endChoices`.
- `src/ramadan/ramadanAsked.ts` (new): device-local asked-state
  (`@mihrab/ramadan/asked.v1`; the Imsak choice per year now, the Eid
  screen and summary in T9), in the STAYS list of
  `syncCompleteness.test.ts`.
- `src/ramadan/formatDay.ts` (new): a civil date in the app's language,
  Latin digits.
- `src/ramadan/ramadanYear.ts`: `civilFirstDayOf` can read the calendar
  without the user's answers.
- `src/screens/ramadan/RamadanChoiceSheet.tsx` (new): one sheet for the
  questions and the settings choices, drawn as `LogPassedPrayerSheet`.
- `src/screens/ramadan/useRamadanQuestion.tsx` (new): the due question
  (a one-minute tick), its words, what an answer writes, the Imsak row.
- `src/screens/home/RamadanQuestionRow.tsx` (new), mounted with the
  Ramadan card in `HomeScreen.tsx`.
- `src/screens/settings/RamadanDatesCard.tsx` (new), mounted in
  `PrayerTimesSettingsScreen.tsx`.
- 13 locales: 17 `ramadan.*` and 11 `settings.ramadan*` keys.

**Tests added.** `__tests__/ramadanEdgeQuestions.test.ts` (12): which
question and answers at every moment and nothing on other days; every
answer in both tables, written and then read back through the core
(including two "not yet"s in a row, "began today" on the eve, Eid a day
late on the pending day, and the 30th then Eid with no second question);
the settings window, the choices, and that Settings reads the calendar's
own first day whatever was answered.

**Commands run and their result.** `npm run preflight`: green — 766
suites, 11,122 tests. Fixed on the way: a test helper named `use()` taken
by lint for a hook; the settings card reading `new Date()` while
rendering (`reactCompilerScope.test.ts`) — it uses `useRenderClock`.

**Checked on a device.** `Mihrab_Shots_37`, debug build, Metro from the
worktree. Emulator time zone set to America/Los_Angeles (the app's place
is Mendocino County) and the clock moved; both put back afterwards
(Europe/Stockholm, `auto_time 1`, read back). In
`~/Downloads/mihrab-ramadan-review/T5/`:
- 2027-02-06 18:30 (Maghrib 17:39): the row; the sheet naming "Sunday,
  February 7" with the Imsak row; Imsak "At Fajr" moved Suhoor from 05:48
  to 05:58 (T4's on-screen check); "Not announced yet" → row gone.
- 2027-02-07 18:30: the label reads 30 Sha'ban 1448; the row is back, the
  sheet names "Monday, February 8", no Imsak row (asked once this year);
  "Yes" → row gone, Suhoor card stays.
- 2027-03-08 19:00: "29 Ramadan 1448"; "Eid, or the 30th day?"; "Not
  announced yet".
- 2027-03-09 12:00: the pending question; "Today is the 30th" → the label
  reads 30 Ramadan 1448 and the row is gone.
- Settings: "Monday, February 8 · confirmed", "Wednesday, March 10 ·
  confirmed"; the Eid sheet ("after 29 days" / "after 30 days" / the
  calendar's). The same card and the start sheet in Arabic.

**Not verified.**
- The Today row and its sheet in Arabic (only the settings sheet was seen
  in Arabic).
- The Minimal layout: it does not show the Ramadan card, so it does not
  show the question either. Its users get the question from the T8
  notification and Settings only.
- No render test for the two sheets (the logic is tested pure).
- Phone sizes other than the emulator's; light theme only; web and
  Electron.

**Seen, not caused here.**
- At a cold start with the clock moved, React reports "Cannot update a
  component (`TodayCardImpl`) while rendering a different component
  (`HeroToday`)". Neither is touched by this branch; not investigated.
- After "Not announced yet" on the eve, the Suhoor card stayed up to 30 s
  (its own timer) before going. T6 rewires that card on the core and will
  check it reacts at once.

**Differences from the plan and why.**
1. The questions' first-day answers are "began today" / "begins
   tomorrow" (the plan had one confirming answer and a dismiss): with only
   a dismiss, someone whose authority started a day late had no way to say
   so on the day.
2. On the pending day the Hijri date line shows the calendar's guess
   ("1 Shawwal") until answered. T6 decides whether the line should say
   something else while the question is open.
3. Dates are printed with Latin digits, also in Arabic, while the existing
   Hijri line on the same card uses Arabic-Indic digits. Say which you want.

**For the maintainer to decide.** Points 2 and 3 above.

**Strings needing native review.** All 28 new keys in the twelve
languages other than English (`/tmp/ramtools/t5.json` had the source).

---

## T6 — Today in Ramadan

**What changed for the user.**
- **The fast, beside Maghrib.** On a Ramadan day (today's card or an
  earlier day's), Maghrib's line carries a small labelled pill — "Fast" —
  on both the full card and the Minimal times sheet. Before Maghrib a tap
  offers "Not fasting today"; from Maghrib one tap marks the day "Fasted";
  on an earlier day it asks fasted or not; tapping a marked pill un-marks
  it. Not on a day to come, not on the day after the 29th while it is
  undecided, and not outside Ramadan.
- **The Suhoor/Iftar card** now asks the core with the settings in hand,
  so an answer to the Ramadan question moves it on the same render (the
  30-second lag seen in T5 is gone), and it is hidden on the pending day.
- **The odd nights.** From Maghrib before the nights of the 21st, 23rd,
  25th, 27th and 29th until their Fajr, the card's label reads "Ramadan ·
  An odd night of the last ten nights".

**Files.**
- `src/ramadan/fastCheck.ts` (new, pure): `fastCheckMode`, `fastCheckTap`.
- `src/screens/home/FastCheck.tsx` (new): the pill.
- `src/screens/home/useFastCheck.tsx` (new): which row, the tap, the
  question sheet; writes through `fasting/fastWrites`.
- `src/screens/home/PrayerRow.tsx`, `TodayTimesSheet.tsx`: optional
  `fast` on a row; `TodayCard.tsx`: `useFastCheck`, the prop on both row
  lists, the sheet after `LogPassedPrayerSheet`.
- `src/screens/home/RamadanCountdownCard.tsx`: gated on `ramadanToday`
  with the settings' rows, hidden on `pending-end`, the odd-night label.
- 13 locales: 10 `ramadan.*` keys.

**Tests added.** `__tests__/fastCheck.test.tsx` (8): the three moments;
not outside Ramadan, not on a day to come, not while excused; not on the
pending day, back when it is answered as the 30th, gone when it is Eid;
follows a month confirmed a day late; every tap in every state; the pill's
three states for a screen reader and no press before the record is read.

**Commands run and their result.** `npm run preflight`: green — 767
suites, 11,130 tests. Fixed on the way: `minimalUi.test.ts` reads
`TodayCard`'s source and wants the passed-prayer sheet right after the
layout branch, so the fast sheet goes after it.

**Checked on a device.** `Mihrab_Shots_37`, time zone America/Los_Angeles,
with the debug app holding T5's answers (Ramadan from 8 February): 27
February (20 Ramadan) at noon — the pill on Maghrib's line, "Today's
fast" sheet, "Not fasting" shown and un-marked; at 18:30 — "Ramadan · An
odd night of the last ten nights", one tap → "Fasted". The same card in
Arabic. Clock, zone (Europe/Stockholm) and language put back.
Screenshots in `~/Downloads/mihrab-ramadan-review/T6/`.

**Not verified.**
- The Minimal times sheet with the pill (built, not looked at), and
  Minimal has no Ramadan card, so no odd-night line there.
- Tablet widths, the compact row tier, large type, dark theme.
- The iPhone Duo (AGENTS.md §8): not looked at.
- A past day's question sheet ("The fast of …"), only by test.

**Differences from the plan and why.**
- The odd-night line is on the Ramadan card, not a line of its own on
  Today: the card is where Ramadan already lives, and a separate line
  would be a second Ramadan element on a calm page. The Log's line is T7.

**For the maintainer to decide.** Nothing new.

**Strings needing native review.** The 10 `ramadan.fast*` and
`ramadan.oddNight` keys in the twelve languages other than English. In
Arabic "Fasted" is first person (صُمتُ), as the pill is the reader's own
record.

## T7 — The Log and the Fasting page

**What changed for the user.**
- Log, a Ramadan day: the fast row is the day's own Ramadan fast. A
  blank Ramadan day offers "Not fasted" beside "Mark as fasted", so a
  missed day can be recorded rather than left empty. On the eves of the
  odd nights of the last ten the day says so.
- Log, outside Ramadan, with days owed: "Mark as fasted" asks once which
  fast it was, a make-up fast or a voluntary one. With nothing owed it
  does not ask. Under the fast row: "Fasts to make up: N →", to the
  Fasting page.
- Fasting page, rebuilt as a view over the one fast record: a grid per
  Ramadan (this one and five back, arrows between years), each day
  fasted, not fasted or blank, a tap gives the three choices. Above it,
  per year: to make up · made up. Stats, the day-before reminder, the
  upcoming list and the logged list (make-up fasts named as such) stay.
- Removed from the Fasting page: the hero, its own "mark today" button
  (the Log does that), and the Monday/Thursday encouragement text, which
  quoted a hadith with no source in the app (§1.5 — see below).
- The old grid never showed a fast: it keyed cells by a made-up date
  that no write ever used. The new one reads the same entries the Log
  writes.

**Files.** `src/screens/LogScreen.tsx`, `src/screens/FastingScreen.tsx`
(rewritten; no reads or writes of its own — all through
`fasting/fastWrites.ts`), `src/storage/durableWrite.ts` (a comment),
`__tests__/fastWrites.test.ts`, 13 locales: 12 `fasting.*` keys.

**Tests added.** `fastWrites.test.ts`: the only writers of the fast
record are `fastWrites.ts` and the snapshot store (FastingScreen and
LogScreen no longer are); the storage key is declared once.
`quickLogHydration.test.ts` now checks that `toggleFast` waits for the
record and that LogScreen never writes the key itself.

**Commands run and their result.** `npm run preflight`: green — 767
suites, 11,131 tests.

**Checked on a device.** `Mihrab_Shots_37`, Europe/Stockholm, clock at
15 April 2027 (8 Dhul-Qaʿdah 1448), debug app with T5's Ramadan (8
February – 9 March) and T6's fasted day 20: on the Fasting page days 5, 6
and 7 marked not fasted → "To make up: 3 · made up: 0"; the Log shows
"Fasts to make up: 3"; "Mark as fasted" today asks which fast → make-up;
yesterday the same → Log "Fasts to make up: 1", Fasting page "To make up:
1 · made up: 2". Clock put back (`auto_time 1`, date checked).
Screenshots in `~/Downloads/mihrab-ramadan-review/T7/`.

**Not verified.**
- No render test for the grid or the kind sheet; device only.
- Arabic / RTL, Minimal layout, dark theme, large type, tablet widths.
- A year with more than one Ramadan owed (paying the oldest first is
  covered by `fastBalance.test.ts`, not seen on screen).
- The iPhone Duo.

**Differences from the plan and why.**
- The Fasting page lost its hero and "mark today": two places to log one
  fast is how the old page drifted from the Log. One writer, one place to
  tap.

**For the maintainer to decide.**
- The Monday/Thursday encouragement text is gone because it quoted a
  hadith without a source. If you want it back, give the wording and the
  reference and it goes in as a sourced line.
- A not-fasted day is shown by a line through the number on a grey cell.
  On round digits (6, 8, 9) the line is hard to see at phone size; a dot
  or an outline would read better. Left as is for now.
- The Log header's "Nothing owed ✓" counts prayers, and sits above a
  fast balance of 3. Someone may read it as covering fasts too.

**Strings needing native review.** The 12 `fasting.*` keys in the twelve
languages other than English, above all `kindBody` ("You have Ramadan
days to make up.") and `typeQadha`.

## T8 — Ramadan notifications

**What changed for the user.** A "Ramadan" group in Settings ›
Notifications:
- **Ramadan questions** (on by default, D14): 30 min after Maghrib the
  evening before the first day, and 60 min after Maghrib on the 29th with
  one more two hours later while it is still unanswered. Sent only where
  notifications are already allowed; never asks for permission. A tap
  opens Today with the question's sheet open.
- **Log the day's fast** (off): 15 min after Maghrib on a Ramadan day with
  nothing recorded, "The fast of Monday, March 1 · Was this day fasted?"
  with **Fasted** / **Not fasted**. The answer goes to that date, through
  the one writer, and only to a day still blank. Recording the fast in the
  app takes the notice away.
- **Suhoor** (off) with **Before Imsak** (15/30/45/60/90, default 45):
  "Imsak in 45 min.", gone at Imsak.
- **Odd nights** (off): at Maghrib before nights 21, 23, 25, 27, 29, the
  plain label.
- **Fasts to make up** (off): "Fasts to make up: N" added to the Monday and
  Thursday reminder, and a notice 30 days before the first day.
- The day-before fasting reminders: "Ramadan begins tomorrow" removed (the
  start question replaces it); the English text names the day and claims
  no reward.

Nothing is sent on the pending day (after the 29th, unanswered), and a
question answered in the app moves the month and so takes its notice away.

**Files.** New: `src/ramadan/ramadanAlertPlan.ts` (pure: which notices,
when — every one decided by asking `ramadanToday` / `dueQuestion` at the
notice's own instant), `src/notifications/ramadanAlerts.ts` (writes them,
prefix `ram-`, channel `prayer_app_ramadan`, the button handler),
`src/notifications/ramadanAlertIds.ts`, `src/ramadan/askRequest.ts`,
`src/screens/settings/RamadanAlertsGroup.tsx`. Changed: settings
(`types.ts`, `storage.ts`, the notifications slice), `HomeScreen.tsx`
(scheduled beside the end-of-day prompt, from the same week),
`adhanSafetyControls.ts` (the handler joins the journal actions),
`notificationRoute.ts` (three routes), `fastWrites.ts` (retires the day's
notice), `RamadanQuestionRow.tsx` (takes the request),
`fastingReminders.ts`, `AppNavigationRoot.tsx` and `FastingScreen.tsx`
(the make-up switch), `NotificationSettingsScreen.tsx`. 13 locales: 19
keys.

**Tests added.** `ramadanAlerts.test.ts` (20): each kind of day (the eve,
the "not yet" placeholder moving the question, the 29th, answered as Eid,
answered as the 30th, odd nights, make-up only while owed, nothing
outside Ramadan); every switch off; no fast notice for a recorded day;
the cap, the window, nothing in the past, sorted; cancels only `ram-`
ids; no questions without permission; the notice's date and buttons; the
Suhoor timeout; "Fasted" pressed the next morning writes the notice's
date; "Not fasted" records the day owed; never overwrites; another
feature's button is not taken; an in-app write retires the notice.
`fastingReminders.test.ts` (3): no "Ramadan begins", no reward wording,
the make-up count on Monday/Thursday only. `ramadanAskRequest.test.ts`
(3). `syncCompleteness`: `ram-` and `home.ramadanAlerts` recorded as not
stores.

**Commands run and their result.** `npm run preflight`: green — 770
suites, 11,159 tests. Fixed on the way: the compiler-purity test read a
curried toggle handler as a call during render (rewritten as a plain
handler).

**Checked on a device.** `Mihrab_Shots_37`, zone America/Los_Angeles
(the location's), debug app with Ramadan 8 Feb – 9 Mar confirmed. Settings
group screenshot. At 12:00 on 27 Feb (day 20) the alarms were written;
clock moved: 18:04 → "Ramadan · An odd night of the last ten nights";
04:49 on the 28th → "Suhoor · Imsak in 45 min."; 18:20 → the fast notice.
With the app's screens closed, at 07:00 the next morning "Fasted" →
28 Feb (day 21) fasted on the Fasting page; on 1 March at 21:00 "Not
fasted" → day 22 owed, "To make up: 2". Clock, zone (Europe/Stockholm)
put back. Screenshots in `~/Downloads/mihrab-ramadan-review/T8/`.

**Not verified.**
- The two question notices on the device (the debug app's month is
  confirmed at both ends; undoing that was not worth it here) and a tap
  opening the sheet — planning and routing by test only. Minimal layout
  has no question row (as noted at T5), so there a tap opens Today without
  the sheet.
- The make-up notice and the Monday/Thursday count on the device.
- iOS (categories and buttons), web and desktop. The web shim schedules,
  so the switches are shown there; the buttons are Android/iOS only.
- `am kill` did not end the process (a headless task kept it), so "app
  closed" here means no screen open, not a cold process.

**Differences from the plan and why.**
- There is no shared budget in `alertCoverage.ts`; each reminder module
  caps itself (dhikr: 3 days, 24 pending). This one does the same with the
  plan's 3 days and 8 pending.
- The notices ride AlarmManager (`buildTimestampTrigger`, exact only where
  exact alarms are already allowed) instead of a plain trigger. A plain one
  goes to WorkManager, which battery managers defer — found on the device,
  where nothing fired. No new permission is asked for.
- The fast notice is dated ("The fast of …"), not "Today's fast": it is
  often read the next morning. The Suhoor notice times out at Imsak.
- The make-up notice comes at the fasting reminders' hour.

**For the maintainer to decide.**
- The `fasting.reminder.*` keys are in **none** of the 13 locale files, so
  the day-before fasting reminders have always been English in every
  language. The English is now reward-free (Ashura, Arafah, the Six of
  Shawwal and the White Days had reward claims; "Ramadan begins tomorrow"
  had a du'a). No locale value carried such wording, because none exists.
  Translating them is new work; say if you want it.
- The make-up count in the Monday/Thursday text is the count when the
  reminders were last written (app opened, or the Fasting page), not when
  they fire.

**Strings needing native review.** 19 keys in the twelve languages other
than English: `ramadan.channelName`, `notifTitle`, `notifAskBody`,
`notifSuhoorTitle`, `notifSuhoorBody`, `notifMakeUpTitle`, and the
`settings.ramadan*` / `fastMakeUpReminder*` rows. In Arabic the Suhoor
lead reads «قبل الإمساك بـ {{minutes}} دقيقة»; Chinese glosses Imsak as
止斋时（Imsak）.

## T9 — The end of the month

**What changed for the user.**
- **Eid screen**: "Eid Mubarak", the Hijri date, "Days fasted this
  Ramadan: N" (left out at 0), one Close button. Shown once a year on this
  device, on the first look at Today on 1–3 Shawwal, and only for a
  **confirmed** 1 Shawwal (the user's answer, or the calendar's date when
  the app does not ask). Never answered → never shown. Answered late, on
  the day after the 29th, as the 30th → shown the next day. A fade, or
  none under reduce-motion.
- **Summary card on the Log**, at the top: "Ramadan 1448 · Fasted: 2 · To
  make up: 2", tap → Fasting page, × dismisses for good. From 1 Shawwal for
  30 days or until dismissed, confirmed end or not.
- The pending day (question row, no fast check, no countdown) was already
  in place from T5/T6.

**Files.** New: `src/ramadan/eid.ts` (pure: `eidScreenDue`, `summaryDue`,
`ramadanCounts`), `src/screens/ramadan/EidScreen.tsx` (`EidScreenHost`,
mounted on Today beside the question row),
`src/screens/ramadan/RamadanSummaryCard.tsx` (top of the Log). The
asked-state's `eidShownAt` / `summaryShownAt` (made in T5) now written.
13 locales: 3 keys.

**Tests added.** `eidScreen.test.ts` (9): shown for a confirmed S and
never an assumed one; once only; a day late when answered on the pending
day; on the days of Eid only; with the question off, on the calendar's
date; the summary after the end (confirmed or not), until dismissed, for
30 days; its numbers (Ramadan fasts of that month only, tombstones and
other months left out, owed from that year).

**Commands run and their result.** `npm run preflight`: green — 771
suites, 11,168 tests. Fixed on the way: `verticalBarIsDuoOnly` wants every
Modal clear of the Duo's bar, and keeps `useVerticalBarInsets` to files
checked on the Duo, so the Eid screen uses `useSheetPadding` like the
sheets.

**Checked on a device.** `Mihrab_Shots_37`, zone America/Los_Angeles,
debug app with 1 Shawwal 1448 confirmed as 10 March 2027: at noon that day
Today opened under the Eid screen ("1 Shawwal 1448 · Days fasted this
Ramadan: 2"); Close; relaunched — not shown again; the Log's summary card
read "Fasted: 2 · To make up: 2" (four days owed, two made up in T7).
Clock and zone put back. Screenshots in
`~/Downloads/mihrab-ramadan-review/T9/`.

**Not verified.**
- Arabic, dark, tablet and the two other endings (30 days confirmed, never
  answered) on the device: the screen is once a year and this device has
  now shown 1448's. T10's whole-month pass uses Ramadan 1449 and will look
  at them there.
- Onboarding and the crash screen by reasoning only: onboarding is pushed
  over Today (Today not focused, and `onboardingComplete` is required); the
  crash screen replaces the whole tree.
- The designer contract by reading, not the subagent: tokens only (two
  magic numbers replaced), reduce-motion, Start/End only, pressed states,
  labels, light/dark through the palette.

**Differences from the plan and why.**
- One number on the Eid screen, not up to three: days fasted is the only
  one the app holds that belongs there (the balance is kept off by the
  plan), and principle 4 says the app does not gamify.
- "The first time Today is in front on or after S" is bounded to the three
  days of Eid, so a first look in Dhul-Qa'dah does not say Eid Mubarak.
  The summary card is bounded to 30 days for the same reason.
- The screen is marked shown when it appears, not when it is closed: once
  means once, even if the app is closed with it up.

**For the maintainer to decide.** The Eid window (3 days) and the summary
window (30 days) are constants in `ramadan/eid.ts`.

**Strings needing native review.** `ramadan.eidTitle` (Turkish
"Bayramınız mübarek olsun", Indonesian "Selamat Idulfitri", Chinese
开斋节吉庆), `ramadan.eidDaysFasted`, `ramadan.summaryLine` in the twelve
languages other than English.

## After T9 — the maintainer's answers (2026-11-30)

**The Monday/Thursday line: restored, with its source.** The text removed in
T7 ("deeds are presented to Allah on Mondays and Thursdays") is Jāmiʿ
at-Tirmidhī 747 (Abū Hurayrah: "Deeds are presented on Monday and Thursday,
and I love that my deeds be presented while I am fasting"; al-Tirmidhī:
ḥasan gharīb; Aḥmad Shākir and al-Albānī: ṣaḥīḥ; Bashshār ʿAwwād: ḥasan;
Zubayr ʿAlī Zaʾī: isnād ḥasan). The presentation of deeds on those two days
is also Ṣaḥīḥ Muslim 2565. Back on the Fasting page on Mondays and Thursdays
outside Ramadan, with "Jami' at-Tirmidhi 747 →" under it opening the hadith
in the app's own library. The old line's 13 translations were still in the
locale files; the book name is the library's own key — no new strings.
- The library's edition (Open-Hadith-Data) numbers it **678**; its id is
  `b:tirmidhi:677` (the row's place in that file). Checked by running the
  pack build's `gradeBook` over the cached sources: the row is kept, with
  the four gradings above. On the emulator: without the book, the reader
  offers the 3.7 MB download; after it, the hadith with its four grades,
  titled "Jami' at-Tirmidhi · 678".

**The day-before fasting reminders: translated.** `fasting.reminder.monday`,
`thursday`, `whiteDays`, `ashura`, `arafah`, `sixOfShawwal` in all 13
languages, using the names the app already gives those days
(`events.*`). The English is exactly the code's fallback. A test now fails
if any reminder is missing from a language or the English drifts from the
fallback.

**Commands run.** `npm run preflight`: green — 771 suites, 11,169 tests.

**Strings needing native review.** The six `fasting.reminder.*` keys in
the twelve languages other than English.

## Review of T0–T9 (2026-11-30)

Read again, file by file, against the plan: the Hijri layer, the core, the
questions, Imsak, the fast record and its writer, Today, the Log, the
Fasting page, the notices, the end of the month. Found and fixed:

1. **A third "not announced yet" threw the month back to the calendar's
   date.** Each "not yet" moves the first day on by one; the calendar
   refuses a start more than two days from its own
   (`MAX_OVERRIDE_SHIFT_DAYS`), and a refused row is no row — so the third
   put Ramadan back on the calendar's day, by then three days in the past
   (the app would have said "day 3"). The same after two "not yet" and
   then "No, it begins tomorrow" on the day. Answers the calendar cannot
   hold are no longer offered (`edgeQuestions.ts`, `reachable`).
2. **Eid named on a guess.** With a calendar whose Ramadan is 29 days,
   the event banner and the widget's seasonal data said "Eid al-Fitr" on
   the evening of the 29th and the day after it, while the app was still
   asking. `eidIsUndecided` now keeps every surface quiet until the user
   says or the question is over.
3. **The notices stopped after three days unopened.** They were written
   only by Today. `resyncPrayerAlertsFromStorage` (the headless top-up and
   the after-update writer) now writes them too, so a phone answered from
   the shade is still asked on the evening of the 29th.
4. **Minimal layout**: no Eid screen (it was mounted inside the Ramadan
   card) and a tapped question notice opened nothing. The Eid screen is
   mounted once, on Today, in every layout; Minimal mounts the question's
   sheet without its row (`sheetOnly`).
5. **The Log's summary card** showed "Fasted: 0 · To make up: 0" to people
   who never log fasts. Hidden when both are zero.
6. **"Which fast was it?"** was asked on dates where a make-up fast pays
   nothing (before the Ramadan it is owed from had ended). Asked only
   where it would count (`makeUpCountsOn`).
7. **A question answered in the app** stayed in the notification shade.
   Cleared on answer.
8. **The default (questions only) decrypted the fast record on every
   resync.** Read only for the two notices that need it.
9. Smaller: the Ramadan routes moved beside the ids, so the scheduler does
   not load the Qur'an and hadith readers of `notificationRoute`; a
   `new Date('…T12:00:00')` string parse replaced by numbers.

**Tests added.** `ramadanEdgeQuestions` (3: two "not yet" then no third,
the day after two, the lists unchanged otherwise); `eidScreen` (3:
`eidIsUndecided`); `fastBalance` (`makeUpCountsOn`, `payableFrom`);
`ramadanAlerts` (3: the headless resync, the shade cleared, no decrypt for
the questions alone).

**Commands run.** `npm run preflight`: green — 771 suites, 11,179 tests.
The debug app launched on the emulator: Today, the Log and the Fasting
page draw; no new error in the log.

**The plan adjusted** (`docs/ramadan-excused-plan.md`): T8 (no shared
budget; AlarmManager; both writers), T10 step 4 (use Ramadan 1449 and a
list of what is still unseen on a device), T13 (the check-in scheduled
like the Ramadan notices), T14 (the two seams, and both schedulers).

**Left as they are, for the maintainer.**
- A fast logged from the Log on the day after the 29th is typed "Ramadan";
  if that day is then answered as Eid the row stays, as a Ramadan fast on
  1 Shawwal. Rare; a rule for it would be a ruling.
- Turning "ask about Ramadan's dates" off keeps answers already given for
  that year (including an unconfirmed "not yet"). They can be taken back
  from the same card ("use the calendar's date").
- Settings offers the calendar's date ±1 for the first day; the questions
  can reach +2.
- React logs "Cannot update a component (TodayCardImpl) while rendering
  HeroToday" at launch. `HeroToday.tsx` is untouched on this branch and
  the branch's addition to TodayCard sets no state synchronously, so it
  looks older than this work; not chased here.
- Still open from before: the grid's not-fasted mark, the Log's "Nothing
  owed", the 747/678 numbering on the hadith link.

## T10 — Ramadan checkpoint (stop for review)

**1. Audits.**
- `/locale-audit`: key parity unchanged against `main` (157 mismatches on
  both, none ours). The 83 new keys are in all 13 files. Its "suspected
  fallbacks" from this branch are words the language shares with English
  ("Ramadan", "Imsak", "Eid Mubarak" in Swedish and German, a bare
  `{{date}}: {{state}}`), not untranslated strings.
- `/tokens-audit`, `/icon-audit`: nothing from this branch.
- `/a11y-scan`: two of ours, fixed — the hadith link had no label; the fast
  pill's symmetric hit area is marked rtl-safe. `LogScreen.tsx:1250` is
  older than this branch and left.

**2. The web builds.** `npx webpack --mode production --env web` and
`npm run build` both compile, with the four warnings `main` has (the
Geolocation shim, the PDF view). The desktop dependencies were linked
from the main checkout for the run and the link removed. Driven with
`desktop/scripts/drive.js` and a steps file kept outside the repo
(`desktop/` is not committed), the **page's clock set by Playwright's
`page.clock`** to 26 Feb 2027 18:00, a fresh profile, Stockholm: Today
shows "20 Ramadan 1448", the fast check beside Maghrib (one tap →
"Fasted"), the Ramadan card's odd-night label; the Log says the fast is
kept and the odd night; the Fasting page draws the grid and the fast. At
19:30 (after Isha) Today has turned to tomorrow's card, which correctly
has no fast check — see the open questions.

**3. Docs.** `ARCHITECTURE.md`: "Ramadan" and "Fasting" sections.
`CHANGELOG.md`: nine lines under Unreleased › Added. `docs/data-sources.md`
says nothing about Imsak, so nothing there was wrong.

**4. A whole month on the emulator** — Ramadan 1449, never answered
before, debug app, zone America/Los_Angeles (the location's), clock moved
by hand. Screenshots in `~/Downloads/mihrab-ramadan-review/T10/`.
- *The eve* (27 Jan 2028): the start question written for Maghrib + 30,
  arrived; the sheet with three answers and the Imsak choice; "Not
  announced yet" → day 1 moved to the 29th, the question and the Ramadan
  card gone, the 28th the 30th of Sha'ban.
- *Second evening*: the question arrived again on its own; **tapped with
  the app in the background, Today opened with the sheet up** (after the
  fix below). "Not announced yet" again.
- *Third evening*: only "Yes, it begins tomorrow" and "It began today"
  (the review's ±2-day fix). "Begins tomorrow" → 1 Ramadan = 30 Jan;
  Suhoor 05:20 and the fast notice 17:46 written for it.
- *Day 1*: "1 Ramadan 1449", the fast check, the card.
- *Day 20, after Maghrib*: "20 Ramadan 1449", "An odd night of the last
  ten nights".
- *The 29th*: the end question at 19:03 and again at 21:03, both arrived.
  The day after had no Suhoor and no fast notice written.
- *The pending day*, unanswered: "Eid, or the 30th day?" on Today, no fast
  check, no Ramadan card, no Eid screen. Answered "Today is the 30th" →
  "30 Ramadan 1449", the check and the card back.
- *Eid, a day late* (29 Feb 2028), Arabic, dark: the Eid screen with
  "١ شوال ١٤٤٩". **«عيد مبارك» broke onto two lines** — fixed (below), and
  seen fixed in 1451. With the questions turned off, the calendar's
  1 Shawwal brought the screen (1450, 1451); at a tablet width
  (`wm size 2000x2600`, density 300) it is calm and centred (1452).
- *The day after Eid*: "2 Shawwal 1452", no screen.
- Put back: English, theme on System, the questions on, the screen size,
  the clock and zone (Europe/Stockholm, `auto_time 1`, date checked).

**Fixed during the pass.**
1. **A tapped notification opened the app where it was, if the app was in
   the background.** The press goes to `onBackgroundEvent`, and only the
   foreground listener read its destination (`notificationRoute`). Not
   only the Ramadan question: the khatmah, ayah of the day, hadith, dhikr
   and download notices too — #27's fix held only for a closed app or one
   on screen. The background handler now hands the press to the
   navigation's listener when one is subscribed (`linking.ts`,
   `routePressedInBackground`); with the app closed it does nothing and
   the launch reads the press as before. Seen on the emulator; tests in
   `notificationPressInBackground.test.ts`.
2. **The Eid greeting wrapped in Arabic** — the column and its lines now
   take the screen's width.

**Commands run.** `npm run preflight`: green — 772 suites, 11,182 tests.

**Not verified.**
- The Eid screen in the Minimal layout: my tap on "Minimal" missed, so the
  screens above are the full layout. It is mounted on Today outside the
  layouts since the review.
- The make-up notice and the Monday/Thursday count on a device.
- iOS and the Mac, anywhere.
- "Never answered" as an ending on a device (by test only).

**Seen, and for the maintainer to decide.**
- After Isha, Today shows tomorrow's card, so today's fast can only be
  ticked by stepping back a day, from the Log, or from the fast
  notification. In a Stockholm winter that leaves the check on screen for
  about 90 minutes after Maghrib. Options: keep today's check on the turned
  card until Fajr, or leave it (the notification covers it).
- On the pending day the date line says "1 Shawwal 1449" — the calendar's
  guess — while the app is asking (known since T5).
- After a "Not announced yet", the next evening's sheet still says "The
  calendar puts the first day of Ramadan tomorrow…" — it is our placeholder
  by then, not the calendar. A different sentence for that evening would
  be one new string.
- The two end questions (19:03, 21:03) are both left in the shade if
  neither is answered.
- When the clock is moved by hand past a notice's time, the resync that
  the prayer alerts trigger can cancel that notice just as it fires. In
  real time a notice fires long before anything resyncs; noted because it
  will bite anyone testing this way.

**Strings needing native review.** Every string listed under T4–T9 and
"After T9", none new here.

**Stop.** T11 waits for the maintainer.

## After T10 — today's fast check after Isha (2026-12-01)

**The maintainer's decision.** After Isha, when Today turns to the next
day, keep today's fast check on the card until 00:00, with a choice of
Isha, Islamic midnight, 00:00 or Fajr.

**What changed for the user.**
- After the day's card has turned (from its Isha), the next day's card
  carries a quiet line above its rows: "Today's fast" and the same pill as
  beside Maghrib — one tap marks it kept. After 00:00 the fast is
  yesterday's, so the line says "The fast of Wednesday, February 2", and a
  tap asks (as on any past day). The line goes at the moment chosen.
- Settings › Prayer times › Ramadan › "Today's fast check stays until":
  **Isha** (the line never appears — how it was), **Islamic midnight**
  (halfway from Maghrib to the next Fajr, as the app's own night times),
  **00:00** (the default), **Fajr**.
- The same in the Minimal layout's times sheet.
- Never for a day the check would not have on its own card: not a
  settled Ramadan day, the pending day, (later) an excused day.

**Files.** `ramadan/fastCheck.ts` (`carriedFast`, `FastCheckUntil`,
`coerceFastCheckUntil`), `screens/home/useFastCheck.tsx` (`carriedFor`, one
pill builder for both places), `screens/home/CarriedFastLine.tsx` (new),
`TodayCard.tsx` (full page and the sheet's rows),
`TodayTimesSheet.tsx` (`CARRIED_FAST_KEY`), `RamadanDatesCard.tsx` (the
row and its sheet), settings `ramadanFastCheckUntil` (default `'civil'`),
2 strings in 13 locales (the choices reuse the prayer names and "00:00").

**Tests added.** `fastCheck.test.tsx` (8): the default and coercion;
"Isha" carries nothing; nothing before Isha; 00:00 from Isha to midnight
with one tap; Islamic midnight at the midpoint; Fajr past midnight, asking;
never for a day outside Ramadan; both layouts draw it. `syncCompleteness`:
the sheet's row key recorded as not a store.

**Commands run.** `npm run preflight`: green — 772 suites, 11,190 tests.

**Checked on a device.** `Mihrab_Shots_37`, zone America/Los_Angeles,
Ramadan 1449 (from 30 Jan 2028): 2 Feb 19:30, after Isha — tomorrow's card
with "Today's fast [Fast]"; one tap → "Fasted", the Fasting page agrees.
3 Feb 00:30 with 00:00 — no line. Setting → Fajr (the sheet of four):
3 Feb 00:32 — "The fast of Wednesday, February 2 · Fasted" above the 3rd's
rows, Maghrib keeping its own check for the 3rd. The same in Minimal's
times sheet. Put back: 00:00, Full layout, System theme, Painted band,
clock and zone. Screenshots in `~/Downloads/mihrab-ramadan-review/fast-until/`.

**Not verified.** Islamic midnight on a device (by test); Arabic for the
line; iOS.

**Strings needing native review.** `settings.ramadanFastCheckUntil`,
`settings.ramadanFastCheckUntilHelp` in the twelve languages other than
English.

## After T10 — the open decisions, as suggested (2026-12-01)

The maintainer took every suggestion.

1. **The end questions in the shade.** The first (Maghrib + 60) now times
   out after two hours, exactly when the second arrives, so the shade
   holds the question once (`ramadanAlerts.ts`, `timeoutAfter`).
2. **The evening after "Not announced yet".** When the first day in force
   is our placeholder rather than the calendar's, the sheet says "Ramadan
   was not announced yesterday evening. Has it been announced now?"
   (`useRamadanQuestion.tsx`). New string `ramadan.askStartAgainBody`.
3. **The pending day's date.** `formatHijriLabel` — the one source of the
   date line on Today, the Log, the widget, the Live Activity and
   Settings — names the day after the 29th both ways while the app is
   asking: "30 Ramadan 1453 or 1 Shawwal 1453" (`undecidedLastDay` in
   the core). Once answered, once the question is over, or with the
   questions off, one date again. New string `ramadan.pendingDate`.
4. **Settings' first-day choices** now run from a day before the
   calendar's to two after — what two "not yet" answers can reach — so
   the date in force is always one of them.
5. **The grid**: a day not fasted is a small muted dot under the number,
   on a plain cell; the line through the number and the grey cell are
   gone.
6. **"No prayers owed"** for the Log's zero state (and its screen-reader
   label), in all 13 languages — the existing two keys re-worded, no new
   key.
7. 747 kept on the hadith link; 8. the smaller ones left as they are —
   no change.

**Tests added.** `ramadanDecisions.test.ts` (5): the pending day named
both ways; one date once answered either way; the calendar's date once
the question is over or the questions are off; other days untouched; the
evening after "not yet" worded for it. `ramadanAlerts` (the first end
question times out at the second, the second does not);
`ramadanEdgeQuestions` (the four start choices); `practiceStatsRow` ("No
prayers owed").

**Commands run.** `npm run preflight`: green — 773 suites, 11,196 tests.

**Checked on a device.** The grid dot under a round "6" (1447, marked and
then unmarked again: the debug app's record is as it was); "No prayers
owed" on the Log; the pending day of 1453 (13 Jan 2032, unanswered):
"30 Ramadan 1453 or 1 Shawwal 1453" over the question row. Clock and zone
put back. Screenshots in `~/Downloads/mihrab-ramadan-review/decisions/`.
Not on a device: the timed-out first question, the new evening sentence,
the four settings choices (by test).

**Strings needing native review.** `ramadan.askStartAgainBody`,
`ramadan.pendingDate`, and the reworded `stats.nothingOwed` /
`stats.nothingOwedA11y`, in the twelve languages other than English.

## T10a — Published announcements (2026-12-01)

**What changed for the user.** Settings › Prayer times › Ramadan has
"Follow the announcement of": Automatic (default), Saudi Arabia, Morocco,
Algeria, Indonesia, or "None, ask me". Automatic follows the country the
location is in where the app knows its announcement (Morocco, Algeria,
Indonesia) and nobody elsewhere. Once the followed authority's
announcement is in the published file, the question is not asked:
Today's row says "Morocco announced that Ramadan begins on Tuesday,
January 16." with Change, Settings shows the date "· announced by
Morocco", and every date in the app follows it. A question notice
delivered after the announcement says it instead of asking. The user's
own confirmed answer always wins.

**Files.** New: `src/hijri/authorities.ts`, `announcementsFile.ts`,
`effectiveMonthStarts.ts`, `announcements.ts`,
`src/ramadan/announcedSentence.ts`, `data/hijri/v1/announcements.json`
(empty), `tools/hijri-calendars/announce.ts`, `announcementReminder.ts`.
Changed: `hijri/calendar.ts` (own rows, file, authority, merge),
`ramadan/ramadanSettings.ts` (`ramadanRows`), the eight screens that pass
`rows:` and `notifications/ramadanAlerts.ts` (merged rows; D18 handler),
`adhanSafetyControls.ts` (dispatch), `settings/types.ts` + `storage.ts`
(`hijriAnnouncementAuthority: 'auto'`), `PrayerSettingsContext.tsx`,
`republishWidgetPayload.ts`, `AppNavigationRoot.tsx` (cache + 3-hour
fetch), `HomeScreen.tsx` (notice print includes the announcements),
`useRamadanQuestion.tsx`, `RamadanQuestionRow.tsx`,
`RamadanDatesCard.tsx`, `config/datasets.ts`, the workflow, 13 locales,
ARCHITECTURE, CHANGELOG, the tools README, the plan.

**Tests added.** `__tests__/hijriAnnouncements.test.ts` — each way an
entry is dropped with its neighbours kept, duplicates, the year window,
another schema; rows per authority, Indonesia from `mabims`; Automatic in
Rabat, Algiers, Jakarta, Stockholm, London, Riyadh, no location, (0, 0);
the checked-in files (source, https, listed authority, within two days of
the arithmetic calendar, `mabims` Ramadan/Shawwal too).
`__tests__/ramadanAnnounced.test.ts` (three zones) — D16's order; an
announced start takes the start question away and moves Hijri dates; no
authority or another authority's entry is not followed; an announced
Shawwal gives no pending day, the Eid screen, and no question notice
planned (with the counter-case that one is planned without it); the
user's answer a day off wins; three days off is refused and the question
stays; a withdrawn entry puts the question back; Indonesia via
`setHijriOverrides`; `ramadanRows`; a change of authority wakes the
listeners; `announcementCheckDue` in and out of the window, never checked,
clock set back. `syncCompleteness`: the two cache keys STAY.

**Commands run and their result.** `npm run preflight` green at the end
(775 suites, 11,257 tests; one failing run before that: two new cache
keys without a sync decision, and a render-time read in Settings that the
React Compiler check caught — both fixed). The tools on
copies of the data files: `announce.ts` wrote both files, refused a date
five days off; `announcementReminder.ts` gave three issues on 2027-02-04,
none on 2027-02-01, Saudi Arabia and Algeria (not Morocco, whose Ramadan
was recorded) on 2027-03-07. The workflow YAML parses.

**Checked on a device.** `Mihrab_Shots_37`, debug build, the URL pointed
at a file served from the Mac through `adb reverse` (reverted; not in the
commit). Ramadan 1450, location Mendocino, emulator on Pacific time for
the test. Settings: Automatic with no country (California), the sheet,
Morocco picked. **D18:** with the app in the background and Morocco's
start published, the 17:44 start notice was delivered as "Ramadan ·
Morocco announced that Ramadan begins on Tuesday, January 16."; tapping it
opened Today with the sheet. Today's row with Change; the sheet (after
the fix below) titled with the announcement, without "Not announced yet".
**While open:** 29 Ramadan after Maghrib, the end question up and a fetch
the moment it appeared; Morocco's Eid published; 16 minutes on, within a
minute the row read "Morocco announced Eid al-Fitr on Wednesday, February
14." Settings: both dates "· announced by Morocco". Switching Morocco →
Automatic and back. Put back: Automatic, the URL, Stockholm zone,
automatic time (`adb shell date` 13:24 CET 2026-12-01). Screenshots in
`~/Downloads/mihrab-ramadan-review/T10a/`.

Found and fixed on the device: (1) the Change sheet first said "Has
Ramadan been announced? The calendar puts…", wrong once an announcement
stands — now it states the announcement (new string
`ramadan.announcedAskBody`); (2) Automatic after Morocco read "Automatic
(Morocco)" in California when no row moved — the layer now wakes its
listeners on any change of authority (test added).

**Not verified.** Automatic in a real location in Morocco, Algeria or
Indonesia on a device (by test, `countryAt`); Indonesia through
`overrides.json` on a device; the 3-hour fetch at launch beyond the first;
Minimal layout's sheet-only path with an announcement; Arabic and RTL on
the new row and sheet; iOS (no delivery event in the background there, so
D18 does nothing and the question notice is delivered as before); web and
desktop. The workflow has not run on GitHub.

**Differences from the plan and why.** Written into §4.10 as "As built":
the merge lives in `calendar.ts` because the rows reach the core two ways;
Automatic cannot resolve Saudi Arabia; five years back are kept; no
conditional request; the Change sheet's wording; the reminder is its own
script in the same workflow.

**For the maintainer to decide.**
1. Saudi Arabia under Automatic needs its outline in
   `utils/data/countryShapes.json`, which `countryAt` uses to route prayer
   sources — add it, or keep Saudi Arabia by hand?
2. The file is empty. Past years (1443–1447) for the three authorities
   would make the fasting grid's past Ramadans follow them for people who
   never answered; each needs a source and link.
3. D18 replaces the question notice in place. If you would rather the
   question always be asked in the shade, `ANNOUNCED_NOTICE = false`.

**Strings needing native review.** `hijri.authority.{sa,ma,dz,id}`,
`ramadan.announcedStart`, `ramadan.announcedEid`, `ramadan.announcedChange`,
`ramadan.announcedAskBody`, `settings.announcementAuthority`,
`settings.announcementAuthorityHelp`, `settings.announcementAuto`,
`settings.announcementAutoWith`, `settings.announcementNone`,
`settings.ramadanDateAnnounced` — in the twelve languages other than
English. The two announcement sentences state a date for a religious day:
Arabic and Urdu are phrased "إعلان {{name}}: …" / "{{name}} کا اعلان: …"
to avoid the verb's gender with country names; Turkish as "{{name}}
duyurdu: …" to avoid inflecting the date.

## T11 — Excused periods: the store (2026-12-01)

**What changed for the user.** Nothing visible yet: the store, its sync
and its reset path, with no UI and no reader changes (T12–T13).

**Files.** New: `src/excused/excused.ts` (pure: slots, `covers`,
`isExcused`, `isOn`, `openPeriods`, `turnOn`, `turnOff`, `editPeriod`,
`removePeriod`, `setExcusedPrefs`, `coerceExcused`, `mergeExcused`),
`src/excused/excusedStore.ts` (the one writer). Changed:
`practice/practiceStore.ts` (`EXCUSED_KEY`, `PracticeData.excused`, read
strictly with the rest, `usePracticeHistory().excused`),
`sync/snapshot.ts` (`SnapshotData.excused`, built with prayers unless
`thisDeviceOnly`, read through `coerceExcused`), `sync/snapshotStore.ts`
(read and write with prayers), `sync/merge.ts`, `sync/recordChanged.ts`
(a write wakes sync), `settings/storage.ts` (reset removes the key),
`docs/sync-conflict-rules.md`, ARCHITECTURE, the plan.

**Tests added.** `__tests__/excused.test.ts` (two zones) — slot order
across midnight, month and year ends; both ends of a closed period and an
open one; a removed period; a logged entry inside a period is not excused
and a cleared one does not count; on twice; `turnOff` closes two open
periods; off at the start removes; edits refused when they cover nothing;
removals; preferences as one; bad blobs; one per id.
`__tests__/excusedSync.test.ts` — the merge commutative, idempotent and
associative over three devices; lands on each device's latest; a tie keeps
the removal; a peer's `thisDeviceOnly` never taken; in a snapshot: with
prayers only, absent with `thisDeviceOnly`, read back, merged only with
prayers accepted, not merged into a this-device-only store, a snapshot
from before this field leaves local periods alone, an old reader does not
throw. `__tests__/excusedNeverInCrashReport.test.ts` — no import either
way between `src/crash` and `src/excused`, no crash context or trail line
built from it, no excused field in the settings blob. Added cases:
`syncRemovalsTravel` (a removed period, both ways, through the stored blob,
forgotten after 90 days), `recordChanged` (a write syncs),
`syncCompleteness` (the key travels; nine stores). Two existing fixtures
gained `excused: EMPTY_EXCUSED` (a required field; nothing loosened).

**Commands run and their result.** `npm run preflight` green: 778 suites,
11,314 tests.

**Checked on a device.** `Mihrab_Shots_37`, debug build: Today and the Log
load and show their history with the new key never written (the strict
read of an absent key). Screenshot in
`~/Downloads/mihrab-ramadan-review/T11/`.

**Not verified.** A real sync round between two devices carrying a
period (by test); an exported file with and without `thisDeviceOnly` on a
device; reset on a device; iOS, web, desktop.

**Differences from the plan and why.** `thisDeviceOnly` keeps the store
out of sync both ways and is never taken from a peer (written into §4.6);
an open period switched off at or before its own start is removed;
`usePracticeHistory` also returns `excused` for T12.

**For the maintainer to decide.** Reset still leaves the dhikr, sunnah
and hadith stores behind (it removes journal, fasting, location and now
excused) — older than this work; say if it should clear them too.

**Strings needing native review.** None.

## T12 — Excused, in every reader (2026-12-01)

**What changed for the user.** Nothing until a period exists (T13 adds the
switch). With one: the on-time streak and the best streak skip a fully
excused day and count a partly excused day that was otherwise on time;
the Log's graph draws an excused prayer as its own neutral mark (the pale
cell with a dot) and no longer counts it as unaccounted; the key names
the mark once the feature is on; Today's "N of 5 prayers logged" counts
out of the prayers that were owed; the end-of-day prompt is not sent for
a day whose unlogged prayers are all excused, and its "log all" leaves
excused prayers empty; "Mark all on time", "Fill in earlier days" and
"Fill the past three months" skip them; a Mālikī second-time alert for an
excused prayer is not scheduled; the check on Today draws an excused
prayer as a dashed ring with a dot, and a tap still logs it. The owed
list and adhan alerts are unchanged.

**Files.** `excused/excused.ts` (`ExcusedFn`, `NEVER_EXCUSED`,
`excusedFn`), `excused/excusedStore.ts` (`storedExcusedFn`),
`journal/journal.ts` (`ExcusedPredicate`, `NO_EXCUSED`, `streakKind`
replacing `isPerfect`; both streaks and `scoreByDay` take the predicate),
`practice/stripRecord.ts` + `PracticeStrip.tsx` (the mark, the key),
`practice/practiceStore.ts` (`usePracticeToday().excused`),
`screens/home/TodaySummary.tsx`, `notifications/endOfDayLog.ts`,
`journal/backfill.ts`, `journal/fillMonths.ts`, `journal/loggedPrayers.ts`
(`answeredByDate`), `notifications/prayerNotifications.ts` (the two reads
of the answered set, nothing else), `journal/quickLog.ts` (`excusedOn`),
`screens/home/TodayCard.tsx`, `PrayerRow.tsx`, `TodayTimesSheet.tsx`,
`LogCheck.tsx`, `screens/LogScreen.tsx`, `screens/log/LogOptionsSheet.tsx`,
`widget/collectWidgetExtras.ts` (the widget's streaks),
`notifications/prayerLogAction.ts` (the end-of-day retire after a
notification log), 13 locales (2 keys).

**Tests added.** `__tests__/excusedReaders.test.ts` (two zones; the alert
case in the runner's zone, as its own suite does): with no periods every
changed function equals its old call on a mixed journal; a streak across
seven fully excused days is 6, not 3, current and best; a partly excused
perfect day; a late prayer inside a period still breaks; a fully excused
today; the score's `excused`; the strip's marks and `unaccounted`; the
owed list unchanged; the end-of-day "fully logged" and "log all"; both
fills (a fully excused day is not a day to fill); "mark all on time"
(source); the alert dropped through the real builder, and the scheduler's
two call sites (source); the check and "N of 5" (source).
`__tests__/excusedJournalUntouched.test.ts`: on, edit, off and remove
leave the stored journal byte-identical and write only the excused key;
"log all" from the notification fills only Fajr when Dhuhr onward is
excused, and all five with nothing excused.

Three source-reading tests matched the exact old text and now match the
new lines (`redesignPhase1`: the fraction is out of `total`;
`quickLog.test`: the end-of-day call passes the predicate;
`heroSkyEdgeCases`: `<StripLegend showExcused={showExcusedKey} />`) —
each asserts the same thing, now in its new form.

**Commands run and their result.** `npm run preflight` green: 780 suites,
11,351 tests (and again after the device fix below).

**Checked on a device.** `Mihrab_Shots_37`, with two periods seeded by a
temporary development-only line (not committed; the store emptied after):
the strip's dots on two fully excused days and on today's last three
prayers; Today's dashed checks. Found and fixed: after the period was
switched off the rings stayed dashed — Android keeps a dashed border when
the style is removed — so the base ring now states `borderStyle: 'solid'`;
checked solid again after on → off. Screenshots in
`~/Downloads/mihrab-ramadan-review/T12/`.

**Not verified.** The end-of-day prompt and the second-time alerts with a
period on a device (by test); the widget's streak with a period; the
Log's day rows still read "Not yet — its time has not come" for an
excused prayer (not in the §4.6 table — see below); iOS, web, desktop.

**Differences from the plan and why.** The predicate takes only "inside
a period"; each reader checks its own journal entry first, so "logged
wins" is applied once, where the entry is. The answered set is built in
`prayerNotifications.ts` from the two reads it already made plus the
periods (`answeredByDate`), not by a new reader, so the existing tests'
mocks still hold. The end-of-day "log all" from the notification reads
the periods strictly, like the journal.

**For the maintainer to decide.**
1. The Log's rows for an excused prayer: still the four chips and "Not
   yet…". Should they say "Excused" (T13 is the natural place)?
2. Turning a period on or off does not yet reschedule the end-of-day
   prompt or the second-time alerts (their resync prints do not include
   the periods). T13's switch should trigger a resync; noted there.

**Strings needing native review.** `log.excusedLegend`,
`journal.quickLogExcused` — twelve languages. German uses "Entfällt"
(lapses) rather than a word naming a person; Arabic معفاة and Urdu معاف
agree with "prayer" (صلاة), not with the person.

## T13 — Excused: the switch, the periods, the check-in (2026-12-01)

**What changed for the user.** "Excused days" is a switch in the Log's
options (⋯) and in Settings › Notifications › Log, off by default, with
one line of help that names no reason. While it is on:
- today's Log page has a row "Excused from now · Started earlier…"; once
  on, "Excused since Tuesday, December 1, Asr · End · Ended earlier…".
  "From now" and "End" use the current prayer (before today's Fajr,
  yesterday's Isha); without today's times they open the picker;
- the picker is a day and one of the five, refusing a prayer that has
  not come, an end at or before its start and a start at or after its
  end, and saying why;
- the options sheet adds "Keep on this device only", "Days before the
  check-in" (3, 7, 14, 30, never) and the periods — each opens Change the
  start / Change the end / Remove — and "Add a past period";
- the Log's rows say "Excused" beside the time of an excused prayer and
  drop the "on time" suggestion; the four buttons stay, so it can still
  be logged;
- one check-in notification at midday, `checkInDays` after the start:
  "A setting on your Log is still on. Tap to review.", opening the Log.
Switching the feature off hides all of it and keeps the periods, which
then count nowhere.

**Files.** New: `src/excused/excusedSlots.ts` (`currentSlot`,
`slotRefusal`, `checkInAt`, `addSlotDays`), `src/excused/useExcusedPrint.ts`,
`src/notifications/excusedCheckIn.ts`, `src/screens/log/ExcusedRow.tsx`,
`src/screens/log/ExcusedSlotPicker.tsx`. Changed: `excused/excused.ts`
(`addPeriod`, `excusedFnFor`), `excused/excusedStore.ts`
(`addExcusedPeriod`, `afterChange` → the check-in), `screens/LogScreen.tsx`,
`screens/log/LogOptionsSheet.tsx`, `screens/settings/LogRemindersGroup.tsx`,
`screens/HomeScreen.tsx` + `screens/home/writeTodayAlerts.ts` (the
periods in the end-of-day and alert prints), `notifications/notificationRoute.ts`
(`ROUTE_LOG`), `sync/snapshotStore.ts` (a sync round reschedules the
check-in), the T12 readers now through `excusedFnFor`, 13 locales
(30 keys), `__tests__/syncCompleteness.test.ts` (`exc-`).

**Tests added.** `__tests__/excusedCheckIn.test.ts`: the current prayer
(after Asr, at Dhuhr, after Isha, before Fajr across a month end, no
times); the picker's limits; the check-in's day and hour, never when off,
set to never, or nothing on; scheduled once with neutral text and the
Log's route, opened by the route; cancelled first every time; through
the store: scheduled on, moved when the start is edited, cancelled when
ended. `__tests__/excusedRow.test.tsx` (rendered): the row's two states
and their buttons, no reason or person named; the picker takes the
current prayer, refuses a future start and cannot save it, will not step
past today, refuses an end before the start and accepts the next day.
`excusedJournalUntouched.test.ts` now switches the feature on before
"log all" (off keeps the periods without applying them).

**Commands run and their result.** `npm run preflight` green: 782 suites,
11,372 tests (and again before the commit). On the way: a hooks lint
error (`pickLimit` memoised), the Russian term check (намаз, not
молитва, so "excused" is masculine — T12's two strings too), and the
source check on Today's print (the print line kept as it was; the
periods ride a field of their own).

**Checked on a device.** `Mihrab_Shots_37`: switched on in the options
at 14:46 → Asr onward excused, Fajr and Dhuhr untouched, three dots on
the graph; at 17:00 Maghrib logged by hand inside it — logged, its dot
gone; the next day at 14:00 "Ended earlier…" at Dhuhr → Fajr of the
second excused, Dhuhr not, the row back to "Excused from now"; Today
showed only Fajr's quiet check. Arabic: both states of the row, right to
left. Found and fixed: the row was not inset like the prayers below it;
the day and prayer were joined with a Latin comma in Arabic
(`excused.slot`, "،" in Arabic and Urdu, "，" in Chinese). Put back:
store emptied, feature off, English, automatic time, the Maghrib entry
cleared. Screenshots in `~/Downloads/mihrab-ramadan-review/T13/`.

**Not verified.** The check-in delivered on a device (by test); a
period arriving by sync; the end-of-day prompt and second-time alerts
rewritten on a device after a switch (by the print, not watched); the
streak through a whole excused stretch on a device (by test in T12);
Settings' copy of the switch on a device; iOS, web, desktop.

**Differences from the plan and why.**
- Switching the feature off keeps the periods and stops them counting
  anywhere (`excusedFnFor`): otherwise the graph would carry marks with
  no key, and someone who switched it off would still see prayers
  excused.
- The check-in rides the end-of-day prompt's channel: a channel of its
  own would put a name for this feature in the system's notification
  settings.
- The check-in days are 3, 7, 14, 30 or never, shown as bare numbers —
  no plural forms in twelve languages for one label.
- The Log's rows: "Excused" beside the time, no suggestion, buttons kept
  (the open question from T12, taken this way; see below).

**For the maintainer to decide.**
1. The Log's rows for an excused prayer — as built above, or hide the
   buttons behind "Excused" too?
2. The help line: "Mark days without prayer, so they count neither for
   nor against your record." — is that the wording you want?

**Strings needing native review.** All 30 `excused.*` keys in twelve
languages, and T12's `log.excusedLegend` / `journal.quickLogExcused`
(Russian changed to the masculine for намаз). Arabic uses معفاة (agreeing
with صلاة), no gendered address anywhere.

## T14 — The link: excused periods and Ramadan's fasts (2026-12-01)

**What changed for the user.** With "Excused days" on, a period that
touches a day of Ramadan (by the user's own month, confirmed starts and
announcements included):
- Today asks nothing about that day's fast. No "did you fast?" check
  and no carried-over check for a touched yesterday.
- That day's fast-log notice and Suhoor notice are not scheduled. The
  month questions, the odd-night and make-up notices are untouched.
- After a period is ended, added, or has its start or end changed, a
  sheet opens: "Add to fasts to make up?". It lists the touched Ramadan
  days. A day with no entry is ticked. A day that already has an entry is
  shown unticked and left alone unless ticked. A day the link already
  added is not listed. "Add" writes the ticked days as not fasted
  (`via: 'excused'`), so they join "Fasts to make up". "Not now" writes
  nothing.
- After any change, including Remove, the days the link added that no
  live period touches any more are cleared. Rows changed by hand are
  never cleared.

A day is touched when the period starts by Asr of that day (Maghrib
belongs to the next fast) and ends after its Fajr (ending at Fajr means
the fast was not excused).

**How.**
- `src/excused/excusedRamadan.ts` holds the pure rules:
  `touchesDay`, `fastExcusedFn`, `ramadanDaysToOffer`,
  `excusedRowsToClear` and `worthOffering`.
- `src/excused/excusedLink.ts` does the two writes, through `changeFasts`.
- `planRamadanAlerts` takes an `excused(date)` predicate beside
  `fastState`, rather than a faked state.
- `rescheduleRamadanAlerts` reads `storedFastExcusedFn()` itself, on the
  same gate as the fasts, so both callers (Today and `afterUpdate.ts`)
  get it without a change.
- Today's Ramadan print now carries the periods' print, so a change
  re-plans.
- `useFastCheck` uses the seam left in T8.
- The sheet is `src/screens/log/ExcusedFastsSheet.tsx`, opened from
  LogScreen after each change resolves.
- There are four new keys, `excused.fasts*`, in all 13 locales.

**Tests.** `__tests__/excusedTouchesRamadan.test.ts` covers the
following, in Stockholm and Jakarta:
- the touch rule at Asr and Maghrib starts and Fajr and Dhuhr ends;
- a removed period;
- five days, all ticked;
- entries left unticked, and rows already added not offered;
- a period outside Ramadan;
- across the first day (and a day fewer when the month is confirmed
  later);
- across the last day (not Eid);
- shortening clears only live `via: 'excused'` rows;
- removing clears;
- the fast check and both notices stand down;
- nothing stands down while the feature is off;
- no sheet of empty boxes.

Preflight green: 783 suites and 11,398 tests.

**Checked on a device.** `Mihrab_Shots_37`, with the clock at
2027-02-15 20:00 in Pacific time (the location's zone), on 8 Ramadan:
1. Added a past period, Feb 10 Dhuhr to Feb 15 Dhuhr. The sheet
   listed the 10th to the 15th, with the 10th, 11th and 15th ticked; the
   12th to 14th already had entries and were unticked. After "Add", the
   balance was 5.
2. Changed the end to Feb 13 Dhuhr. The balance went to 4: the 15th was
   cleared and is blank again, and the hand-entered 12th to 14th were
   kept.
3. That edit also re-opened the sheet with only the 12th and 13th, both
   unticked. That was noise, so it was fixed (`worthOffering`: the sheet
   opens only when a day would be added).
4. Changed the end to Feb 12 Dhuhr. No sheet opened, and the balance
   stayed 4.

Put back: automatic time, Europe/Stockholm. Screenshots are in
`~/Downloads/mihrab-ramadan-review/T14/`; `3-before-fix-…` shows the
empty sheet that is now gone. The emulator keeps the test period and the
feature switched on, because it is the review device.

**Not verified.**
- The notices skipped on a device; this is checked by test and by the
  print.
- A switch-off from the row reaching the sheet on a device. It is the
  same path as add and edit, but was not watched.
- A period arriving by sync. Its stale rows are cleared only at the next
  local change; see below.
- Arabic layout of the sheet.
- iOS, web and desktop.

**Differences from the plan and why.**
- `afterUpdate.ts` is not edited. `rescheduleRamadanAlerts` reads the
  periods itself when a caller passes none, the same way it already
  reads the fasts. Making each caller pass them would be two copies of
  one read.
- The sheet opens only when at least one day would be added. The plan
  says "the sheet at switch-off; the re-run on edit". Re-running it after
  every edit showed a sheet of empty boxes for days the user had logged.
- The sheet opens after adding a past period too, not only at
  switch-off: a past period is a switch-off that happened earlier.
- Clearing runs after the user's own changes, not after a sync. A synced
  shortening leaves the added rows until the next local change. They are
  still counted as owed, which is the conservative side.

**For the maintainer to decide.**
1. Should the sheet also open after a sync brings in a period that
   touches Ramadan? (Now it does not: no sheet ever opens without the
   user's own action.)
2. The T13 decisions are kept as built, per "do what you see is best":
   - the Log rows ("Excused" beside the time, buttons kept);
   - the help line;
   - off keeps the periods;
   - the check-in channel and its day choices.

**Strings needing native review.** `excused.fastsTitle`, `fastsBody`,
`fastsSkip`, `fastsAdd` in twelve languages. Arabic and Urdu use قضاء/قضا
for "to make up".

## T15 — Final pass (stop for review) (2026-12-01)

**1. Privacy policy.**
- New "Excused days (optional)" paragraph in English and the matching
  "Undantagna dagar (valfritt)" in Swedish, using the app's own labels.
- It says what is stored: when each period began and ended, by day and
  prayer, never a reason.
- Where it is kept: with the prayer log, encrypted the same way.
- When it leaves the device: only readable in a Mihrab sync or backup the
  user sets up, and not even then with "Keep on this device only".
- Never in a crash report.
- Off stops it counting; resetting the log deletes it.
- One honest addition. Android's own system backup carries the encrypted
  store as it is (`backup_rules.xml` includes the shared prefs), but the
  key never leaves the Keystore. The help line "not included in backups"
  is true of anything readable; the paragraph says it precisely.
- `build-site.js --check` and `build-copy.js --check` are both current, so
  the site and store copy needed no change. The announcements download
  (T10a) was already covered by the policy's existing line on
  `raw.githubusercontent.com/MihrabHQ/Mihrab`.

**2. Docs.**
- `ARCHITECTURE.md`, "Excused periods":
  - the reader table: what an excused prayer does in each of eight
    readers, with files;
  - "the journal wins";
  - the Ramadan link (touch rule, stand-down, sheet, clearing);
  - the switch and the check-in.
- `CHANGELOG.md`: the Excused bullet now says what happens in Ramadan, and
  no longer claims "nothing on Today beyond the quiet check" (the fast
  check now stands down too).

**3. Audits and the web builds.**
- `/locale-audit`: 157 key mismatches, the same as `main`. The only flag
  from this branch is `excused.periodRange` = `{{from}} – {{to}}`, which
  is the same in every language by design.
- `/tokens-audit`, `/icon-audit`: nothing from this branch. The
  `PracticeStrip` radii it lists are `main`'s, moved down by lines.
- `/a11y-scan`: four of ours, fixed: the two buttons of
  `ExcusedFastsSheet` and of `ExcusedSlotPicker` have labels now.
  `LogScreen.tsx:1388` is `main`'s (2026-08-19).
- `npx webpack --mode production --env web` and `npm run build`: both
  compile, with `main`'s four warnings. `desktop/node_modules` was linked
  from the main checkout for the run and the link removed.
- Driven in Electron (`page.clock` at 15 Feb 2027 20:00, Stockholm, fresh
  profile): Excused days on, a past period 10–15 Feb, the sheet with six
  ticked days, "Add", "Fasts to make up: 6", "Excused" on the Log's rows.

**4. Installs.**
- Built with `assembleFdroidBeta -PbetaIdSuffix=…`, so each is a package
  of its own, signed with the release key. The worktree had to borrow
  `keystore.properties` and the keystore by symlink, which have since
  been removed; the first try, debug-signed, was refused as an update.
- **Over `main`.** `main`'s build was onboarded in Stockholm, the past
  three months filled (91 days), today Fajr on time, Dhuhr late, Asr
  missed, and today's fast kept. The branch build was then installed
  over it (`adb install -r --user 0`).
  - The Log's header, all 91 days of the graph, "1 prayers owed", best
    streak 91 and "Fast kept" are identical (the dump diffed line for
    line).
  - "Excused days" is present and off.
  - No Ramadan row in December.
- **Fresh** (`.t15fresh`): onboarding and the Log; "Excused days" off; no
  errors from either package in logcat.
- **Found, older than this work:** `android:appComponentFactory=
  ".MihrabComponentFactory"` resolves against the applicationId. On every
  build with a suffix (`.debug`, `.beta`, these test builds) Android
  looks for `com.prayer_times.<suffix>.MihrabComponentFactory`, fails
  ("Unable to instantiate appComponentFactory", 34 times for the debug
  app in this emulator's log) and uses the default factory. So on the Play
  beta and in debug, notifee's download service is not replaced by
  `DownloadForegroundService`, and Android 15's foreground-service
  timeout is not handled there. Stable (`com.prayer_times`) is
  unaffected. The fix is the fully qualified name in the manifest; it is
  not this branch's, so it is left for you.

**5. Sync**, through the real merge and a shared folder. Each copy was
given a clock that moves on between launches; with a frozen clock every
snapshot carried the same time and was skipped as old, which is a test
artefact, not a bug.

The four things sent were:
- a confirmed Ramadan start: the start question answered on 7 Feb with
  "No, it begins tomorrow", so 15 Feb is 8 Ramadan, not the calendar's 9;
- an excused period, 10 Feb Dhuhr to 15 Feb Dhuhr;
- its six `missed` fasts (`via: 'excused'`);
- then the period's removal.

| Pair | Direction | Result |
|---|---|---|
| Desktop ↔ desktop (both the branch) | A → B | the start, the period and the 6 fasts arrive |
| | B removes → A | period gone on A, its 6 fasts cleared, the start kept |
| **Phone emulator (branch) ↔ desktop (branch)** | phone → desktop | all four arrive |
| | desktop removes → phone | phone: no period, nothing owed, 8 Ramadan kept |
| **Phone emulator (`main`) ↔ desktop (branch)** | desktop → `main` | merged, "Synced", no crash, nothing in logcat |
| | `main` logs Fajr → desktop | Fajr arrives; the desktop keeps the period, the 6 fasts and the start (the settings blob still has the row) |
| | desktop shortens the period afterwards | owed 6 → 4: the `via: 'excused'` marks survived `main`'s round trip |

The phone reached the folder through the system's folder picker
(`/sdcard/Documents/MihrabSync…/Mihrab`). The folder was carried to and
from the Mac's with `adb push`/`pull` between syncs; on real devices
Syncthing or a cloud folder does that. Pairing on the phone took both
routes: accepting a device that announced itself, and typing its code.

**Found in sync (for you to decide):**
- **The confirmed month starts travel only with the "Settings" category,
  which is off by default** (`defaultSyncSelection`). That was the plan's
  design (§4.1, `mergeSettings`). But someone who confirms Ramadan a day
  late on the phone gets a different fasting count on the tablet, and the
  Settings row's own description ("Appearance, calculation method,
  notifications and widgets") does not mention it. Every result above
  with "the start" had Settings switched on for both devices. Options:
  - carry `hijriUserMonthStarts` with the fasting category too;
  - mention it in the Settings row's description;
  - leave it.
- **`main` (v2.41.0) shows a not-fasted day as "Fast kept"** on the Log:
  its line checks only that a row exists (`dayFast ? statusKept`).
  - Its stats and graph count only `completed` rows, so they are right.
  - But "Unmark" there would delete the row, and the deletion would sync
    back and remove the "not fasted" mark on every device.
  - This applies to any "Not fasted" row the branch writes (T6/T7), not
    only the excused ones. It cannot be fixed in the old app. It is worth
    a line in the release notes, or a short wait before the first
    release that writes `missed` rows reaches people who also run an
    older build.
- The desktop's "Sync now" reported "Nothing new" on rounds where data did
  arrive, judging by what changed after. I did not look further, and
  this is not verified.

**Not verified.**
- iOS and the Mac, for everything in this branch.
- Two Android phones syncing directly.
- A backup file round-trip with "Keep on this device only" on (by test:
  `syncCompleteness`, T11).
- Arabic and Urdu layout of the new sheets on a device.
- The headless resync of the fast notices for an excused day (by test).

**Put back.**
- Emulator: automatic time, Europe/Stockholm, all test apps stopped.
- The test packages `com.prayer_times.t15` (`main` → branch),
  `.t15fresh` and `.t15main` stay installed, since nothing is
  uninstalled here; uninstall them when you like.
- The sync folders `/sdcard/Documents/MihrabSync`, `MihrabSync3` are
  still on the emulator.
- The debug app keeps the T14 period.
- Screenshots in `~/Downloads/mihrab-ramadan-review/T15/`.

**6. Open questions, all of them**, from every task. Answered ones are
left out (T12's two were settled in T13).
1. **T1:** the arithmetic calendar's yearly skip and repeat in
   Dhul-Hijjah, which is older than this work. Fix it, knowing it moves
   other arithmetic dates by a day in some years?
2. **T2:** the offline Umm al-Qura 120-minute Isha follows a confirmed
   Ramadan. Keep it, or read the calendar's own month?
3. **T3:** `mergeFasting` keys rows by `(date, type)` while a device keeps
   one row per date, so a changed type can leave two rows after a sync.
   Key by date, newest wins?
4. **T7:**
   - the Monday/Thursday line is gone until it has a sourced wording;
   - the not-fasted mark is a line through the number (hard to see on
     6, 8 and 9);
   - "Nothing owed ✓" sits above a fast balance.
5. **T8:**
   - `fasting.reminder.*` was never translated, so it is English in every
     language. Translate it?
   - The Monday/Thursday make-up count is the count when the reminders
     were written.
6. **T10a:**
   - Saudi Arabia under Automatic needs its outline in
     `countryShapes.json`;
   - past years for the announcements file;
   - `ANNOUNCED_NOTICE`, replacing the question notice in place.
7. **T11:** "Reset app data" leaves the dhikr, sunnah, Quran and hadith
   stores, which is older than this work.
8. **T13 and T14:**
   - the Log's rows for an excused prayer ("Excused" beside the time,
     buttons kept);
   - the help line's wording;
   - off keeps the periods;
   - the check-in channel and its days 3/7/14/30/never;
   - should the sheet open after a period arrives by sync (now: never)?
9. **T15:** the three sync findings above, and the `appComponentFactory`
   name.

**Strings for native review.** Every key this branch added: 137 in each of
the twelve languages besides English. Two English values changed:
`stats.nothingOwed` and `stats.nothingOwedA11y`. All were written by me,
none by a native speaker. Points to check:
- Arabic uses معفاة for "excused" (agreeing with صلاة).
- Russian uses намаз throughout the excused strings (a test holds this).
- Arabic and Urdu use قضاء/قضا for "to make up".
- No string names a reason or addresses a gender.

- `excused.*` (34): `addPast`, `changeEnd`, `changeStart`, `checkIn`, `checkInBody`, `checkInHelp`, `checkInNever`, `checkInTitle`, `dayEarlier`, `dayLater`, `end`, `endedEarlier`, `fastsAdd`, `fastsBody`, `fastsSkip`, `fastsTitle`, `fromNow`, `optIn`, `optInHelp`, `periodOpen`, `periodRange`, `pickEnd`, `pickEndHelp`, `pickStart`, `pickStartHelp`, `refuseAfterEnd`, `refuseBeforeStart`, `refuseFuture`, `remove`, `since`, `slot`, `startedEarlier`, `thisDeviceOnly`, `thisDeviceOnlyHelp`
- `fasting.*` (18): `balanceLine`, `balanceTitle`, `cellA11y`, `earlierYear`, `kindBody`, `kindQadha`, `kindTitle`, `kindVoluntary`, `laterYear`, `makeUpLine`, `ramadanYear`, `reminder.arafah`, `reminder.ashura`, `reminder.monday`, `reminder.sixOfShawwal`, `reminder.thursday`, `reminder.whiteDays`, `typeQadha`
- `hijri.*` (4): `authority.dz`, `authority.id`, `authority.ma`, `authority.sa`
- `journal.*` (1): `quickLogExcused`
- `log.*` (1): `excusedLegend`
- `ramadan.*` (42): `announcedAskBody`, `announcedChange`, `announcedEid`, `announcedStart`, `answerBeganToday`, `answerBeginsTomorrow`, `answerEidToday`, `answerEidTomorrow`, `answerNotYet`, `answerStartTodayEarly`, `answerStartTomorrow`, `answerThirtiethToday`, `answerThirtiethTomorrow`, `askEndEveBody`, `askEndPendingBody`, `askEndTitle`, `askStartAgainBody`, `askStartDayBody`, `askStartEveBody`, `askStartTitle`, `channelName`, `eidDaysFasted`, `eidTitle`, `fastAskDayBody`, `fastAskDayTitle`, `fastAskTodayBody`, `fastAskTodayTitle`, `fastCheck`, `fastCheckFasted`, `fastCheckNot`, `fastNotFasted`, `fastNotToday`, `notifAskBody`, `notifMakeUpTitle`, `notifSuhoorBody`, `notifSuhoorTitle`, `notifTitle`, `oddNight`, `pendingDate`, `rowAnswer`, `summaryLine`, `useCalendar`
- `settings.*` (37): `announcementAuthority`, `announcementAuthorityHelp`, `announcementAuto`, `announcementAutoWith`, `announcementNone`, `fastMakeUpReminder`, `fastMakeUpReminderHelp`, `imsakRule`, `imsakRuleHelp`, `imsakRule_atFajr`, `imsakRule_before`, `imsakRule_source`, `ramadanAlerts`, `ramadanAskNotify`, `ramadanAskNotifyHelp`, `ramadanBegins`, `ramadanConfirmEdges`, `ramadanConfirmEdgesHelp`, `ramadanDateAnnounced`, `ramadanDateCalendar`, `ramadanDateConfirmed`, `ramadanEidAfter`, `ramadanEidUndecided`, `ramadanFastCheckUntil`, `ramadanFastCheckUntilHelp`, `ramadanFastLogAlert`, `ramadanFastLogAlertHelp`, `ramadanOddNightAlert`, `ramadanOddNightAlertHelp`, `ramadanPickEid`, `ramadanPickStart`, `ramadanSection`, `ramadanSuhoorAlert`, `ramadanSuhoorAlertHelp`, `ramadanSuhoorLead`, `ramadanSuhoorLeadValue`, `ramadanUseCalendar`

**Stopped here for review.** T16 (the Log widget and the notification's "Log prayer", native) waits until you ask.

## T16 — The Log widget and the notification's "Log prayer" (2026-12-01)

### The proposal, as agreed

A first proposal (`b8b095e8`) stamped an `excused` flag on each of
today's prayers and drew them with a dot and a label. That was dropped for
two reasons:
- **It went stale at midnight.** A flag written when the app runs is
  stale once the widget rolls onto the next day by itself (`todayOf`,
  `logToday`). With a period still on, every prayer would be offered for
  logging again. This is the mistake `logWidgetDueness.test.ts` records
  for `due`.
- **It put the periods on the home screen and in plain storage.** The dot,
  the word and a grid letter would show the periods to anyone glancing at
  the phone. They would also write up to 210 days of them into the
  widget's unencrypted preferences, which Android's backup carries.

**What is built instead:** the widget is told *when* logging is paused,
never *why*, and decides for itself at draw time.

**The contract.** `Today` gains `pauses`, a list (default `[]`) of
`LogPause { from: Slot, to: Slot | null }`, where `Slot` is
`{ date, prayer }`, a day and one of the five. A pause covers a prayer
when `from ≤ (day, prayer) < to`, comparing the date and then the
prayer's place among the five (`compareSlots`). A null `to` means it is
still on. The rule is `logPaused` in each language, held to the same
answers by the new `pause` fixtures.

**What the writer sends:**
- only the live periods that reach today or later, with their start
  **clamped to today's Fajr**, so the real start never leaves the
  encrypted store;
- nothing at all while the feature is off. The list is then omitted and
  the payload is byte-identical to what it was.

**`loggable`** stays in the payload as before. Both renderers work the
count out themselves when there are pauses ("N of the five not paused,
or logged"), because a block rolled over by the widget copies yesterday's
`loggable`.

**How the widget draws it.** A paused prayer with nothing logged is drawn
exactly like one whose time has not come: the idle chip, no tap, and
skipped when naming the next prayer to log. There is no new visual, label
or string. A logged prayer inside a pause shows as logged (the journal
wins). The practice grid is untouched: it shows an empty cell, as it
does today.

**The alert's "Log prayer"** (JS only):
- **Android:** "Log prayer" and "Log with sunnah" are left off an excused
  prayer's alert. Snooze stays.
- **Snooze re-fire:** the copy that comes back asks the store again.
- **Full-screen alarm:** `fsLog` is left out, so its screen shows no Log
  button.
- **iOS:** an alert uses a second category without Log.
- **Unchanged, as you decided:** the adhan sounds and the pre-prayer
  reminder comes. Both mark the time; neither asks anything.

**Resync.** After a change, `excusedStore.afterChange` republishes the
widget payload and resyncs the prayer alerts, both lazily and quietly,
so a switch made on the Log (or arriving by sync) needs no visit to
Today.

**What this costs:**
- The widget does not say why a prayer is not offered; only the count
  hints at it.
- The widget's grid shows an empty cell where the app's graph shows a
  dot.
- A pause's day and prayer (from today on) sit in the widget's storage
  while a period is on.

### Built (2026-12-01)

**What changed for the user.** With "Excused days" on, a prayer inside a
period with nothing logged:
- **The Log widget (Android; iPhone and Mac):** it is drawn as one whose
  time has not come (the idle "·" chip), takes no tap, and is skipped
  when the card names the next prayer to log. The count reads "N of"
  the prayers left to log.
- **Across days:** this holds on the days the widget rolls onto by
  itself while the app is closed.
- **When logged anyway:** a prayer logged inside a period shows as
  logged.
- **The prayer alert:**
  - "Log prayer" and "Log with sunnah" are left off; Snooze stays.
  - The same holds for a snoozed alert that comes back, for the
    full-screen alarm's Log button, and for the copy `adhanMute` posts
    again after a mode change.
  - On iOS the alert uses a second category, `adhan_controls_nolog`.
- **Unchanged, as decided:** the adhan sounds and the reminder before a
  prayer still comes.
- **Without a visit to Today:** switching on, ending, editing or
  removing a period (on the Log, or by sync) rewrites the widget and
  the alerts.

**How.**
- **Contract:**
  - `Today.pauses` is a list of `LogPause { from: LogSlot, to: LogSlot? }`.
  - The rule is `logPaused` in `src/widget/logPause.ts`,
    `WidgetPayloadV1.swift` and `WidgetPayloadV1.kt`.
  - 15 `pause` fixtures hold all three to the same answers.
  - The whole-payload decode case and one `adapt` scenario carry
    pauses, so both native v2→v1 adapters are checked too.
- **Writer:**
  - `logPauses(store, today)` in `excused.ts`: live periods that reach
    today, starts clamped to today's Fajr, nothing while the feature is
    off.
  - `buildTodayBlock({ excused })` adds `pauses` only when there are
    some, so the block is byte-identical with the feature off.
  - `loggable` becomes 5 − paused.
- **Renderers:**
  - Android: `LogGlanceWidget` (`isPaused`, the count, the footer), and
    `GlanceSupport.todayOf`, whose rolled block keeps the pauses.
  - Android, `LogTap`: a tap that races the redraw records nothing;
    undoing a queued tap still works.
  - iOS: `LogTodayWidget` (`stateOf`, `loggableCount`, the rolled
    `logToday`) and the v1 `Today` struct.
- **Alerts:**
  - `prayerAlertActions(…, logOffered)` and
    `fullScreenAlarmData(…, logOffered)`.
  - `logOfferedFor(prayer, date)` in `excusedStore.ts`, used by the
    re-fire and `adhanMute`.
  - `syncPrayerNotifications` reads the predicate once per run.
- **Resync:** `excusedStore.afterChange` runs
  `republishWidgetPayload('practice')` and
  `resyncPrayerAlertsFromStorage()`, one run at a time, with at most one
  more for a burst of edits.

**Tests.**
- `__tests__/excusedWidget.test.ts`, 12 tests:
  - the pauses: off, clamped, ended, begun today, removed, order;
  - the block: byte-identical when off, the count, the journal winning,
    the renderer's rule agreeing with the block;
  - the buttons;
  - `logOfferedFor`;
  - the resync after a switch.
- `logWidgetDueness.test.ts`: source checks that both cards skip a
  paused prayer for taps, for "next" and in the count, and that the
  rolled block keeps the pauses. Two existing checks were updated to the
  new lines; they test the same thing.
- Two source checks in `fullScreenAlarm.test.ts` and `snoozeWindow.test.ts`
  now expect the extra argument.
- `scripts/contract-test-native.sh`: Swift 309 checks, Kotlin passed.
- Preflight green: 784 suites, 11,414 tests; the F-Droid release APK
  builds.
- The iOS widget extension builds for the simulator
  (`xcodebuild -target PrayerWidgetExtension`).

**Checked on a device.** `Mihrab_Shots_37`, debug build, zone
America/Los_Angeles (the location's), 15 Feb 2027:
1. At 16:00, "Excused from now" (Asr). The tall Log card showed Fajr and
   Dhuhr due, and Asr idle like Maghrib and Isha.
2. At 17:50, Maghrib's alert: one action, Snooze. The stable and beta
   apps installed beside it posted the same prayer with three actions,
   which was the control.
3. "End" from the Log, opened by link, so Today was never focused. The
   card redrew at once: Maghrib offered again, Asr still idle.
4. At 19:03, Isha's alert had Snooze, Log prayer and Log with sunnah.
5. On again at Isha, then the app force-stopped and the clock moved to
   Thursday 18 Feb. Only the Log card's receiver was woken. The stored
   payload was still Wednesday's, and the card drew Thursday's times
   with every prayer idle, Fajr included though its time had passed: the
   widget rolled the day by itself and kept the pause.
   - Before that, with the app alive (its Live Activity service keeps
     it), it had rewritten the day itself, with the start clamped to
     that day's Fajr and `loggable` 0.
6. Ended again at Fajr on Thursday. T14's sheet offered the 16th and 17th
   (not the 15th: the period began at Isha), and "Not now" was pressed.

Put back: automatic time, Europe/Stockholm. Screenshots are in
`~/Downloads/mihrab-ramadan-review/T16/`.

**Not verified.**
- **iOS at run time:** the widget and the second notification category
  on a simulator or phone. The worktree has no `pod install`, so the app
  cannot be run there. The Swift compiles, and its contract tests pass.
- **The full-screen alarm's screen** without its Log button on a device
  (checked by test: `fsLog` is absent).
- **The Mac widget:** it is the same Swift.

**Differences from the plan and why.**
- **Pauses instead of a per-prayer flag:** see "The proposal, as
  agreed" above.
- **Already posted alerts are not changed.** An alert already on screen
  keeps the buttons it was posted with. Maghrib's, posted inside the
  period, kept Snooze only after the period was ended at Maghrib.
  Changing posted alerts would mean rebuilding notifications, for a
  minute's overlap.
- **`LogTap` refuses a racing tap on Android only.** On iOS the intent
  is attached only to a chip drawn as due, and an intent cannot see the
  payload without reading it from disk. Left as is.

**Noticed, not changed.** The Log's graph gives *future* days inside an
open period the accessibility label "Excused" (the cells draw nothing).
That comes from T12's `buildStrip` and is worth a look when the graph is
next touched.

### Rechecked in code (2026-12-01)

The T14–T16 diffs were read again line by line.

**The code held. Checked:**
- the slot order is the same in all three `logPaused`, and
  `compareSlots` uses it too;
- `logPauses` respects the switch;
- the block is byte-identical with the feature off;
- the alert's excused date is the same day "Log prayer" writes to
  (`ymdLocal(e.at)`);
- a queued widget tap can still be undone inside a pause;
- a hand edit of a fast row drops `via`, so shortening never deletes it
  (`upsertFastEntry`);
- the background resync leaves nothing running after the tests that
  write the store (six suites run without `--silent`: no warnings).

**The docs T15 wrote were wrong after T16, and are fixed:**
- **The privacy policy (EN/SV)** said the periods are kept only encrypted
  with the log. While one is on, the widget's own storage now holds its
  pause (day and prayer, from today on, never why). That storage is not
  encrypted, and on Android `prayer_widget.xml` is in the system backup.
  The paragraph now says so, and says when the copy goes: from the app's
  first update of the widget after the day the period ends.
- **`CHANGELOG.md`** claimed nothing appears "on any widget, or in any
  other notification". It now says what the Log widget and the alert do.
- **`ARCHITECTURE.md`**: the reader table gains the Log widget and the
  prayer alert, plus a paragraph on what the widgets are told.
- **A comment** in `excused.ts` pointed `logPaused` at the wrong file.

**Noted, not changed.** `main`'s fast writer does not know `via` and
keeps it on a row it edits. A day changed by hand on an older build,
synced back, could then be cleared when the period is shortened on a
newer one. It is the same cross-version case as T15's "Fast kept"
finding, and it ends once every device runs this release.

### Checked on the maintainer's Pixel 10 Pro (2026-12-01)

**Setup.**
- Asked for by the maintainer. His Mihrab syncs with his Mac, and any
  record write starts a round, so a clock moved to 2027 would have pushed
  2027-stamped snapshots there. The test therefore ran in a separate app,
  "Mihrab test" (`com.prayer_times.t16`, the `github` beta build type,
  release-signed, no sync set up), installed for the main user only.
- The date was set by hand in Settings (a production phone refuses
  `adb shell date`) to Mon 15 Feb 2027, 9 Ramadan 1448, Stockholm.
- The test app's Log widget was placed on the home screen by the
  maintainer.

**What was seen.**
1. A past period, 10 Feb Dhuhr to 13 Feb Dhuhr: the sheet listed the
   10th to the 13th, all ticked. "Add" gave "Fasts to make up: 4".
2. "Excused from now" at 15:00: Today's fast check beside Maghrib went
   away (it showed "Fast" before). On the widget, Fajr and Dhuhr were due,
   and Asr (14:09, past) was idle.
3. Maghrib's alert, 16:46: one action, Snooze.
4. "End" from the Log, opened by link: the sheet offered the 15th, and
   "Add" gave 5. The widget showed Maghrib offered again, Asr still idle.
5. The past period's end moved back a day: no sheet, and the balance went
   back to 4.
6. Isha's alert, 18:41: Snooze, Log prayer, Log with sunnah. The first
   try came late: without exact-alarm permission the test app's alarm had
   a one-hour window, so the permission was granted to the test app and
   Isha run again.

**Put back.**
- Automatic time (on), Europe/Stockholm; screen-on-while-plugged off (0,
  as it was).
- His Mihrab was opened once at the real time, which put its alarms back
  on December's dates. That opening synced as normal.
- In `~/Documents/Mihrab` on the Mac every file is stamped 2026; the
  phone's last write is the one at 17:26 real time. Nothing reached the
  Mac during the test.
- Left for the maintainer: uninstall "Mihrab test", put his own Log
  widget back, and clear the silent "second time" notices his Mihrab
  posted for the skipped days.

Screenshots are in `~/Downloads/mihrab-ramadan-review/T16-phone/`.

## The excused controls move into the ⋯ menu (2026-12-01)

Asked for after the phone test: every excused button in the Log's ⋯ menu,
and the menu fixed — with the feature on it was taller than the phone and
could not scroll.

- The row on the Log page (`ExcusedRow`) is gone. The options sheet's
  excused group now holds it all: the switch; then either "Excused from
  now" and "Started earlier…", or "Excused since …" (opens the period),
  "End" and "Ended earlier…"; then the other periods, "Add a past period",
  "Keep on this device only" and the check-in days. Every action closes
  the sheet first. `slotLabel` moved to `src/screens/log/slotLabel.ts`.
- The sheet is capped at 88% of the screen (`ResponsiveModal bare
  maxHeightRatio`, as the changelog sheet does it): the title stays at the
  top, Close is pinned at the bottom above the safe area, and everything
  between scrolls.
- `__tests__/excusedRow.test.tsx` became `excusedOptions.test.tsx`: what
  shows off, on with none open and on with one open, that each action
  closes then acts, that the rows sit inside the scroll view, and that no
  reason is named.

Checked on the emulator (start from the menu, "Excused since …", End, back
to "Excused from now") and on the Pixel in "Mihrab test", rebuilt: the
sheet opens below the stats, scrolls to the legend, Close stays put.
Screenshots in `~/Downloads/mihrab-ramadan-review/menu/`.

## A second way in: the Excused chip on each prayer (2026-12-01)

Asked for: a button beside the sunnah and the note that brings up the
period setup. Chosen over one under the fast button because a prayer row
gives the period its start.

- `src/screens/log/ExcusedChip.tsx`, in the prayer's header before the
  sunnah chip. Only while the feature is on.
  - Outlined "+ Excused": opens the start picker on that prayer. Saving
    starts a period from it; if one is already open (so this prayer is
    before it), it is a past period and the end is asked next. Hidden on a
    prayer still to come that no period covers — the picker would refuse it.
  - Filled "Excused": the prayer is excused. It opens the period's sheet
    (change the start or end, remove). A logged prayer inside a period
    keeps the outline but still opens its period.
  - The filled chip replaces the plain "Excused" beside the time.
  - The "+" is there because five outlined "Excused" read as five excused
    prayers in the first screenshot. The word is the legend's; two new
    screen-reader labels (`excused.rowStart`, `excused.rowOpen`) in all 13.
- Checked on the emulator: "+ Excused" on Asr → picker on Asr → Save →
  Asr, Maghrib, Isha filled; tapping Asr's chip opened "Asr – now";
  Remove put all five back.

## Periods never overlap (2026-12-01)

Asked for: edge cases still work, periods never overlap, every scenario
right.

**Where overlap could get in before this.** Nothing checked it.
`turnOn`, `addPeriod` and `editPeriod` checked only that a period covers
something. The picker refused only the future and an end before its
start. So "Started earlier…" could go back over a past period, a past
period's end could run into the next one, an edit could stretch into a
neighbour, and the new row chip on a past prayer could start a period
running into a later one. Sync could also bring two overlapping periods
from two devices.

**Three layers now.**
1. The changes refuse it: `overlappingPeriod` in `turnOn`, `addPeriod`,
   `editPeriod`. Touching ends are allowed. A removed period blocks
   nothing.
2. The picker refuses it first and names the period ("That would overlap
   another period: …", `excused.refuseOverlap` in all 13), with Save
   disabled (`slotConflict`). Ending only shortens, so it is never
   refused. A past period's end opens on the next period's start when
   that is before now (`addEndInitial`). "Excused from now" goes to the
   picker when the current prayer is already covered. The row chip asks
   for a past period when any period comes after its prayer, so a period
   started there can never run into a later one.
3. Sync: the merge stays a plain join by id, so it stays commutative,
   idempotent and associative. `untangle` runs on every write
   (`changeExcused`), and `afterChange` asks for one write after a sync
   that brought an overlap. Each group keeps its earliest period (by
   start, then id), stretched over the group and still on if any member
   was; the rest are removed. What counts as excused is unchanged.

**Tests** (`__tests__/excusedNoOverlap.test.ts`, 27):
- every overlap shape: touching, one shared prayer at either end,
  containing, contained, identical, two still on;
- each change refused, and allowed where it only touches;
- `slotConflict` for each purpose;
- `untangle`: chains, nesting, equal starts in either order, removed
  periods left alone, a second pass is a no-op;
- the store writes nothing on a refused change and mends a synced
  overlap;
- properties:
  - 300 seeded random sequences of 40 changes never overlap;
  - 300 pairs of devices that diverged, merged both ways and mended never
    overlap, agree with each other, and excuse exactly what the merge
    did.

Plus a rendered picker test: the refusal names the period and Save is
disabled.

**On the emulator:** Asr → Isha made from Asr's chip; then Fajr's chip →
start Fajr → the end opened on Asr; Maghrib refused with "That would
overlap another period: Tuesday, December 1, Asr – Tuesday, December 1,
Isha.", Save greyed out. Removed afterwards.

Found while testing: the emulator still holds three periods from
February 2027, made when its clock was moved. With a period after today,
starting one today rightly asks for its end. The same happens to anyone
whose other device had its clock ahead.

## Prayer, fast, or both — asked in Ramadan (2026-12-01)

Asked for: the excuse exempts prayer all year outside Ramadan; in Ramadan
it asks whether it is for prayer, fasting or both, since some excuses
cover one and not the other.

**Model.** `ExcusedPeriod.scope?: 'both' | 'prayer' | 'fast'`. Absent
means not asked, and counts as both, as every period did before. Kept
through a read; any other value is dropped. It travels with the period
(the newer wins). Never a reason.

**Readers.**
- Prayer side (`excusesPrayer`): `excusedFn`, `isExcused`, `logPauses`.
  That is everything prayer-side: streak, graph, "N of 5", fill buttons,
  end-of-day prompt, the Log widget, "Log prayer" on alerts. A
  fasting-only period leaves its prayers owed.
- Fast side (`excusesFast`): `fastExcusedFn`, `ramadanDaysToOffer`,
  `excusedRowsToClear`. That is Today's fast check, the fast and Suhoor
  notices, the fasts to make up. A prayer-only period leaves the fasts
  asked about. Switching a period to prayer-only clears the make-up rows
  it added.
- `excusedPrint` includes the answer, so the alerts are re-planned when it
  changes.

**When it asks.** `needsScope`: live, not asked, and a prayer of it falls
on a Ramadan day by the user's own month (`periodInRamadan`; a period
ending at Fajr ended the night before). On the Log, while it is in front
and nothing else is open or being written:
- right after a change: the offer of fasts to make up waits for the
  answer;
- a period that ran into Ramadan: the next time the Log is looked at.
Cancel counts as both and is not asked again this session. The period's
sheet has "Excuses: …" to change it, only for periods that reach Ramadan.
The ⋯ menu shows each answered period's answer under its dates. Six
strings in all 13 (Russian uses намаз, as `ruPlurals` requires).

**Overlap.** Still global: two periods never share a prayer, whatever
their answers. `untangle` (sync only) now cuts a mixed group at every
start and end, gives each piece what the group excused there, and joins
like neighbours, so neither the prayer side nor the fast side changes.

**Two races found on the emulator and fixed.**
- The question came back for the period just answered: clearing the
  sheet let the check run before the answer was written. Periods are now
  marked handled before the sheet closes.
- The fasts offer opened over the next question. The question now waits
  while a change is being written and offered (`excusedBusy`).

**Tests.**
- `excusedScope.test.ts` (27): the record; each reader by answer;
  feature off; when it is due (before and after Ramadan begins, the Fajr
  edge, Eid's eve, removed); mending mixed overlaps exactly; 400 random
  mixed groups (no overlap left, both sides unchanged, the same in any
  order).
- `excusedOptions`: the menu shows answers; source checks for the order
  (ask before offer, handled before close, busy wait).

**Emulator** (the February 2027 periods lie in Ramadan 1448): the Log
asked about each in turn, once each. Answering "Prayer and fasting" for
Feb 15 Isha – Feb 18 Fajr offered the 16th and 17th. Changing Feb 10–12
from "Prayer only" to "Fasting only" in its sheet offered its fasts. The
menu showed all three answers. Nothing was added (Not now).

## Jamʿ — Asr with Dhuhr, Isha with Maghrib (2026-12-01)

Asked for: in travel, illness and the like, Dhuhr and Asr may be prayed
together in Dhuhr's time, and Maghrib and Isha in Maghrib's. A "+" with
جمع by Asr's and Isha's time on the Log for 10 s, and on Today a greyed
"+" that ticks Isha (and Asr).

**Rule (`journal/jam.ts`).** `jamOfferAfter` offers the partner when:
- the first prayer was logged as prayed (on time, or late inside the
  Mālikī second window; not missed, made up or cleared);
- it was today, inside its own window;
- the partner is not logged and not excused.
The app does not judge whether combining is allowed. Only the early
combining needs this: in the late one both prayers already fall in a
time where they can be logged.

**Pieces.**
- `useJamOffer`: the 10 s (`JAM_OFFER_MS`), restarted by a new offer,
  cleared by taking it or un-logging the first prayer, no timer left on
  unmount.
- `JamButton`: "+ Jamʿ", muted ink and hairline, with a spoken label.
  The word is جمع in Arabic and Urdu and the usual form elsewhere (Jamʿ,
  Jamak, Cem, Джам, 并礼, জমা, जमा).
- Log: beside the partner's time. One tap writes `on-time`; the four
  chips then appear, so it can be undone.
- Today: beside the partner's name, in both layouts (card and times
  sheet). Also offered after the second-window answer sheet.

**Knock-on fixes.**
- `LogCheck` drew a prayer logged before its time at the "not yet"
  whisper. It now draws it as logged and pressable (to un-log).
- On the Log, a prayer logged early has its sunnah open, and Isha's Witr
  and Qiyam too.

**Tests** (`__tests__/jam.test.tsx`, 15): every condition of the rule;
the 10 s exactly (fake timers), replacement, clearing, no leaked timer;
the button's text, label, greyed ink, the word in all 13; the early-logged
check; the wiring on both screens. `quickLog.test` updated for the
check's new accessibility state.

**Emulator.** The app's place is Mendocino, so the emulator was moved to
Los Angeles time, 17:10 (between Maghrib 16:50 and Isha 18:09), then put
back (Europe/Stockholm, automatic time; matches the Mac).
- Today: ticking Maghrib showed "+ Jamʿ" by Isha; tapping it ticked Isha
  at full ink.
- Log: marking Maghrib on time showed "+ Jamʿ" by Isha's time (TalkBack
  reaches it: "Combine Isha with Maghrib (jamʿ): log Isha as prayed on
  time"); tapping it logged Isha on time and opened its sunnah and Witr;
  left alone, it was gone after 10 s.
- The trailing ʿ was clipped on Android; a hair space after it fixed
  that.

## Ending a period from a later prayer's chip (2026-12-01)

Reported: start a period on a prayer with no end, tap a later prayer the
same day or later, and there is no way to make it the end — a real use.
Every later prayer is inside an open period, so its chip opened the
period's sheet, which had "Change the start" and "Remove" and, for a
period still on, no end at all.

- The chip now opens the sheet with the prayer it was tapped on
  (`editingPeriod: { id, at }`; the ⋯ menu's rows pass `at: null`).
- `endChoicesAt(period, at, current)` (excusedSlots.ts) gives two ends,
  because a period's end is the first prayer NOT excused:
  - "End after X": X was the last excused, so `to` is the prayer after X.
    Only once that prayer has come, and not when the period already ends
    there.
  - "End before X": X is the first to log, so `to` is X. Not at the
    period's first prayer (it would cover nothing), not at a prayer still
    to come.
  Only ever a shorter period, so no overlap can come of it. A line in the
  sheet says what each means. An open period is ended as "End" ends it,
  then its Ramadan fasts are offered; a closed one is edited.
- Four strings in all 13.
- Tests: the same day, a later day, the first prayer, the current one, one
  to come, one not covered, a closed period, and every offered end being
  a valid edit; plus the wiring.
- Emulator: removed the three February 2027 test periods (a period still
  on would run into them). "+ Excused" on Dhuhr, saved, still on. Tapped
  Maghrib's chip: "End after Maghrib" / "End before Maghrib" with the two
  lines. "End after Maghrib" made it Dhuhr – Isha, so Isha is free again.
  Removed afterwards.

## Pause prayer alerts while excused (2026-12-01)

Asked for: a toggle in the ⋯ menu to pause notifications during an excused
period.

- `ExcusedStore.pauseAlerts`. Off by default, because the earlier decision
  stands: an excused prayer's adhan and reminder still come. It travels
  with `enabled` and `checkInDays` (`prefsAt`), and a store written before
  it reads as off.
- `alertsPausedFn`: the prayer side only (`excusedFnFor`), so a
  fasting-only period pauses nothing; nothing while the pause or the
  feature is off. `storedAlertsPausedFn` reads it leniently the safe way:
  an unreadable store pauses nothing.
- `prayerNotifications.ts` drops paused prayers from `audibleEvents`
  before the reminders are built from them, so both go. Only the five
  prayers: Sunrise and the night times stay. The early return that keeps
  existing alarms when the data has nothing ahead now skips when anything
  was paused (`pausedSome`). Otherwise a period covering every day ahead
  would have left the old alarms ringing.
- The second-time alerts already skipped excused prayers. The fast and
  Suhoor notices follow the fast answer, as before.
- `excusedPrint` includes it, so Today re-plans; `afterChange` writes the
  alerts again after the switch.
- The switch is in the menu's excused group above "Keep on this device
  only". Two strings in all 13.
- Tests: `excusedPauseAlerts.test.ts` (default, reading, sync, print, what
  it pauses by scope and feature state, the scheduler's order and the
  early return, the lenient read) and the menu row.
- Emulator, with a period on from Dec 1 Isha (every prayer ahead
  excused): 84 of the app's alarms pending → pause on: 35 → off: 86. The
  test period was ended afterwards (it covered nothing, so it is removed).

## The month walked on a device, and what it found (2026-12-02)

Asked for: every stage of Ramadan 1448 on the emulator — the day before,
days 1, 5, 15, the last ten one by one, both endings (Eid on the 30th and
on the 31st civil day), Eid's three days and the day after. Run in "Mihrab
test" (`com.prayer_times.t16`), Stockholm, the clock moved day by day and
put back. Screenshots: `~/Downloads/mihrab-ramadan-review/walk/`.

**Worked as planned:** the start question from Maghrib on the eve; the
Fast chip and Iftar/Suhoor card; the odd-night line on Today on the
evenings of the 20th–28th; the end question; the Eid screen once, with the
days fasted (13, and 14 with a 30th); the Log's summary card.

**Found and fixed.**
1. *A sunnah fast recommended on Eid* (main too, `3cd0731a`): Eid al-Fitr
   fell on a Monday. `isNoFastDay` (1 Shawwal, 10–13 Dhul-Hijjah) is asked
   by the recommendation, the fasting page's Monday/Thursday line and the
   day-before reminders. `__tests__/noFastDays.test.ts`.
2. *The Ramadan card stale after an answer.* `src/screens/home` and
   `src/screens/settings` are compiled; the compiler dropped `hijriVersion`
   from the card's, the fast check's and the dates card's memos, because
   nothing read it. `inCalendar(version, read)` makes it an input;
   `__tests__/hijriVersionCompiled.test.ts` compiles each taker and checks.
   **Any new compiled reader of the calendar must use it.**
3. *Odd nights on the Log:* `ODD_NIGHT_EVES`, not `ODD_NIGHT_DAYS`.
4. *The Log on yesterday after midnight:* `journal/followToday.ts`.
5. *The six of Shawwal on the Log* (main too, `b15fdc93`).

**Left as it is, for the maintainer to decide:** a Ramadan day never
recorded counts as neither fasted nor owed — the summary read "Fasted: 13 ·
To make up: 0" with sixteen blank days.

## 2026-12-02: the missing testing, and an audit of the code since 2.41.0

**Tested** on the emulator (and the iPhone and iPad simulators, with
`-MihrabFakeNow <ISO time>` at launch — `src/dev/fakeClock.js`, debug builds
only): every stage of the month again on a fresh install; the excused scope
sheet, the excused fast row and the make-up offer; the end question's sheet
and notice and the Eid screen in all thirteen languages; large text, a
small phone, a tablet, the wide layout, Light and Dark, Minimal; the
Android widget and Live Activity on Ramadan dates; the iPhone's Hijri and
Lock Screen widgets with Ramadan data.

**Fixed:** see the changelog's entries of this date. The ones with a rule
behind them:

1. *Ramadan notices carry `coveredUntil`* (`alertCoverage.ts`): the end of
   their three-day window, or their own time for a question, which makes
   Android start JavaScript for it with the app closed. A new kind of
   notice must carry it too, or it stops after three days unopened.
2. *The notice that states an announcement is marked* (`ANNOUNCED_MARK`):
   it is delivered under the question's id, and unmarked it answered itself.
3. *`settleUserStarts` lets a Shawwal close the user's own Ramadan* at 29
   or 30 days however far the pair is from the table.
4. *Days owed are paid from the day after Eid* (`fasting/balance.ts`).
5. *The Log's grid rows grow with the text* (`stripRowHeight`).

**Not tested:** the Mac app (needs signing: an unsigned copy read the real
app's data and was removed); iPhone notifications on Ramadan dates; sync
between two real devices; a screen reader actually running.

**Left for the maintainer:** Minimal shows no Ramadan row, so with the
question notices off the two questions are only in Settings there; the
Ramadan rows read the phone's clock when the place is in another zone; the
question row on the morning after the 29th; the Iftar countdown on a day
excused from fasting.
