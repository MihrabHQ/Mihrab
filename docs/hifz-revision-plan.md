# Hifz revision: what to recite each day — plan

Status (2026-12-11): done. In the app; the comments in the code cite its sections.

How Mihrab decides what a reader revises, and when. Asked for by the
maintainer on 2026-12-06 ("make it perfect for every scenario"), after the
page scale went in (`src/quran/hifzPages.ts`, commits `2df889f2`,
`f357f4f7`, `151efa6d`).

This plan is written for the agent that builds it. Read `AGENTS.md` and
`CLAUDE.md` first; nothing here overrides them. Keep a progress file,
`docs/archive/hifz-revision-progress.md`, one entry per task.

"Perfect" is not something a plan can promise. What it can do is name
every reader the feature has to serve (§2), say what a good day looks like
for each in numbers (§3), and refuse to call a task done until a
simulation of a year of that reader's use meets those numbers (R0). That
is the standard here.

---

## 1. Where it stands (2026-12-06)

- **Portion** = one page of one surah of the Madinah muṣḥaf, as absolute
  āyah indices. A short surah is one portion; a long one is cut at every
  page turn. Fixed to the Ḥafṣ Madinah pagination whatever muṣḥaf is on
  screen, so two devices cut alike.
- **Schedule** per portion: interval 1 → 3 → 7 → 14 → 30 days, stopping at
  the reader's cycle (7, 14 or 30). `again` → daily, `fine` → next step,
  `fluent` → skips a step.
- **Known long ago** (marked on the grid): straight to the full cycle, each
  page put on the day holding the fewest pages.
- **A day**: everything due, most overdue first, then muṣḥaf order, taken
  until the day's page amount is filled (default 3). The rest is "N more
  tomorrow". Up to four upcoming portions are offered to practise.
- **A review**: one portion, one surah, verse list. Read it over, hide,
  tap each āyah to check, mark missed ones, grade.

### What is wrong with it

| # | Problem | Who it hurts |
|---|---|---|
| P1 | Neighbouring pages of a surah are scheduled apart (al-Muṭaffifīn 1–4 tomorrow, 5–33 the day after). Nobody recites that way. | Everyone with a surah over a page |
| P2 | A page turn can leave a portion of two or three āyahs. | Everyone |
| P3 | "Fewest pages" placement scatters the stock: page 3 of al-Baqarah on Monday, page 4 two weeks later. The traditional cycle goes through the muṣḥaf in order. | Anyone with more than a juz' |
| P4 | Nothing checks that the daily amount can carry the stock. Too low and the backlog grows without a word. | Anyone who grows their stock |
| P5 | After a break, everything is overdue at once and stays a wall. | Travel, illness, exams |
| P6 | `again` sends a portion held for months back to daily after one slip. | Long-time ḥuffāẓ |
| P7 | The āyahs marked "missed" in a review do not inform the grade or the next day. | Everyone |
| P8 | A day of five pages is five separate trips into the reader. | Anyone above a page a day |
| P9 | A full ḥāfiẓ has roughly 700 rows in the stock list and twenty in a day. | Full and near-full ḥuffāẓ |
| P10 | Thirty recitations are kept per portion; at roughly 700 portions that is a large synced blob. | Full ḥuffāẓ, sync |
| P11 | Looking at the muṣḥaf from a review moves "continue reading". | Everyone |

---

## 2. The readers this has to serve

Each is a persona in the simulator (R0). A change that helps one and
breaks another is not done.

1. **Beginner** — ten short surahs, a page and a half in all. Wants it
   simple: a few surahs a day, never a "page".
2. **Learner** — memorising half a page a day with a teacher, 3 juz' held.
   Needs the three traditional strands kept apart: the new lesson, the
   recent (last weeks), the old stock.
3. **Juz' ʿAmma holder** — 23 pages known for years (the maintainer's own
   case). One page a day, thirty-day cycle, no surprises.
4. **Half ḥāfiẓ** — 15 juz', 300 pages. Ten pages a day; thinks in ḥizb
   and juz', not pages.
5. **Full ḥāfiẓ** — 604 pages, a juz' a day or a seven-day cycle (the
   classical division into seven). Wants "Juz' 12 today", one row.
6. **Returner** — had 5 juz', left it for six months. Everything is
   overdue and half of it is weak.
7. **Irregular** — recites four days a week, never on Fridays, twice the
   amount on Sundays.
8. **Scattered** — parts of surahs from classes: al-Baqarah 1–20 and
   255–257, Yā-Sīn, al-Mulk, half of al-Kahf.
9. **Two devices** — phone and tablet, one often offline for a week.
10. **Other riwāyah** — reads Warsh or the IndoPak muṣḥaf; the page on
    screen is not the Madinah page.
11. **Traveller** — crosses time zones; recites after midnight.
12. **Reviser-plus** — has done the day and wants more.

---

## 3. What a good day is, in numbers

The simulator reports these per persona over 365 days. Targets are for a
reader who does what the app asks on the days they said they would.

| Measure | Target |
|---|---|
| Longest any held page waits between recitations | ≤ cycle length + 2 days |
| Pages asked for on a day vs. the reader's amount | within +1 page, never under by more than 1 unless nothing is due |
| Day-to-day spread of the load (old stock) | max day ≤ 1.3 × mean day |
| Contiguity: share of a day's old-stock pages that sit next to another page of the same day in the muṣḥaf | ≥ 90% once the stock is over 5 pages |
| Rows shown for a day | ≤ 7, whatever the stock |
| Portions under a third of a page | 0, except whole surahs |
| After a 30-day break (Returner): days until nothing is more than one cycle late, at 1.5 × the usual amount | ≤ one cycle |
| Two devices, any order of edits and syncs | same state on both; no portion lost or doubled |
| Stored size at 604 pages with full histories | ≤ 150 KB in the Qur'an blob |

---

## 4. The design

### 4.1 Three strands, one list

The traditional structure is the app's own (see the header of
`hifz.ts`): **new**, **recent**, **old**. Today they exist only as
interval values. Make them explicit, derived, not stored:

- **New** — interval 1. Recited every day until it holds.
- **Recent** — interval 3 to 14. Coming round often.
- **Old** — at the cycle length. The stock, cycled in order.

A day is built strand by strand, in this order: everything **new** (never
cut by the amount: a lesson skipped is a lesson lost), then **recent**
that is due, then the day's share of the **old** stock. The amount the
reader sets governs the old strand; new and recent are shown against it
so the total is visible ("Today: 0.5 new · 1 recent · 2 of your 3 pages").

### 4.2 The old stock is a rota in muṣḥaf order (P1, P3)

Replace "the day with the fewest pages" with a **rota**: the old portions,
in muṣḥaf order, divided into as many consecutive runs as the cycle has
recitation days, each run as close to (old pages ÷ days) as the page
boundaries allow, never splitting a surah of under two pages across days.

- Marking new old stock re-lays the rota from tomorrow, keeping what was
  recited in the last cycle from coming due sooner than half a cycle.
- A recitation on its day sets the next due to the same slot next cycle
  (today + cycle), so the rota holds itself.
- A recitation early or late does not drag the slot: the next due is the
  portion's slot in the coming cycle, unless that is under half a cycle
  away, in which case the one after.
- A portion that drops out (`again`) leaves the rota for the recent
  strand and rejoins at its place when it reaches the cycle length again.

This is what gives "Juz' 12 today" for the full ḥāfiẓ and "al-Muṭaffifīn"
as one sitting for everyone else, from one rule.

### 4.3 Rows are runs, not pages (P1, P8, P9)

Storage stays a page per portion: it is what lets one weak page be
rescheduled without its neighbours. **Display and recitation go by run**:
consecutive portions due the same day are one row and one sitting.

- Row name by what it covers: a whole surah ("al-Mulk"), a stretch
  ("al-Baqarah 142–176"), several whole surahs ("al-Ikhlāṣ – an-Nās"), a
  whole ḥizb or juz' when the run is exactly one ("Juz' 30").
- The tick on a row grades every portion in it alike; opening it recites
  it as one sitting (4.6) and grades page by page from the marks.
- The stock list groups the same way: by juz', then surah, collapsed,
  each line showing how much is held and its weakest page.

### 4.4 No crumbs (P2)

A piece under a third of a page joins its neighbour in the same surah
(the larger neighbour if it has two), so a portion is between ⅓ and 1⅓
pages; a whole surah under a third of a page stays whole. Applied in
`hifzPieces`, so marking and the migration agree. Migration is
deterministic like the page cut was: the crumb's āyahs go to the
neighbour, which keeps its id; the crumb's id is tombstoned at its own
stamp + 1; the neighbour takes the earlier due date and the lower
interval of the two.

### 4.5 Grades that fit the Qur'an (P6, P7)

- `fine` — next step. `fluent` — skips a step. Unchanged.
- `again` — **two steps down, not to the bottom**: 30 → 7, 14 → 3, 7 or
  less → 1. A second `again` in a row → 1. A slip on a page held for years
  brings it back in a week, not tomorrow and every day after.
- **The marks suggest the grade.** After a sitting: no āyah missed →
  the sheet opens on `fine` with `fluent` beside it; up to one in ten
  missed → `fine`; more → `again`. The reader can always choose
  otherwise. One tap to accept.
- **Weak comes first.** A portion whose last grade was `again`, or with
  missed āyahs last time, leads its strand the next time it is due, and
  its missed āyahs are shown with a mark in the read-over view.
- Keep the last **8** recitations per portion, and per portion the set of
  āyahs missed last time (P10). Thirty are not used by anything.

### 4.6 A sitting (P8, P11)

One screen for the whole day or for one row:

1. **Read over** — the run, uncovered (built). The muṣḥaf control shows
   its page (built) and does not move "continue reading" (P11).
2. **Hide and recite** — as now, but the run continues across page and
   surah boundaries without leaving the screen. This needs the verse
   list to hold more than one surah during a review: the one structural
   change in the reader (R6).
3. **Check** — tap to reveal, mark missed. Unchanged.
4. **Grade** — suggested from the marks, per page, one confirmation.
5. **Next** — "Next: al-Inshiqāq" goes straight on; "Enough for today"
   leaves the rest due.

Where the Recite feature ships (`docs/quran-recite-plan.md`), step 2–3
can be done by ear: the app follows the recitation and marks the words it
did not hear. Hifz does not depend on it; it is a later door (R11).

### 4.7 The amount, the pace, and the days (P4, P7 persona)

- **Pace line**, always shown in the settings card: "Your stock needs
  about 1.2 pages a day to come round every 30 days. You set 1." With a
  one-tap fix when the amount is too low: raise the amount, or lengthen
  the cycle.
- **Automatic amount** (new default for new users): the amount follows
  the stock — old pages ÷ recitation days, rounded up to a half page.
  A fixed amount stays available and wins when set.
- **Cycle lengths**: 7, 10, 14, 20, 30, and any number from 3 to 60.
  Seven is the classical week; a juz' a day is 30.
- **Recitation days**: a weekly pattern (which days, and a weight for
  each: none, usual, double). The rota's days are recitation days; a day
  off is never "missed".
- **Extra** (Reviser-plus): "One more page" under a finished day pulls
  the next run of the rota forward. It counts: those pages are done for
  this cycle.
- Amounts are shown in the reader's unit: surahs while the stock is under
  three pages (Beginner never sees "page"), pages after, ḥizb/juz' when
  a day is five pages or more. One stored number (pages); three wordings.

### 4.8 Falling behind and coming back (P5)

- **Late is not a penalty.** A portion recited late moves on as if on
  time.
- **Catch-up.** When more than two days' worth is overdue, the day is not
  a wall: the app says how far behind ("9 pages behind") and offers two
  ways on — *Spread it* (the backlog is laid over the coming days at up
  to 1.5 × the amount, most overdue first, the rota resuming where it
  catches up) or *Start the cycle again from today* (re-lay the rota;
  nothing is marked recited). Never silently.
- **Pause.** "Pause revision" stops the clock: no reminders, and on
  resume every due date moves by the days paused.
- **Returner.** After more than a cycle away, resuming asks one
  question: *I still hold it* (re-lay the rota) or *I need to rebuild
  it* (the stock enters the recent strand a run a day, so it is re-earned
  in order rather than faced at once).

### 4.9 Marking and unmarking

Kept: the grid, the juz' chips, "part of a surah", "memorised up to here"
in the reader, the drill offer. Added:

- Juz' chips for all thirty, and ḥizb within a juz' (R9 needs the ḥizb
  table; see §6, D4).
- "I know this, but weakly" on marking: enters the recent strand instead
  of the old one.
- "Forgot this" on a stock line: back to new, without losing its history.

#### Several ranges of one surah (#157, 2026-12-11)

A surah is often memorised in pieces that do not meet, and "part of a
surah" held one piece: marking 20–30 took 1–15 out. The schedule never had
that limit (a portion is a stretch of one page, and two on a page are two
portions); the page's dialog did, by unmarking everything outside the two
fields.

- **A range is the reader's unit, a portion the schedule's.** `surahRanges`
  turns the one into the other: the ayahs of a surah held without a gap are
  one range, however many portions keep them. Nothing is stored for it.
- **The dialog is the surah's ranges** (`HifzRangesSheet`): listed, each
  with Remove; two fields that Add a range beside the others or Take one
  out of them. Growing a range, filling a gap, shortening one and cutting
  its middle are those two verbs. Nothing the fields do not name is touched.
- **What a cut leaves is as known as it was**: both ends keep the schedule,
  the recitations, the day it was memorised and their own share of the
  missed ayahs. A join keeps what was missed in any part of it.
- **The last taking out can be undone** (`restorePortions`): a slip there
  costs weeks of schedule.
- **How well it is known is asked**: "Newly memorised" is recited tomorrow;
  off, it joins the old stock's rota. The page opens on off, the reader on.
- **A tap on a surah partly held opens its ranges.** It used to fill the
  surah in, and ranges entered one by one were gone into it.
- **In the reader**, "Mark part of this surah" on any ayah closes the ayah
  sheet and pushes the Hifz page with the surah's ranges open on the range
  that ayah most likely ends (`rangeEndingAt`); Back is the reader. It was
  first drawn over the ayah sheet, a modal inside a modal: slow to rise
  above the keyboard on the emulator, and not an arrangement a dialog with
  fields has been checked in.
- **The dialog is outside the page's scroll view.** Inside it, with the
  keyboard up, the ScrollView takes a tap anywhere but a field to close the
  keyboard: on the emulator a tap on Add closed the keyboard and added
  nothing. The dialog this replaces was inside it. And once the keyboard
  has lifted the card it stays lifted until the dialog closes.
- **A note for whoever tests it with `adb`:** `input tap` is a touch of no
  length, and the first one after a tap that opens the keyboard is not
  delivered as a press (the next is, and so is `input swipe x y x y 80`,
  which is a touch as long as a finger's). It cost an afternoon.

**The schedule has a stamp of its own** (`HifzPortion.laidAt`). Two
devices, one taking a range out and the other adding old stock before they
sync: laying the rota again restamped every portion whose day moved, and a
portion stamped after its removal outranks the removal (the rule that lets
a recitation survive a removal made elsewhere), so the range came back.
A day the app moves — the rota, the cycle, a pause ended — now sets
`laidAt` and leaves `updatedAt` alone; between two copies with one
`updatedAt` the later-laid is kept; a recitation drops the stamp. A build
before it ignores the stamp, so such a device keeps its own days for the
old stock until it is updated.

#### Further (2026-12-11, later)

- **"Not by heart from here" ends the range**, not the page's portion.
- **Three strengths** on marking: long known (the rota), known but weak
  (`weakInterval`: the recent strand, a week on a thirty-day cycle, the
  pieces laid a day apart), newly memorised (daily).
- **A surah as a line** (`HifzRangeStrip`): on the grid's cell, in the
  dialog, and in the list by surah (`stockBySurah`).
- **A juz' partly held asks** before it is filled in or emptied.
- **A range picked on the page** (`rangePick.ts`, purpose `hifz`):
  "Memorised from here to…", then the ayah it ends on.
- **What is held, as a ground on the muṣḥaf** (`ayahMarks.ts`, `held`):
  under every other mark, 5.5% of the Hifz green by day and 11% by night;
  `prefs.hifzTint`, off unless turned on (a colour under most of a
  hafiz's pages is not something to arrive with an update). Not on the
  verse-by-verse view.
- **The ranges over the ayah sheet: tried twice, not done.** A modal with
  text fields inside the sheet's modal, on Android with the keyboard up,
  takes touches about a keyboard's lift away from what it draws: a press
  on Add, eighty milliseconds long, put the caret in the "To" field.
  One modal with fields has no such fault, so the row pushes the Hifz page.

### 4.10 Things that must stay true

- **Sync.** Every new rule is a pure function of the state and the day.
  Migrations are deterministic (same ids, same stamps on every device).
  The rota is *derived* from the portions and the prefs, never stored, so
  two devices cannot disagree about it. `syncMergeProperties` gains the
  new fields.
- **Storage is additive.** New optional fields only: on a portion
  `missed?: number[]` and `strand?: 'recent'` (the "weakly" flag until it
  graduates); on the state `days?`, `auto?`, `pausedAt?`, `cycle?`
  (`cap` stays readable for old builds).
- **Riwāyah.** The scale stays the Ḥafṣ Madinah page for every reader.
  Row names show the āyah numbers of the muṣḥaf on screen (the mapping
  the review already uses for Warsh). The words "page" and the muṣḥaf
  button mean the reader's own muṣḥaf; the *amount* is still Madinah
  pages, and the settings card says so in one line for those readers.
- **The day** is the device's local date, turning at 03:00 rather than
  midnight, so a recitation after midnight counts for the evening it
  belongs to. A change of time zone never makes a portion due twice or
  skips one: due dates are dates, not instants.
- **Reminders** count what the day asks for in the reader's unit and
  stay silent on a day off, during a pause, and once the day is done.
- **13 locales, RTL, no analytics, F-Droid** — as everywhere. Ranges are
  wrapped so "1–4" does not read "4–1" in Arabic and Urdu (seen on the
  Pixel, 2026-12-06).

---

## 5. Tasks, in order

Each ends with `tsc`, the full jest run, the simulator's table pasted into
the progress file, and a look on the emulator; the phone only when the
maintainer asks. One commit per task. Nothing is pushed without being
asked.

| # | Task | Fixes | Size |
|---|---|---|---|
| **R0** | **The simulator.** `tools/hifz-sim/`: plays a persona (§2) through N days against `src/quran/hifz.ts` — marks, recites with a given reliability, skips days, syncs two copies — and prints the §3 table. Also run as a jest test with thresholds. Run it on today's code first: that table is the baseline every later task has to beat. | — | M |
| R1 | **No crumbs** (4.4), with the deterministic migration and its two-device test. | P2 | S |
| R2 | **Runs as rows** (4.3) in Today, practise, the stock list and the reminder count. Ticking a row grades its pages together. No scheduling change yet. | P1 (display), P9 | M |
| R3 | **The rota** (4.2) and the three strands (4.1). `knownPortion`'s quietest-day rule goes. One-time re-lay for existing stock, deterministic. | P1, P3 | L |
| R4 | **Grades** (4.5): the gentler `again`, missed āyahs kept, grade suggested, weak first, history cut to 8. | P6, P7, P10 | M |
| R5 | **Pace and amount** (4.7): pace line, automatic amount, cycle lengths, the reader's unit. | P4 | M |
| R6 | **The sitting** (4.6): a review that runs across pages and surahs, per-page grading at the end, "Next". Reading position left alone. | P8, P11 | L |
| R7 | **Recitation days** (4.7) and the 03:00 day (4.10). Reminders follow. | Irregular, Traveller | M |
| R8 | **Behind, paused, back** (4.8). | P5 | M |
| R9 | **Marking** (4.9): thirty juz' chips, ḥizb, "weakly", "forgot this". | Half/Full ḥāfiẓ, Returner | M |
| R10 | **A week ahead**: seven small bars on the Hifz page showing the coming days' pages, so the plan can be seen and trusted. | all | S |
| R11 | **By ear** — the door to Recite, only once Recite ships. | — | later |

R1–R2 change what is seen every day and carry little risk; R3 is the
heart and the riskiest (it re-dates everyone's stock once); R6 is the
largest piece of UI.

### What each task must prove

- **R1, R3 (migrations):** two devices holding the same old state reach
  the same new state independently; a device that has not updated merges
  cleanly with one that has, either way round; nothing removed returns.
- **R3:** the simulator's contiguity and spread targets for personas
  3–5 and 8; the maintainer's own stock (Juz' 30, one page a day) comes
  out as thirty consecutive days in muṣḥaf order with no surah under two
  pages split.
- **R4:** a page held 30 days with one slip is back within 7 days and at
  30 again after two clean recitations; two slips in a row make it daily.
- **R5:** for every persona, the automatic amount meets the "longest
  wait" target; a fixed amount that is too low produces the pace warning
  on day 1, not after the backlog exists.
- **R8:** Returner meets the catch-up target; a pause of any length
  changes no order and loses no portion.
- **Every task:** the stored size target at 604 pages; `syncCompleteness`
  and `syncMergeProperties` green; 13 locales in parity.

---

## 6. Decisions for the maintainer

Defaults are what gets built if nothing is said.

| # | Question | Default |
|---|---|---|
| D1 | `again` on old stock: two steps down (plan) or back to daily (today)? | Two steps down |
| D2 | The amount for a new user: automatic, or a fixed 3 pages? | Automatic |
| D3 | The day turns at 03:00, at midnight, or at Fajr (which needs the prayer times and moves daily)? | 03:00 |
| D4 | Ḥizb and rubʿ names need a table the repo does not have. It must be sourced and attributed like the page table. Add it, or stay with juz' and pages? | Add ḥizb only, sourced from the same Madinah muṣḥaf data as `pages.json` |
| D5 | R3 re-dates the whole old stock once. Do it silently on update, or show "Your revision is now in muṣḥaf order — look" once? | Show it once |
| D6 | Does practice within a day of the due date count as the recitation, if the reader says so at the end? | Yes, offered, never assumed |
| D7 | Teacher mode (someone else listens and grades; several students on one device) | Out of scope |

---

## 7. Not in this plan

- Anything that judges tajwīd or pronunciation.
- A model of forgetting fitted to the reader (per-portion ease factors).
  The ladder is simple on purpose: it can be explained in one sentence
  and checked by hand. Revisit only if the simulator shows the ladder
  failing a persona that R4 cannot fix.
- Similar-verse (mutashābihāt) drills. Worth its own plan.
