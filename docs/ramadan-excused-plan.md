# Ramadan, make-up fasts and excused days — implementation plan

Status (2026-12-22): done. In the app; the comments in the code cite its sections.

Written 2026-11-30 against `main` at `934a352b` (2.41.0). Asked for by a
user by email: a way to record the days she is excused from prayer, and a
count of Ramadan fasts still to make up. The Ramadan code those would sit
on dates from the app's first weeks, so it is rebuilt first.

**Target:** tasks T1–T10 released before Ramadan 1448 (the tabular calendar
puts 1 Ramadan 1448 in early February 2027). T11–T16 follow, in the same
release if they are done and reviewed in time.

This file is the brief for the agent doing the work, and the checklist the
work is reviewed against afterwards. Read §1–§4 once, whole, before T0.

---

## 1. How to work from this plan

1. **One task per session, in order.** Each task in §5 is sized to be read,
   built, tested and committed in one sitting. Do not start the next task
   in the same session; finish, write the progress entry, stop.
2. **The code wins over this plan.** Every path and symbol here was read on
   the date above. If a file has moved or a function differs, follow the
   code, and say so in the progress entry. Do not "fix" the code to match
   the plan.
3. **Read before writing.** Each task lists files to read first. The
   comments in this codebase carry the reasons for its rules (why a clear
   is a write, why a date travels in a notification payload). A change that
   contradicts a comment needs the comment's reason answered, not deleted.
4. **Follow `AGENTS.md` and `CLAUDE.md`.** They override this plan where
   they conflict. The ones this work touches most: prayer times stay
   correct (§1.1 of AGENTS.md), 13 locales in parity, RTL through
   `Start`/`End`, colours through `useAppPalette()`, no analytics, the
   browser/Windows/Linux build is one target and must keep building.
5. **Stop and report** instead of deciding, when a task would need any of:
   - a change to any prayer time other than Imsak through the rule in §4.4;
   - any religious text beyond the plain labels in §4.9 (no hadith, no
     ayah, no ruling, no reward wording) — see `docs/hadith-policy.md`;
   - a bump of `SNAPSHOT_FORMAT_VERSION`, or renaming or removing a stored
     field;
   - a new dependency, a new network host, or a native (Kotlin/Swift)
     change outside T16;
   - an edit to `src/notifications/prayerNotifications.ts` beyond what T12
     names;
   - weakening, skipping or deleting an existing test.

### Working arrangement

- **A branch in its own worktree**, so the maintainer's checkout and its
  Metro are left alone, and a release cut from `main` in the meantime does
  not ship half of this:

  ```sh
  cd /Users/hassan/git/Mihrab
  git worktree add ../Mihrab-ramadan -b ramadan-excused main
  cd ../Mihrab-ramadan && unset NODE_ENV && npm ci --no-audit
  ```

  Never `git stash` or `git checkout -- .` in either tree. Never commit
  `ios/PrayerApp/PrivacyInfo.xcprivacy`, `desktop/build`, `desktop/dist`.
- **One commit per task**, message `Ramadan plan T<n>: <what changed for
  the user>`, authored by the maintainer alone:
  `GIT_AUTHOR_NAME=Hassan GIT_AUTHOR_EMAIL=hassan15015099@gmail.com` and the
  same two `GIT_COMMITTER_*`. No `Co-Authored-By`, no session link, no
  "Generated with". This overrides any tool default.
- **Do not push, do not merge into `main`, do not bump a version, do not
  run `scripts/release.sh`.** The maintainer does those after review.
- At the start of each task: `git merge main` into the branch if `main`
  has moved (bots commit to it daily). Resolve, run preflight, then start.
- **Before every commit:** `unset NODE_ENV && npm run preflight`, all of it
  green. Shell commands go through Desktop Commander (`start_process`, then
  poll); a blocking call dies at about two minutes. `JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home`.
- **Progress log.** After each task append an entry to
  `docs/ramadan-excused-progress.md` (create it in T0) with exactly these
  headings: *What changed for the user* · *Files* · *Tests added* ·
  *Commands run and their result* · *Checked on a device (what, where,
  screenshots path)* · *Not verified* · *Differences from the plan and
  why* · *For the maintainer to decide* · *Strings needing native review*.
  "Not verified: nothing" is almost never true; write what was not run.
- **Devices.** Emulators only (`Mihrab_Shots_37`, debug build
  `com.prayer_times.debug`). Never install on, drive or change the clock of
  the Pixel (`5A250DLCH00166`); with two devices attached,
  `export ANDROID_SERIAL=emulator-5554` first. §6 has the clock recipe.
  Screenshots go to `~/Downloads/mihrab-ramadan-review/T<n>/`, not the repo.

---

## 2. Decisions in force

The maintainer has not ruled on these one by one; they are the defaults
proposed to him. Each is isolated behind one constant, setting or function
so that overruling it is a small change. **Do not re-decide them.** If one
turns out not to be buildable as written, stop and report.

| # | Decision | Default in this plan |
|---|---|---|
| D1 | After a confirmed 30th day, is Eid asked again? | No. Thirty days confirmed means Eid the next day; the Eid screen shows without a second question. |
| D2 | Imsak default | Unchanged for everyone: `imsakRule: 'source'` is exactly today's behaviour. The user is asked once, the evening before Ramadan, and can change it in Settings any day. No time moves without a choice. |
| D3 | Eid al-Adha screen | Not in this plan. |
| D4 | Zakat al-Fitr reminder | Not in this plan. |
| D5 | Text for the odd nights | One plain label, no hadith and no claim about which night (§4.9). |
| D6 | Boundary prayers of an excused period | The app follows the prayer she picks and says nothing about what is owed. |
| D7 | Check-in on a period left on | After 7 days, adjustable, 0 = never. Never ends by itself. |
| D8 | An excused day in the practice graph | Its own neutral mark: not a gap, not prayed. |
| D9 | Which Ramadan days a period touches | Days where it overlaps Fajr→Maghrib, offered as a ticked list she can untick. |
| D10 | Do excused periods sync and back up? | Yes, with the prayers category; one switch keeps them on this device only. |
| D11 | Fidya | Never mentioned. The app counts days. |
| D12 | Earlier years' owed fasts | Marked as days on the past Ramadan's own grid (five Hijri years back). No separate typed-in count, so no new store. |
| D13 | Per-prayer "excused" chip | Not in this plan. A period has prayer-exact ends, and a prayer logged by hand inside a period wins. |
| D13a | A prayer logged, then covered by a period (2026-12-03, the maintainer) | **Reverses the second half of D13.** Excused wins wherever the record is read; the stored entry is kept and shows again when the period no longer covers it. An excused prayer takes no log on the Log (greyed out) or on Today (the check opens the period). |
| D14 | Notifications | Every Ramadan alert is opt-in except the two questions (start, end), which are on by default **only if** the app already holds notification permission, and never ask for it themselves. |
| D15 | Whose announcement the app follows (T10a) | The one the user picks. The default, "Automatic", is the national authority of the location's country **where the app lists one**, and none anywhere else: the app never guesses whom someone outside those countries follows. |
| D16 | A published announcement against the user's own answer | Own confirmed answer, then the announcement, then the user's "not announced yet" guess, then the calendar. An announced start counts as confirmed and its question is not asked. |
| D17 | Authorities listed at first | Saudi Arabia, Morocco, Algeria, Indonesia (government). One list; each is an evening of the maintainer's attention twice a year, so it grows only when he says. |
| D19 | An unanswered Eid, where the authority printed the date (2026-12-22, the maintainer) | The printed 1 Shawwal stands from the first minute of civil day R + 29, unconfirmed: the day is the 30th or 1 Shawwal by it, the question stays on Today saying the date is the calendar's, and the Eid screen still waits for an answer. Only a date the authority itself gave (`authorityMonthStart`), and only where it is the date in force. A rule's prediction leaves the day pending, as before. |
| D18 | Telling a phone that is not open | No new notification. The question notice that was going to be sent anyway states the announcement instead, when it is known at that moment (`ANNOUNCED_NOTICE`, one constant, to turn off). |

---

## 3. What is there today (read 2026-11-30)

Kept and built on — maintained, tested, do not rewrite:

- `src/hijri/calendar.ts`, `convert.ts`, `overrides.ts`: three calendars
  (`tabular`, `mabims`, `khgt`), a ±2-day user adjustment
  (`hijriAdjustDays`), and announced month starts applied by
  `applyOverrides` — which already enforces "a month is 29 or 30 days" and
  re-settles the months after. Module state set from
  `src/settings/storage.ts` whenever settings load, so headless code
  (widget republish, notification handlers) agrees with the screens.
- `src/hijri/islamicDay.ts`: the day begins at Maghrib; `islamicCivilDate`,
  `islamicDayKey`, `setTodaysMaghrib` (published by
  `src/widget/republishWidgetPayload.ts`).
- `src/journal/journal.ts`: statuses `on-time | late | missed | qadha |
  cleared`; a clear is a write; streaks and scores go through `indexByDate`.
- `src/journal/quickLog.ts` + `src/screens/home/LogCheck.tsx`: the check
  beside each prayer on Today, its window rule and its write path.
- `src/fasting/fasting.ts`: `FastEntry`, tombstones (`cleared`), `liveFasts`.
- `src/practice/practiceStore.ts`: the one reader for journal, fasts, dhikr
  and sunnah (`JOURNAL_KEY`, `FASTING_KEY`), with `primePractice` and
  `notifyPracticeChanged`.
- `src/sync/snapshot.ts`, `merge.ts`, `snapshotStore.ts`, and
  `docs/sync-conflict-rules.md` ("If you add a field to a synced blob").
- `src/notifications/endOfDayLog.ts`: the model for a notification whose
  action writes a record for the date carried in its payload.

Old and to be replaced or corrected by this plan:

| Where | What is wrong |
|---|---|
| `src/screens/FastingScreen.tsx` | A second path to the fasting store with its own copy of the key and its own read; a fixed 30-day grid; the fast's type taken from "is today in Ramadan" instead of from the day being logged; the grid vanishes at Eid. |
| `src/fasting/fasting.ts` `ramadanDayNumber` | "1–30" from the calendar alone; no notion of a confirmed start or length. |
| `FastEntry.completed` | Unticking a fast can leave `completed: false`, so `false` cannot mean "did not fast". There is no "not fasted" state and no balance. `qadha` exists as a type with no way to log one and nothing it pays off. |
| `src/providers/imsak.ts` + `fetchPrayerTimes.ts` | Imsak is the source's own, or Fajr − 10 fixed; the comment promises a picker that was never built. |
| `src/hijri/events.ts` | `laylatAlQadr` pinned to the 27th as an event. |
| `src/seasonal/treatments.ts` | `laylatAlQadrCandidate` and `ramadan` read the civil date, not the Islamic day, so the "night" flag is on during the daytime and off after Maghrib on the eve; `eid` is computed and nothing shows it; `isInTahajjudWindow` is a placeholder. |
| `src/screens/home/RamadanCountdownCard.tsx`, `src/ramadan/countdown.ts` | Gated on the old flag; otherwise sound (`getNextRamadanEvent` handles an Imsak the evening before). |
| `src/notifications/fastingReminders.ts` | A "Ramadan begins tomorrow" reminder from the calendar alone, with reward wording in the English fallbacks that has no source attached. |

Not there at all: confirmation of the month's first and last day, an Eid
screen, a fast check on Today, odd-night notices, excused days.

---

## 4. The design

Terms used below. **R** is the civil date of 1 Ramadan of a Hijri year,
**S** the civil date of 1 Shawwal. A **civil date** is a local
`YYYY-MM-DD`. A fast belongs to the civil date of its daylight. A **night**
belongs to the day that follows it: the night of the 21st starts at Maghrib
on the 20th day (`islamicDay.ts`).

### 4.1 The user's own month starts (Hijri layer)

The calendar says when Ramadan starts; the local authority may say a day
either side. The user's answer is stored as a month start and applied
inside the Hijri conversion, so every reader — labels, widget, alerts,
seasonal flags — agrees without knowing it happened.

- New setting `hijriUserMonthStarts: UserMonthStart[]`, default `[]`:

  ```ts
  type UserMonthStart = {
    year: number;          // Hijri year
    month: 9 | 10;         // Ramadan or Shawwal; nothing else is accepted
    start: string;         // civil YYYY-MM-DD
    confirmed: boolean;    // false = tentative ("not yet") or assumed
    at: string;            // ISO, when it was written
  };
  ```

  Coerced in `src/settings/storage.ts` beside `hijriAdjustDays` (bad rows
  dropped; at most one row per `(year, month)`, newest `at`; rows for years
  more than five behind the current Hijri year pruned).
- `src/hijri/calendar.ts` gains `setHijriUserMonthStarts(list)`, called
  from the same place in `storage.ts` that calls `setHijriCalendar`, and
  bumping the same `version`/listeners.
- **Applying them.** For `mabims`/`khgt`: appended to the list given to
  `applyOverrides`, after the server's, so the user's wins. For `tabular`:
  build a `MonthTable` from the arithmetic calendar (`hijriMonthLength`)
  spanning from Muharram of (earliest user year − 1) to Dhul-Hijjah of
  (latest user year + 1), apply the same `applyOverrides`, and consult it
  **only for days inside its span**; outside it the arithmetic calendar
  answers as today. With no user rows, `tabular` takes the exact code path
  it takes today.
- **The adjustment.** `gregorianToHijri` looks up `jd + adjustDays`. A
  user start is a real civil date, so its table position is
  `julianDay(start) + adjustDays`: the confirmed date reads as day 1
  whatever the adjustment is, and changing the adjustment later does not
  move a confirmed month.
- `applyOverrides`' existing guards do the validation: a start more than
  `MAX_OVERRIDE_SHIFT_DAYS` from the table's is ignored, and one that
  would make the month before it other than 29 or 30 days is ignored.
- **Sync.** Settings merge is "incoming wins per top-level field"
  (`mergeShallow`), which would let an older list replace a newer answer.
  `mergeSettings` gets an explicit rule for this one field: union by
  `(year, month)`, newest `at` wins, a tie keeps local. Add the row to the
  table in `docs/sync-conflict-rules.md`.
- Not added to `CRASH_SETTINGS_KEYS` (`src/crash/settingsSummary.ts`).

### 4.2 The Ramadan core

One module, `src/ramadan/ramadanYear.ts`, pure (every function takes its
`now`; none reads the clock or storage). Everything that asks "is it
Ramadan", "which day", "is the month over" asks here, and this module asks
the Hijri layer. Shapes are the agent's to settle; these are the answers it
must give:

```ts
type RamadanYear = {
  hijriYear: number;
  start: string;            // R, civil
  startConfirmed: boolean;
  end: string | null;       // S, civil; null while the length is undecided
  endConfirmed: boolean;
  length: 29 | 30 | null;
};
```

- `R` is the user's row for `(year, 9)` when there is one, else the active
  calendar's. `S` is the user's row for `(year, 10)` when there is one.
  **With no Shawwal row the length is undecided** (`end: null`), whatever
  the calendar predicts — until the day rule below settles it.
- Day number of a civil date: `date − R + 1` for `R ≤ date < S` (or
  `< R + 29` while undecided). Day 30 exists only when `S = R + 30`.
- **Phases of a civil day** (`now` plus today's Maghrib, which may be
  null — then evenings start at 18:00 local):

  | Phase | When | What the app does |
  |---|---|---|
  | `out` | not near Ramadan | nothing |
  | `ask-start` | the evening before R (from Maghrib), and day R itself, while the start is unconfirmed | start question (§4.3); Ramadan features run on the calendar's date meanwhile |
  | `in` | a Ramadan day | countdown, fast check, odd-night notice |
  | `ask-end` | from Maghrib on day 29 while there is no Shawwal row | end question; it is still day 29 and its fast can be ticked |
  | `pending-end` | civil day R + 29 with no Shawwal row | "Is today Eid or the 30th?" on Today; **no fast check and no Eid screen** |
  | `eid` | civil day S, when S is confirmed | Eid screen, once |

- **The day rule.** When civil day R + 30 begins and there is still no
  Shawwal row, the question is over and the calendar's own S stands
  (`end` = the calendar's, `endConfirmed: false`); nothing is written.
  Someone who never answers gets exactly the calendar they chose. An
  unconfirmed S never shows the Eid screen. On the pending day the fast
  can still be recorded from the Log; only Today's check stands down.
- **A printed 1 Shawwal does not wait for R + 30** (D19): where the
  authority of the calendar in force printed it, it stands from day
  R + 29, unconfirmed, with the question still due.
- **Setting `ramadanConfirmEdges`** (default `true`). When `false`: no
  questions, the calendar's R and S count as confirmed, and the Eid screen
  shows on the calendar's 1 Shawwal.
- `oddNightAt(now, maghrib)`: true from Maghrib on days 20, 22, 24, 26 and
  28 until the next Fajr (the nights of the 21st–29th), by the day numbers
  above — so a month confirmed a day off the calendar moves the nights
  with it.
- `fastTypeForDate(date)`: `'ramadan'` when the date is a Ramadan day by
  this module, else the caller's choice of `'voluntary'` or `'qadha'`.

### 4.3 The two questions

Never an `Alert`; a sheet in the app's own idiom
(`__tests__/choiceSheetNotADialog.test.ts`, `ResponsiveModal`).

**Start**, shown in phase `ask-start` (a row on Today opens it; so does
the notification of T8; so does Settings › Prayer times › Hijri calendar at
any time from three days before R):

| Answer | Writes `(year, 9)` |
|---|---|
| "Yes, it begins tomorrow" (on day R: "Yes, it began today") | `start: R, confirmed: true` |
| "It began today" (evening before only: the authority was a day early) | `start: R − 1, confirmed: true` |
| "Not yet" | `start: R + 1, confirmed: false` — the app shows that day as the 30th of Sha'ban and asks again the next evening |

The sheet also carries the Imsak choice of §4.4 the first time it is
shown in a year. Unanswered: the calendar stands, unconfirmed; the row on
Today can be dismissed with "Use the calendar's date", which confirms R.

**End**, shown from phase `ask-end`:

| When | Answer | Writes `(year, 10)` |
|---|---|---|
| evening of day 29 | "Eid is tomorrow" | `start: R + 29, confirmed: true` |
| evening of day 29 | "Tomorrow is the 30th" | `start: R + 30, confirmed: true` (D1: Eid screen on that day, no second question) |
| evening of day 29 | "Not announced yet" | nothing; asked again |
| `pending-end` day | "Today is Eid" | `start: R + 29, confirmed: true` — Eid screen now, a day late |
| `pending-end` day | "Today is the 30th" | `start: R + 30, confirmed: true` — the fast check returns |

What has been asked and shown is device-local state under one key,
`@mihrab/ramadan/asked.v1` (per Hijri year: `startSheetAt`, `endSheetAt`,
`eidShownAt`, `summaryShownAt`). It does not travel: add it to the stays
list in `__tests__/syncCompleteness.test.ts` with that reason.

### 4.4 Imsak

- New setting `imsakRule: 'source' | 0 | 5 | 10 | 15 | 20`, default
  `'source'`. `'source'` is today's behaviour, untouched: the source's own
  Imsak where it publishes one, else Fajr − 10. A number is minutes before
  **the Fajr shown** (0 = at Fajr).
- One helper, `applyImsakRule(timings, rule)` in `src/providers/imsak.ts`:
  returns the same object for `'source'`; otherwise a new map with `Imsak`
  set from `timings.Fajr`. Pure; unknown keys pass through.
- Applied **immediately before every `applyOffsets(` call** (`grep -rn
  "applyOffsets(" src`), so the per-prayer Imsak offset in
  `prayerOffsets.ts` still applies on top. A source-reading guard test
  fails if a file calls `applyOffsets(` without `applyImsakRule(` (the
  definition in `prayerOffsets.ts` and mentions in comments aside).
- AGENTS.md §1.1 and §3 apply: tests pin the resulting time for each rule,
  for a source with its own Imsak and one without, and that `'source'`
  returns the input by reference. `validateTimings`' Imsak ≤ Fajr holds
  for every rule.
- Settings › Prayer times gets one row ("Imsak") with the six choices; the
  help line shows today's resulting time.

### 4.5 Fasting

`FastEntry` gains two optional fields; nothing is renamed or removed:

```ts
missed?: true;        // a Ramadan day not fasted — a fast now owed
via?: 'excused';      // written by the excused link (§4.7), until edited by hand
```

- A day has three states: **fasted** (`completed: true`), **not fasted**
  (`missed: true`, `completed: false`), **blank** (no live entry). An old
  `completed: false` row without `missed` is blank. Only `missed` is owed.
- `coerceFastEntries` keeps the new fields; `upsertFastEntry` clears
  `missed` when a patch sets `completed: true` and clears `via` on any
  hand edit. `mergeFasting` is unchanged (newest `loggedAt` per
  `(date, type)`); an older app drops the unknown fields on its own
  rewrite and the newer device's row survives the tie.
- **One writer**, `src/fasting/fastWrites.ts`, modelled on the journal
  write in `quickLog.ts`: strict read of `FASTING_KEY`, change, write,
  `primePractice`, wake sync. The Log, the check on Today, the
  notification action and the excused link all use it. No screen keeps
  its own copy of the key or its own write.
- **The balance**, `src/fasting/balance.ts`, pure:
  - per Hijri year: `owed` = live `missed` entries whose date is a Ramadan
    day of that year;
  - a completed `qadha` fast pays the **oldest** year that still has days
    owed and whose Ramadan ended before the fast's date; one fast pays one
    day; a `qadha` fast with nothing to pay changes nothing;
  - result: `[{ hijriYear, owed, madeUp, remaining }]`, oldest first, and
    a total.
- Logging a fast outside Ramadan while the balance is above zero asks
  once: "Make-up fast" or "Voluntary fast". With a zero balance it is
  voluntary, as today.

### 4.6 Excused periods

A new encrypted store, key `prayerapp.excused.v1` (via
`durableEncryptedGet/Set`, like the journal). Its preferences live inside
it, **not** in the settings blob, which is plaintext and feeds the crash
report's whitelist:

```ts
type Slot = { date: string; prayer: JournalPrayer };   // ordered by date, then Fajr<Dhuhr<Asr<Maghrib<Isha
type ExcusedPeriod = {
  id: string;
  from: Slot;            // first excused prayer (inclusive)
  to: Slot | null;       // first prayer that is NOT excused; null = still on
  updatedAt: string;     // ISO
  deleted?: true;        // tombstone, 90-day TTL like the other stores
};
type ExcusedStore = {
  v: 1;
  enabled: boolean;          // the opt-in; default false
  checkInDays: number;       // default 7, 0 = never
  thisDeviceOnly: boolean;   // default false
  prefsAt: string;           // ISO, for the three preferences as one
  periods: ExcusedPeriod[];
};
```

- **Since 2026-12-03 (D13a): excused wins over logged.** The sentences
  below that say "and the journal has no logged entry" and "a prayer she
  logs by hand inside a period is simply logged" describe the first
  version. Now every reader drops the entries of excused prayers from what
  it reads (`withoutExcused`, `journal/journal.ts`) and no writer touches
  them; the reader table further down reads the same with "unlogged and
  excused" replaced by "excused".
- **The stored journal never holds an "excused" status.** `JournalStatus`
  is not extended, so an older app can never meet a status it does not
  know. Excused is *derived*: a `(date, prayer)` is excused when a live
  period covers it **and** the journal has no logged entry for it. A
  prayer she logs by hand inside a period is simply logged.
- Pure functions in `src/excused/excused.ts`: `isExcused(periods, date,
  prayer)`, `isOn(periods)`, `turnOn(periods, from, now)`,
  `turnOff(periods, to, now)` (closes **every** open period — two devices
  can each have opened one), `editPeriod`, `removePeriod`, `coerce`,
  `mergeExcused` (by `id`, newest `updatedAt`, a tie keeps the tombstone;
  preferences by `prefsAt`).
- **"From the current prayer."** The slot the switch starts or ends at is
  the latest of the five whose time has come on the card's day, by the
  same window rule `quickLog.ts` uses (before this morning's Fajr it is
  yesterday's Isha). With no timings to hand, the sheet opens the picker
  instead of guessing. Both switches offer "earlier": a day and a prayer.
- **Carried by `practiceStore`** (`PracticeData.excused`), so every
  surface that reads the journal gets the periods from the same read and
  the same change notice.
- **Sync and backup.** A new optional field `excused` in `SnapshotData`,
  carried under the existing `prayers` category (no new category: a
  labelled switch in the sync screen would announce it). Omitted from a
  snapshot when `thisDeviceOnly` is true. Readers before this change
  ignore the unknown field; `SNAPSHOT_FORMAT_VERSION` stays 1. Add the key
  to the travels list in `__tests__/syncCompleteness.test.ts`, the store
  to `snapshotStore.ts`, the rule to `docs/sync-conflict-rules.md` and a
  case to `__tests__/syncRemovalsTravel.test.ts`.
- Never in a crash report: nothing from this store is passed to
  `setCrashContext`, and a test says so.

**As built in T11 (2026-12-01):**
- `thisDeviceOnly` means the store takes no part in sync **either way**:
  not sent (`buildSnapshot`), and a peer's periods are not merged in
  (`mergeData`). It is itself never taken from a peer (`mergeExcused` keeps
  the local value), or a newer "off" on another phone would switch it off
  here and send the periods out on the next round.
- `EXCUSED_KEY` lives in `practiceStore.ts` beside the other four keys;
  the writer is `excused/excusedStore.ts` (`changeExcused` and the five
  named changes), serialised and strict like `fastWrites.ts`. A write wakes
  sync (`recordChanged.ts`), and "Reset app data" removes the key.
- `usePracticeHistory()` also returns `excused`, for T12.
- An open period switched off at or before its own start is removed (it
  covered nothing); a stored period whose `to` is not after its `from` is
  dropped on read.

**What "excused" changes for each reader** (T12):

| Reader | Rule |
|---|---|
| Streaks (`computeCurrentStreak`, `computeLongestStreak`) | A day with all five excused is skipped: it neither counts nor breaks. A day partly excused is perfect when every prayer that is not excused is on time. |
| Day score, graph (`scoreByDay`, `buildStrip`) | Excused prayers are not in the denominator; a fully excused day draws the neutral mark (D8). |
| Owed list (`owedPrayers`) | Unchanged: only a stored `missed` is owed. |
| "N of 5" on Today and the practice card | Counts the prayers that are not excused. |
| End-of-day prompt (`endOfDayLog.ts`) | Not sent for a day whose unlogged prayers are all excused; "log all" fills only prayers that are not excused. |
| "Mark all on time", "Fill in earlier days", "Fill three months" | Skip excused prayers. |
| Mālikī second-time alerts | An excused prayer counts as answered (the list `loggedByDate` gives the scheduler). |
| The check on Today (`LogCheck`) | An excused prayer draws its own quiet state; a tap still lets her log it. |
| Log widget, "Log prayer" notification action | T16. |
| Adhan alerts | Unchanged. |

### 4.7 The link between the two

- While a period is on, a Ramadan day shows no fast check on Today and no
  fast prompt.
- A period **touches** civil day D when `from ≤ (D, Asr)` and (`to` is
  null or `to > (D, Fajr)`): it overlapped that day's Fajr→Maghrib.
- When a period that touches Ramadan days is switched off (or edited), a
  sheet lists those days, ticked: "Add these N days to fasts to make up?"
  Confirming writes each as `missed: true, via: 'excused'` through the
  fasting writer — except days that already have a live entry, which are
  listed unticked and left alone unless she ticks them.
- Editing or deleting the period later re-runs the same rule: rows still
  marked `via: 'excused'` that the period no longer touches are cleared;
  rows she changed by hand (no `via`) are never touched.

### 4.8 New settings (all additive, with these defaults)

`hijriUserMonthStarts: []` · `ramadanConfirmEdges: true` ·
`imsakRule: 'source'` · `ramadanAskNotify: true` (D14) ·
`ramadanFastLogAlert: false` · `ramadanSuhoorAlert: false` ·
`ramadanSuhoorLeadMinutes: 45` · `ramadanOddNightAlert: false` ·
`fastMakeUpReminder: false`.
T10a adds `hijriAnnouncementAuthority: 'auto'`.

Each goes in `PrayerAppSettings` and `DEFAULT_SETTINGS`
(`src/settings/types.ts`), is coerced in `src/settings/storage.ts`, and is
exposed through the narrowest existing slice in
`src/context/PrayerSettingsContext.tsx`. None is added to the crash
whitelist.

### 4.9 Strings

- Every string in all 13 locale files, through the `/locale-add` flow and
  the `locale-translator` contract (`.claude/agents/locale-translator.md`).
  List every non-English string in the progress entry under *Strings
  needing native review*; the maintainer reads Swedish and Arabic, the
  other ten need a note.
- **No gendered wording** for the excused feature in any language: name
  the days, not the person ("Excused days", "Excused since Tuesday").
  Never name a reason.
- Plain labels only. Allowed: "Ramadan", "Suhoor", "Iftar", "Imsak",
  "Eid Mubarak", "An odd night of the last ten nights", "Fasted", "Not
  fasted", "Make-up fast", "N days to make up". Not allowed without the
  maintainer: any hadith or ayah, any statement of reward, any statement
  of what is owed or permitted, "official", "the only", "the first".
- Notification text for the excused check-in must not say what is paused
  or why: "A setting on your Log is still on. Tap to review."

### 4.10 Published announcements (added 2026-12-01; built in T10a)

Someone who never answers the two questions still gets the right Ramadan
and the right Eid when the authority they follow has announced it and the
phone has been online since. Nothing about the user leaves the phone: the
whole file is downloaded and matched on the device.

**The file.** `data/hijri/v1/announcements.json`, beside `overrides.json`
on the same host. Its own file although the current reader of
`overrides.json` ignores keys it does not know (`overridesFile.ts` reads
four fields): that file is strict on purpose and replaced whole by
`updated`, and a typo in one announcement must not switch off a calendar
correction, nor the other way round. It is polled on its own clock.

```json
{ "schema": 1,
  "announcements": [
    { "authority": "sa", "year": 1448, "month": 10, "start": "2027-03-10",
      "source": "Supreme Court of Saudi Arabia", "url": "https://…" } ] }
```

Read by `src/hijri/announcementsFile.ts` (pure): another `schema` → the
file is refused; otherwise **each entry stands alone** — dropped when its
authority is not in the app's list, its month is not 9 or 10, its day is
not real (`isRealDay`), its `url` is not https, or its year is not the
current or the next Hijri year. Two entries for one authority and month:
both dropped. Not bundled with the build; a phone that has never fetched
has none.

**Indonesia needs no entry.** `overrides.json`'s `mabims` list already
holds every sidang isbat result ("entries that agree are kept as a
record"). For the authority `id`, an announcement *is* the `mabims` row
for that month. One place to edit, as today.

**The authorities** (`src/hijri/authorities.ts`, D17): id, the countries
it is the default for, and a name key in the 13 locales. `sa` Saudi
Arabia, `ma` Morocco, `dz` Algeria, `id` Indonesia. The setting
`hijriAnnouncementAuthority` is `'auto'`, `'none'` or an id; `'auto'`
resolves from the country the app already holds for the location
(`countryCode`, as `cityRegistry.ts` reads it) and to none when there is
no country or no authority for it (D15).

**Where it joins.** One pure function,
`effectiveMonthStarts(userRows, announcements, authority)`, returns the
rows `settleUserStarts` (§4.1) already consumes, in D16's order, each
marked with where it came from (`user` / `announced`). An announced row
is `confirmed`. Nothing is written into `hijriUserMonthStarts`: the
fetched file lives in its own cache key, so a corrected or withdrawn
entry reaches every phone at its next fetch and no answer the user gave
is ever overwritten. The ±2-day limit applies as it does to the user's
rows. Everything downstream — `ramadanToday`, the Eid screen, the alert
planner, the fast check, `formatHijriLabel` — reads the settled rows and
is not edited. `calendarGregorianToHijri` still ignores them.

**What the user sees.** Where the question row would have been, one quiet
line: "Announced by Saudi Arabia" with **Change**, which opens the
existing sheet; an answer there is the user's own and wins from then on.
Settings › Ramadan dates gets the authority row. An Eid screen already
shown is not shown again if an entry is later corrected; the dates follow
the file.

**When it is fetched.** `HIJRI_ANNOUNCEMENTS_POLL_MS` (3 h) with the
overrides. In a **watch window** — the phase is `ask-start`, `ask-end` or
`pending-end`, an authority is set, and it has no row for that edge yet —
every 15 minutes while the app is in front, at every return to the
foreground, when the question sheet opens, and in the background handler
when a question notice is delivered (`EventType.DELIVERED` already
reaches `adhanSafetyControls.ts`). A fetch that changes the effective rows
runs the same resync Today's effect runs, which retires question notices
that no longer apply. D18: a question notice delivered after the
announcement is known reads "Saudi Arabia announced Eid for tomorrow.
Tap to confirm or change." in place of the question — same id, same
switch, same route.

**As built in T10a (2026-12-01) — where the code differs from the above:**
- The merge is not one call in front of `settleUserStarts`: the user's rows
  reach the calendar through `setHijriUserMonthStarts` and eight screens
  pass `rows:` to the core themselves. So `calendar.ts` holds the user's
  rows, the file and the authority; `hijriUserMonthStarts()` returns the
  merge; screens call `ramadanRows(settings.hijriUserMonthStarts)` and key
  on the calendar's version.
- Saudi Arabia is not among `countryAt`'s outlines, so Automatic resolves
  only Morocco, Algeria and Indonesia; Saudi Arabia is chosen by hand.
  Adding its outline changes a lookup that routes prayer sources — the
  maintainer's call.
- Years kept: five back and one ahead (the fasting grid reads five years
  back), not "the current or the next".
- No conditional request: the file is a few hundred bytes.
- The announced line's sheet ("Change") states the announcement, asks
  whether it was different where the user lives
  (`ramadan.announcedAskBody`), and leaves out "Not announced yet", which
  would lose to the announcement anyway. With an announced start the Imsak
  choice is offered only in that sheet.
- Tests: `hijriAnnouncements.test.ts` (reader, authorities, the checked-in
  files) and `ramadanAnnounced.test.ts` (merge, core, Eid, notices, poll).
- The reminder for Saudi Arabia, Morocco and Algeria is its own script
  (`announcementReminder.ts`), a second step in the same workflow; the
  window opens three days before the calendar's first of the month, or 28
  days after that authority's recorded Ramadan.

**The maintainer's side.** `tools/hijri-calendars/announce.ts <authority>
<year> <month> <start> --source … --url …` edits the right file (for `id`,
the `mabims` list) and validates it. `__tests__/hijriAnnouncements.test.ts`
reads the checked-in file: every entry has a source and an https url, is
within two days of the tabular calendar, names a listed authority, no
duplicates. The isbat reminder opens an issue per listed authority on
the evening of **its** 29th — counted from that authority's own previous
start when the file has it, otherwise the calendar's date and the day
after.

---

## 5. The tasks

Every task ends the same way and it is not repeated below: preflight
green, one commit, one progress entry, stop. "Tests" are jest files in
`__tests__/` with explicit assertions (no snapshots). Tests that involve
dates take `now` as an argument and are run in more than one time zone
where the code reads local dates (the repo's pattern:
`__tests__/daruriTimes.test.ts`); never rely on Node's own zone data
(AGENTS.md §3).

### T0 — Set up, and prove the baseline

**Do**
1. Create the worktree and branch (§1). `npm ci`. Run `npm run preflight`
   on the untouched branch and record the result. If it is red before any
   change, stop and report; do not start on a red baseline.
2. Read, whole: `AGENTS.md`, `CLAUDE.md`, `ARCHITECTURE.md` (the Hijri,
   Log, sync and widget sections), `docs/design/principles.md`,
   `docs/sync-conflict-rules.md`, `docs/hadith-policy.md`,
   `.claude/agents/reviewer.md`, `designer.md`, `locale-translator.md`.
3. Boot `Mihrab_Shots_37`, install a debug build from the worktree, and
   confirm the clock recipe in §6 works there and that the clock is put
   back.
4. Create `docs/ramadan-excused-progress.md` with the T0 entry: the
   baseline results, and the civil dates the three calendars give for
   1 Ramadan 1448 and 1 Shawwal 1448 (computed with `gregorianToHijri`,
   not typed from memory) — later tasks and the review use them.

**Done when** the baseline is recorded green and the emulator runs the
branch's debug build.

### T1 — The user's month starts

**Read first** `src/hijri/calendar.ts`, `convert.ts`, `overridesFile.ts`,
`src/settings/storage.ts` (where `setHijriCalendar` is called and where
`hijriAdjustDays` is coerced), `src/sync/merge.ts` (`mergeSettings`),
`__tests__/hijriCalendars.test.ts`, `hijriOverrides.test.ts`.

**Do** §4.1, all of it. No UI in this task.

**Tests** (`__tests__/hijriUserMonthStarts.test.ts`)
- With no user rows, `gregorianToHijri` returns exactly what it returned
  before for every day of 1446–1450, in all three calendars (compare
  against the unmodified functions, day by day).
- A Ramadan start one day late, one day early, two days late: day 1 lands
  on the given civil date; the day before reads 29 or 30 Sha'ban; no civil
  date in the surrounding three years is skipped or given twice; the first
  and last month of the built table start where the unmodified calendar
  starts them.
- A start three days off, or one that would make Sha'ban 28 or 31 days,
  is ignored.
- Ramadan and Shawwal rows together give a 29-day and a 30-day Ramadan.
- With `hijriAdjustDays` at −2…+2, a confirmed civil date is still day 1.
- Merge: two devices with different rows for the same month converge on
  the newer `at`, in either order, and merging twice changes nothing.
- Coercion drops bad rows, months other than 9 and 10, and old years.

**Done when** those pass, the existing Hijri tests pass untouched, and
`docs/sync-conflict-rules.md` has the new row.

### T2 — The Ramadan core

**Read first** `src/hijri/islamicDay.ts`, `src/hijri/events.ts`,
`src/seasonal/treatments.ts`, `src/hijri/useTodaysIslamicEvent.ts`,
`src/widget/republishWidgetPayload.ts` (how it sets the language, the
clock format and Maghrib before building), `src/widget/lockScreenPayload.ts`,
`src/fasting/fasting.ts` (`ramadanDayNumber`).

**Do**
1. `src/ramadan/ramadanYear.ts` as §4.2, including the day rule. The
   module is pure: it returns rows to write, and the caller persists them
   through the settings context.
2. Point every "is it Ramadan / which day / odd night" at it:
   `computeSeasonalTreatment` (`ramadan`, `laylatAlQadrCandidate` by the
   Islamic day, `eid: 'fitr'` only on a **confirmed** S), `useTodaysIslamicEvent`,
   `ramadanDayNumber`, and the callers found by
   `grep -rn "isRamadan\|isLaylatAlQadrCandidate\|ramadanDayNumber" src`.
3. Remove the `laylatAlQadr` row from `ISLAMIC_EVENTS` and whatever shows
   it as a single day; keep the locale key (unused keys are removed only
   if the locale audit asks). The odd nights replace it (T6, T7, T8).
4. Leave `isInTahajjudWindow` and `eid: 'adha'` as they are.
5. Headless: a test that `republishWidgetPayload`, run with settings that
   carry a user start, stamps `seasonal.ramadan` by the user's month, not
   the calendar's.

**Tests** (`__tests__/ramadanYear.test.ts`) — a table of civil days
around R and S, for a 29- and a 30-day month, each with and without user
rows, asserting phase, day number, `oddNightAt` before and after Maghrib,
and the day rule; `ramadanConfirmEdges: false`; Maghrib unknown (18:00
fallback); run in at least `Europe/Stockholm`, `Asia/Jakarta`,
`America/Los_Angeles` and `Pacific/Chatham`.

**Done when** nothing outside `src/ramadan/` and `src/hijri/` decides on
its own whether a day is in Ramadan (show the grep in the progress entry).

### T3 — Fasting: three states, one writer, the balance

**Read first** `src/fasting/fasting.ts`, `__tests__/fastTombstones.test.ts`,
`src/journal/quickLog.ts` (the write path, top to bottom),
`__tests__/journalNeverOverwrittenBlind.test.ts`,
`src/practice/practiceStore.ts`, `src/practice/practiceStats.ts`,
`src/widget/widgetBlocks.ts` (`buildPracticeBlock`), `src/sync/merge.ts`
(`mergeFasting`), `src/screens/LogScreen.tsx` (`persistFasts`,
`toggleFast`).

**Do** §4.5. Move the Log's fast writes onto `fastWrites.ts` (keep its
write lock's meaning; read the comment above it). Everything that counts
fasts (`computeFastStats`, `computePracticeStats`, `buildPracticeBlock`,
the strip) keeps counting `completed && !cleared` — check each still does
with a `missed` row present. No new UI beyond what the Log needs to keep
working.

**Tests** `__tests__/fastStates.test.ts`, `fastBalance.test.ts`,
`fastWrites.test.ts`: the three states and their transitions; an old
`completed: false` row is blank; a `missed` row is never counted as a
fast anywhere; balance across two years with make-up fasts before, between
and after; a `qadha` fast dated inside the Ramadan it would pay does not
pay it; the writer refuses to write over a store it could not read;
`mergeFasting` with and without the new fields on either side.

### T4 — Imsak

**Read first** `src/providers/imsak.ts`, `__tests__/imsak.test.ts`,
`src/providers/validateTimings.ts` (Imsak ordering),
`src/settings/prayerOffsets.ts`, every file with `applyOffsets(`,
`src/screens/settings/pages/PrayerTimesSettingsScreen.tsx`,
`src/screens/settings/CalculationCard.tsx`.

**Do** §4.4. The settings row only; the question in the start sheet is T5.

**Tests** as §4.4 lists, plus the source-reading guard. Add one test per
call site family that the rule reaches it: the Today day, the widget
republish, the notification schedule.

**Check on a device** with a source that publishes its own Imsak and with
the offline one: the row's help line, Today's times sheet and the widget
agree for `'source'`, `0` and `15`.

**Done when** `'source'` is byte-identical to before (assert on a cached
day's JSON) and no prayer time other than Imsak can change.

### T5 — The two questions

**Read first** `src/screens/home/LogPassedPrayerSheet.tsx` and
`src/responsive/ResponsiveModal.tsx` (the sheet idiom),
`__tests__/choiceSheetNotADialog.test.ts`,
`src/screens/home/HomeStatusBand.tsx` and `PermissionBanners.tsx` (how
Today shows a row that asks for something),
`src/screens/settings/HijriCalendarCard.tsx`, `src/screens/home/homeBudget.ts`.

**Do**
1. `src/ramadan/edgeQuestions.ts` (pure): given the year, the phase and
   the asked-state, which question is due and which answers it offers.
2. `RamadanStartSheet` and `RamadanEndSheet` under `src/screens/ramadan/`,
   with the answers and writes of §4.3; the start sheet carries the Imsak
   choice once per year.
3. One row on Today that opens the due question, placed and budgeted like
   the existing status rows; dismissible only where §4.3 says so.
4. Settings › Prayer times › Hijri calendar: "Ramadan 1448 begins" and
   "Eid al-Fitr" rows showing the date in force and whether it was
   confirmed, each opening its sheet; and the `ramadanConfirmEdges` switch.
5. Answers are persisted through the settings context
   (`hijriUserMonthStarts`), so `storage.ts` hands them to the Hijri layer
   on the same save.

**Tests** `__tests__/ramadanEdgeQuestions.test.ts` (every row of both
tables in §4.3, plus two "not yet" in a row, plus answers given from
Settings out of season) and a render test for each sheet.

**Check on a device** (emulator clock, §6), in English and in Arabic:
the evening before R, day R unanswered, "not yet" then "yes"; the evening
of day 29, the pending day, each answer. Screenshots of each.

### T6 — Today in Ramadan

**Read first** `src/screens/home/PrayerRow.tsx` (the check column and how
the Mālikī tag sits on the name line), `TodayCard.tsx` (`useQuickLog`),
`TodayTimesSheet.tsx`, `LogCheck.tsx`, `RamadanCountdownCard.tsx`,
`src/ramadan/countdown.ts`, `docs/design/principles.md`, AGENTS.md §8
(the vertical bar) and §9 (Minimal).

**Do**
1. `RamadanCountdownCard` gated on the core's phase (`in`, `ask-end`),
   not on the old flag; hidden in `pending-end`.
2. **The fast check on the Maghrib row**, on Today's card and in the
   times sheet, on days in phase `in` or `ask-end` only, and not while an
   excused period is on (that part lands in T14; leave the seam):
   - It is a **second, labelled** control on that row ("Fast"), not a
     second bare ring: the row already has the prayer's own check at its
     start, and two identical rings on one row cannot be told apart. It
     sits on the row's own line and adds no height, like the Mālikī tag.
   - Before Maghrib a tap offers "Not fasting today" (writes `missed`);
     from Maghrib a tap marks the day fasted; a second tap un-marks. It
     refers to the same civil day as the prayer check beside it at every
     hour (follow `quickLog.ts`'s day-of-the-card rule).
   - `accessibilityRole="checkbox"`, a label naming the day's fast, a
     44-pt target, the same disabled-until-read rule as `LogCheck`.
3. The odd-night line on Today, from Maghrib to Fajr on those nights:
   one quiet line, the label of §4.9.
4. Run the `designer` contract over the three additions.

**Tests** render tests for the check's four states and its absence
outside Ramadan and on the pending day; the write goes through
`fastWrites`.

**Check on a device** phone and tablet widths, English and Arabic, the
compact row tier, Minimal's times sheet; before and after Maghrib; an odd
night. Say in the progress entry whether the iPhone Duo was looked at
(AGENTS.md §8) — if not, say not.

### T7 — The Log and the fasting page

**Read first** `src/screens/LogScreen.tsx` (the fast row near
`styles.fastRow`, the day selection, the options sheet),
`src/screens/log/*`, `src/screens/FastingScreen.tsx`,
`src/navigation/RootNavigator.tsx`, `linking.ts` and `types.ts` (the
`Fasting` route), `src/notifications/notificationRoute.ts`
(`open-fasting`), `src/hijri/upcomingEvents.ts`.

**Do**
1. The Log's fast row shows the selected day's state (fasted, not fasted,
   blank) and offers the right actions for that day: in Ramadan "Fasted"
   and "Not fasted"; outside it "Fasted", asking make-up or voluntary
   when the balance is above zero (§4.5).
2. A balance line on the Log when anything is owed ("6 days to make up ·
   2 made up"), opening the fasting page.
3. The odd-night line on the Log's day when the selected day's night is
   one.
4. **Rewrite `FastingScreen` as a view**: no storage key of its own, no
   read of its own (it reads `practiceStore` and the core, writes through
   `fastWrites`). It shows: the Ramadan grid for a chosen Hijri year —
   29 or 30 cells by that year's record, each cell fasted / not fasted /
   blank and tappable, the year steppable back five years (D12) and
   visible after Eid; the balance per year; the upcoming recommended
   fasts it lists today. The route name, deep link and notification
   press keep working.
5. Delete what the rewrite orphans (the private `FASTING_KEY`,
   `ramadanDateKeyForDay`, unused locale keys only if `/locale-audit`
   reports them).

**Tests** render tests for the row's states and the grid at 29 and 30
days; a source-reading test that `FASTING_KEY` is declared once.

**Check on a device** the Log on a Ramadan day, a past Ramadan's grid,
marking three days not fasted and logging two make-up fasts: the balance
reads 1.

### T8 — Ramadan notifications

**Read first** `src/notifications/endOfDayLog.ts` (whole),
`fastingReminders.ts`, `scheduling.ts`, `alertCoverage.ts`,
`notificationRoute.ts`, `ensureNotifPermission.ts`, `systemTone.ts`, the
callers of `syncPrayerNotifications` (where a resync is triggered), and
`src/screens/settings/pages/NotificationSettingsScreen.tsx`.

**Do** one module, `src/notifications/ramadanAlerts.ts`, with its own id
prefix and channel, rescheduled wherever the prayer alerts are resynced
and never touching them:

| Alert | When | Setting | Notes |
|---|---|---|---|
| Start question | 30 min after Maghrib the evening before R | `ramadanAskNotify` | opens the start sheet |
| End question | 60 min after Maghrib on day 29; once more 2 h later if "not announced yet" | `ramadanAskNotify` | opens the end sheet |
| Fast log | 15 min after Maghrib on a Ramadan day with no entry | `ramadanFastLogAlert` | actions "Fasted" / "Not fasted"; **the date travels in the payload** and the write goes to that date through `fastWrites`; not sent on the pending day |
| Suhoor | `ramadanSuhoorLeadMinutes` before Imsak | `ramadanSuhoorAlert` | Imsak after §4.4 |
| Odd night | at Maghrib on days 20, 22, 24, 26, 28 | `ramadanOddNightAlert` | the label of §4.9 |
| Make-up | appended to the existing Monday/Thursday reminder when days are owed; one notice 30 days before R | `fastMakeUpReminder` | "N days to make up", nothing more |

- Schedule at most the next three days of these, at most eight pending
  at once; they must never take a slot a prayer alert needs.
  *(Corrected after T8: there is no shared budget in `alertCoverage.ts`;
  each reminder module caps itself, as `dhikrReminders.ts` does, and this
  one does the same.)*
- *(Added after T8 and the review.)* They ride AlarmManager through
  `scheduling.ts` (`buildTimestampTrigger`), exact only where exact alarms
  are already allowed — a plain trigger goes to WorkManager and was seen
  not to fire. And they are rewritten in **both** places the prayer alerts
  are: Today's effect and the headless `resyncPrayerAlertsFromStorage`
  (`afterUpdate.ts`), or a phone answered from the shade for three days
  is never asked on the evening of the 29th.
- D14: the two questions never request permission; the others request it
  when their switch is turned on, like `LogRemindersGroup` does.
- In `fastingReminders.ts`: remove the calendar-only "Ramadan begins
  tomorrow" reminder (the start question replaces it) and strip the
  reward wording from the English fallbacks (§4.9) — check the 13 locale
  values for the same keys and list any that carry such wording for the
  maintainer instead of rewriting them.
- A "Ramadan" group in Settings › Notifications with the switches and the
  Suhoor lead time.
- Web and desktop: go through `src/native/Alerts` as the other alerts do;
  where that has no scheduling, the switches are hidden, not broken.

**Tests** `__tests__/ramadanAlerts.test.ts`: what is scheduled on each
kind of day, the cap, nothing scheduled with every switch off, the action
writes to the payload's date when pressed the next morning, nothing sent
for a day already recorded, and that scheduling these never cancels an id
that is not theirs.

**Check on a device** each alert fired by moving the emulator clock;
both actions pressed with the app closed.

### T9 — The end of the month

**Read first** `App.tsx` (`takeLaunchCrash`, the app tree),
`src/navigation/RootNavigator.tsx`, `resumeWhereLeft.ts`, the onboarding
entry, `src/hooks/useReduceMotion.ts`, `docs/design/principles.md`.

**Do**
1. `EidScreen` (`src/screens/ramadan/`): shown once per year per device,
   on the first time Today is in front on or after a **confirmed** S
   (`eidShownAt` in the asked-state). Never during onboarding, never over
   the crash screen, never from a notification tap that is going
   somewhere else — it waits for the next time Today is shown. Content:
   "Eid Mubarak", the Hijri date, and at most three numbers the app
   actually holds (days fasted this Ramadan; the rest only if already
   computed elsewhere — do not invent a statistic). One button to close.
   Calm (principles 1, 2 and 4); respects reduce-motion. **The balance
   is not on this screen.**
2. The pending day on Today (§4.2): the question row, no fast check, no
   countdown card.
3. After Eid: a summary card on the Log, once ("Ramadan 1448 · 24 days
   fasted · 6 to make up"), dismissible, leading to the fasting page.
4. Run the `designer` contract over the Eid screen.

**Tests** `__tests__/eidScreen.test.ts`: shown for a confirmed S and
never for an assumed one; once only; a day late when confirmed on the
pending day; not shown with `ramadanConfirmEdges` true and no answer;
shown on the calendar's date with it false.

**Check on a device** the three endings (29 confirmed, 30 confirmed,
never answered), English and Arabic, phone and tablet, light and dark.

### T10 — Ramadan checkpoint (stop for review)

**Do**
1. `/locale-audit`; fix parity. `/tokens-audit`, `/icon-audit`,
   `/a11y-scan` over the new screens; fix what they find.
2. The web builds, run as `desktop/MAINTAINING.md` says ("Before pushing,
   run both"): the `--env web` webpack build and the Electron build with
   its drive script; open Today, the Log and the
   fasting page in the web build during a Ramadan day (system clock of a
   throwaway browser profile, or the core's `now` injected in a dev
   build — say which).
3. `ARCHITECTURE.md`: a "Ramadan" section (the core, the month starts, the
   questions, the asked-state) and the fasting model. `CHANGELOG.md`
   under Unreleased, one line per user-visible change. `docs/data-sources.md`
   if the Imsak description there is now wrong.
4. A full pass on the emulator through one whole simulated month: the
   evening before, day 1, an odd night, day 29's evening, the pending
   day, Eid, the day after. Record it. **Use Ramadan 1449** (the debug
   app's 1448 is confirmed at both ends and its Eid screen has been
   shown) and cover what T8, T9 and the review left unseen on a device:
   - both question notices firing, and a tap opening the sheet — in the
     full layout and in Minimal (`sheetOnly`);
   - "not announced yet" twice, then the third evening offering only
     "begins tomorrow" / "began today" (the ±2-day limit);
   - the three endings (Eid after 29, the 30th confirmed, never
     answered): the Eid screen on the first two and never on the third;
     no Eid banner or widget accent on the pending day
     (`eidIsUndecided`);
   - the Eid screen in Arabic, in dark, and on a tablet width;
   - the make-up notice and the Monday/Thursday count;
   - with the app unopened for four simulated days in Ramadan, the
     notices still arriving (the headless resync).
5. Write the checkpoint entry and **stop**. Do not start T11 until the
   maintainer says the review is done.

### T10a — Published announcements (only when the maintainer says)

Independent of T11–T15; it can be built before or after them. §4.10 is
the design, D15–D18 the decisions.

**Read first** `src/hijri/overrides.ts`, `overridesFile.ts` and their
callers (where a refresh is triggered), `src/config/datasets.ts`,
`__tests__/hijriOverrides.test.ts`, `tools/hijri-calendars/` (README,
`isbatReminder.ts`), `.github/workflows/hijri-isbat-reminder.yml`,
`settleUserStarts` and every reader of `hijriUserMonthStarts`,
`src/ramadan/ramadanYear.ts`, `edgeQuestions.ts`, `askRequest.ts`,
`src/screens/ramadan/useRamadanQuestion.tsx`,
`src/screens/home/RamadanQuestionRow.tsx`,
`src/notifications/ramadanAlerts.ts`, `ramadanAlertPlan.ts`,
`adhanSafetyControls.ts` (the background handler), `afterUpdate.ts`,
`src/prayer/cityRegistry.ts` (how the country is known),
`src/screens/settings/RamadanDatesCard.tsx`,
`__tests__/syncCompleteness.test.ts`.

**Do**, in this order, so each step is green alone:
1. `announcementsFile.ts` (pure reader), `authorities.ts`, the empty
   `data/hijri/v1/announcements.json`, the file test, `announce.ts`.
2. `effectiveMonthStarts` and its one call site in front of
   `settleUserStarts`. With no file and `'auto'` resolving to none,
   every existing test passes untouched — that is the proof nothing moved.
3. `announcements.ts`: cache, fetch (conditional request if the host
   honours `If-None-Match`; the file is under 2 KB either way), the
   poll and the watch window as one pure `nextAnnouncementCheck(phase,
   lastChecked, now)`; the resync on change. The cache key **stays on
   the device** (add it to the STAYS list); the setting travels with the
   other settings.
4. The setting, its row and sheet in `RamadanDatesCard`, the "Announced
   by …" line with Change (full layout and Minimal), the strings in 13
   locales. Authority names are plain country names; no "official".
5. D18 in `ramadanAlerts.ts`: at delivery, fetch, and if the edge is now
   announced, show the statement under the same id. If the handler turns
   out not to run at delivery on the emulator, drop this step, leave the
   question notice as it is, and say so in the entry.
6. The reminder: one issue per authority, on its own 29th.

**Stop and report** if `settleUserStarts` cannot take a row's origin
without a change to the stored shape of `hijriUserMonthStarts`, or if
the country is not held anywhere readable outside React.

**Tests** `__tests__/hijriAnnouncementsFile.test.ts`: each way an entry
is dropped, and that its neighbours survive; a refused schema.
`__tests__/effectiveMonthStarts.test.ts`: D16's order as a table; an
announcement three days from the calendar is ignored; `'none'` and an
unlisted country give the user's rows back unchanged; `id` reads
`mabims`; a withdrawn entry puts the question back.
`__tests__/ramadanAnnounced.test.ts`: with an announced start the phase
is `in`, not `ask-start`; with an announced Shawwal the Eid screen is
due and no question notice is planned; the user's confirmed answer one
day off wins; the pending day never occurs. `nextAnnouncementCheck` in
and out of the window, with a clock set back. The file test of §4.10.

**Check on a device** (emulator; point `HIJRI_ANNOUNCEMENTS_URL` at a
file served from the Mac in the debug build only, and say so): an
announcement arriving while Today is open on the evening of the 29th —
the question row becomes the line within one poll; Change, then an own
answer, then a different announcement that does not move it; the notice
of step 5 with the app closed; a location in Sweden asked as before;
Arabic.

**Strings needing native review** all of them; the notice sentence in
particular states a date for a religious day.

### T11 — Excused periods: the store

**Read first** `src/journal/journal.ts` (why `cleared` is a status),
`src/journal/sunnah.ts` (a dated tombstone with a TTL),
`src/storage/durableWrite.ts`, `src/practice/practiceStore.ts`,
`src/sync/snapshot.ts`, `snapshotStore.ts`, `merge.ts`,
`__tests__/syncCompleteness.test.ts`, `__tests__/syncRemovalsTravel.test.ts`,
`src/sync/exportFile.ts`, `src/settings/storage.ts` (what "reset" clears),
`src/crash/crashRecorder.ts` (`setCrashContext`).

**Do** §4.6 up to and including sync and backup: `src/excused/excused.ts`
(pure), `src/excused/excusedStore.ts` (strict read, write, change
notice), the field on `PracticeData`, the snapshot field and its merge,
the reset path. No UI, no reader changes.

**Tests** `__tests__/excused.test.ts`: slot ordering across midnight and
month ends; `isExcused` at both ends of a closed period and inside an
open one; a logged entry inside a period is not excused; `turnOff` closes
two open periods; edits and removals. `__tests__/excusedSync.test.ts`:
merge is commutative, idempotent and associative over three devices; a
removal travels; a snapshot built with `thisDeviceOnly` has no `excused`
field; a snapshot from before this change leaves local periods alone; a
reader from before this change (simulate by running the old
`readSnapshot` shape: unknown field ignored) does not throw.
`__tests__/excusedNeverInCrashReport.test.ts`: source-reading — nothing
under `src/excused/` is imported by `src/crash/`, and no crash context
key is set from it.

### T12 — Excused, in every reader

**Read first** each file in the table in §4.6, plus
`src/practice/stripRecord.ts`, `src/practice/PracticeStrip.tsx` (the
legend), `src/screens/home/TodaySummary.tsx`, `PracticeCard.tsx`,
`src/journal/backfill.ts`, `fillMonths.ts`, `loggedPrayers.ts`,
`src/notifications/endOfDayLog.ts`, and the existing tests for each
(`logRules`, `practiceStats`, `endOfDayLog`, `endOfDayComplete`,
`journalBackfill`, `daruriAlreadyLogged`, `quickLog`).

**Do** the table in §4.6, row by row, except the T16 row. Pass the
periods in as data (an `isExcused` predicate or the list); do not make a
pure function read the store. In `prayerNotifications.ts` the only
permitted change is adding excused prayers to the "already answered" set
it is handed for the second-time alerts. The periods are read only where
the journal is already being read, so no path gains a decrypt it did not
have (see the note in `loggedPrayers.ts`).

**Tests** for each row, one test that fails without the change: a streak
that survives seven fully excused days and counts the days either side;
a partly excused perfect day; the day score's denominator; no end-of-day
prompt on a fully excused evening and "log all" leaving excused prayers
alone; the three fill actions; the second-time alert dropped. And one
that the stored journal is byte-identical before and after turning a
period on and off (nothing is written to it).

**Done when** with no periods, every changed function returns exactly
what it returned before (assert it against the existing fixtures).

### T13 — Excused: the switch, the periods, the check-in

*(Added after T12.)* Turning a period on, off, or editing it must
reschedule the end-of-day prompt and the prayer alerts (the Mālikī
second-time alerts read the excused set): their resync prints do not
include the periods. And decide with the maintainer whether the Log's
rows say "Excused" for an excused prayer (T12 left them as they were).

**Read first** `src/screens/log/LogOptionsSheet.tsx`,
`src/screens/LogScreen.tsx` (the header area and the day column),
`src/screens/settings/LogRemindersGroup.tsx`,
`src/screens/settings/TimePickerSheet.tsx` (a picker in a sheet),
`src/notifications/endOfDayLog.ts` (scheduling one dated notification).

**Do**
1. **The opt-in**: one switch, "Excused days", in the Log's options sheet
   and in Settings › Notifications › Log, off by default, with one line
   of help that names no reason. Everything else below exists only while
   it is on. Turning it off hides the controls and keeps the periods.
2. **On the Log**: a row "Excused from now" that starts a period at the
   current slot, with "Started earlier…" opening a day-and-prayer picker.
   While a period is on, the row reads "Excused since <day>, <prayer>"
   with "End" (ends at the current slot) and "Ended earlier…".
3. **Past periods**: a list in the options sheet — each with its two
   ends, editable, removable; "Add a past period".
4. **The check-in**: one notification `checkInDays` after the start, at
   midday, with the neutral text of §4.9, opening the Log. Schedule it the
   way `ramadanAlerts.ts` does (own id prefix, `buildTimestampTrigger`,
   its route in `notificationRoute`, the prefix recorded in
   `syncCompleteness`). Cancelled when
   the period ends; rescheduled when its start is edited. Never ends the
   period.
5. **This device only**: the switch of D10, in the same sheet.
6. Discretion: nothing about this feature appears on Today beyond the
   quiet state of the checks, on any widget, or in any notification other
   than the check-in.

**Tests** render tests for the row's two states and the picker's limits
(an end before the start is refused; a start in the future is refused);
the check-in scheduled, moved and cancelled.

**Check on a device** turn it on at 15:00, see Asr onward excused and
Fajr and Dhuhr untouched; log Maghrib by hand inside it; end it the next
day "earlier, at Dhuhr"; the streak, the graph and the count on Today at
each step. English and Arabic.

*(As built in T13.)* Off keeps the periods and stops them counting
anywhere (`excusedFnFor`); the check-in rides the end-of-day channel;
the resyncs follow `useExcusedPrint`. Details in the progress log.

### T14 — The link

**Do** §4.7. The fast check on Today and the fast-log alert of T8 stand
down while a period is on. The two seams are already there: the
`excused` argument of `fastCheckMode` (`useFastCheck.tsx`, "joins here")
and `planRamadanAlerts`' `fastState` — give the plan an `excused(date)`
predicate beside it rather than faking a state. Both callers of
`rescheduleRamadanAlerts` (Today and `afterUpdate.ts`) must pass it. The sheet at switch-off; the re-run on edit
and delete.

**Tests** `__tests__/excusedTouchesRamadan.test.ts`: the touch rule at
each boundary (starts at Asr, at Maghrib, ends at Fajr, at Dhuhr); days
with an entry are left alone unless ticked; shortening a period clears
only rows still marked `via: 'excused'`; a period wholly outside Ramadan
shows no sheet; a period across the first or last day of Ramadan offers
only the days inside it, by the user's own month.

**Check on a device** a five-day period inside a simulated Ramadan: the
sheet, the balance after it, then shorten the period by two days.

### T15 — Final pass (stop for review)

1. `PRIVACY_POLICY.md`, English and Swedish: a paragraph saying what the
   excused days are, that they are stored encrypted on the device with the
   prayer log, travel only with a sync or backup the user sets up, can be
   kept on one device, and are never in a crash report. Nothing new is
   sent anywhere, so the site's privacy section and the store paragraph
   change only if `__tests__` or `scripts/copy` say they must — run the
   generators with `--check` and follow them.
2. `ARCHITECTURE.md`: "Excused periods" (derived, never a journal status;
   the reader table). `CHANGELOG.md` under Unreleased.
3. The audits and both web builds again, as in T10.
4. A fresh install on the emulator and an install **over** a build of
   `main` with a journal and fasts in it: nothing lost, nothing changed
   until a new feature is used.
5. Two emulators (or an emulator and an exported file): sync a period, a
   removal, a `missed` fast and a confirmed month start in both
   directions; then the same against a build of `main` (the older app
   must neither crash nor erase the newer one's data).
6. The final entry, with the full list of strings for native review and
   every open question. **Stop.**

### T16 — The Log widget and the notification's "Log prayer" (native; only when asked)

Not to be started without the maintainer's word after T15's review.

The Log widget decides in native code which prayer is due
(`__tests__/logWidgetDueness.test.ts` explains why), and the prayer
alert's "Log prayer" action is attached when the alert is scheduled. For
an excused prayer both should neither ask nor show it as prayed. That
needs a field in the widget contract (`scripts/contract/widget-contract.js`
→ `npm run gen-widget-contract`, `contract-tests/`, both native readers
and renderers, `scripts/contract-test-native.sh`), and a resync of the
prayer alerts when a period starts or ends. Until it is done, the widget
and the action still offer an excused prayer; say so in T13's and T15's
entries under *Not verified*. When asked: propose the contract change in
the progress file first and wait.

---

## 6. Testing on the emulator

```sh
export ANDROID_SERIAL=emulator-5554
export JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home
adb root
adb shell settings put global auto_time 0
adb shell date 020718302027.00        # MMDDhhmmYYYY.ss — check with: adb shell date
# … test …
adb shell settings put global auto_time 1 && adb shell date
```

- Build debug for arm64 (`-PreactNativeArchitectures=arm64-v8a`); Metro
  from the worktree with `NODE_ENV= npx react-native start --port 8082`
  and `adb reverse tcp:8081 tcp:8082` if the maintainer's Metro holds
  8081. Do not stop a Metro you did not start.
- To test as an Arabic phone, set the app's language in its own settings;
  to test the phone itself being right-to-left,
  `adb shell cmd locale set-app-locales com.prayer_times.debug --locales ar-EG`
  (ARCHITECTURE.md, "Right-to-left").
- Always put the clock back, and write in the progress entry that you did.

---

## 7. What the review will check

The reviewer reads the progress file, then the branch, task by task
(`git log main..ramadan-excused`), and will:

1. Run `npm run preflight` on the branch head and on two commits chosen
   at random: each must be green on its own.
2. Check each "Done when", and re-run every device check listed, in
   English and Arabic.
3. Diff the behaviour with nothing configured against `main`: no user
   rows, `imsakRule: 'source'`, excused off, alerts off — Today, the Log,
   the widget payload and the notification schedule for a week must be
   the same as `main`'s, outside Ramadan and inside it (apart from the
   features this plan adds to a Ramadan day).
4. Look for: a prayer time that moved; a stored field renamed or removed;
   a string missing from a locale or hardcoded in a component; a raw
   colour, `Left`/`Right` in a style, an `Alert` where a sheet belongs; a
   store read or written outside its one writer; anything from the
   excused store in settings, a log line, a crash context or a
   notification body; religious wording beyond §4.9; a test weakened.
5. Read every *Not verified* and *Differences from the plan* line. An
   honest "not verified" is acceptable; a claim the review cannot
   reproduce is not.

## 8. Deliberately not in this plan

A male/female setting. A per-prayer excused chip (D13). Cycle prediction
or any statistic about the periods. A typed-in count of fasts owed (D12).
Fidya, kaffarah, or any ruling. Eid al-Adha's screen (D3). A Zakat al-Fitr
reminder (D4). Fetching announcements while the app is closed (it needs native
scheduling; T10a says what is done instead). A tarawih log. Crash reports on desktop and web. A rebuild
of `isInTahajjudWindow`. Version bump, release notes and store text —
those belong to the release, after review.
