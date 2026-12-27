# Hifz revision — progress

Status (2026-12-06): done. Kept for what it explains; the code and the changelog say what is.

One entry per task of `docs/hifz-revision-plan.md`. The table is
`HIFZ_SIM_PRINT=1 npx jest --testPathPattern=hifzSim`.

## R0 — the simulator, and where things stood (2026-12-06)

`tools/hifz-sim/sim.ts`, run by `__tests__/hifzSim.test.ts`. Baseline, on
the page scale with the fewest-pages placement:

| Reader | Pages | Portions | Crumbs | Longest wait | Mean day | Max day | Contiguity | Max rows | Backlog | Bytes |
|---|---|---|---|---|---|---|---|---|---|---|
| Beginner | 3.29 | 10 | 0 | 30 | 0.14 | 0.9 | 0.34 | 2 | 0 | 7055 |
| Juz' Amma | 23 | 52 | 14 | 32 | 0.86 | 1.94 | 0.16 | 5 | 0 | 33575 |
| Learner | 63 | 103 | 22 | 32 | 2.39 | 3.96 | 0.24 | 8 | 0 | 67234 |
| Half hafiz | 292.64 | 298 | 1 | 34 | 10.09 | 10.83 | 0.2 | 12 | 28 | 180463 |
| Full hafiz | 604 | 668 | 31 | 35 | 20.4 | 20.99 | 0.13 | 26 | 55 | 399898 |
| Full, weekly | 604 | 668 | 31 | 31 | 20.36 | 20.95 | 0.01 | 27 | 525 | 195584 |
| Returner | 102.5 | 150 | 26 | 61 | 3.87 | 6 | 0.17 | 13 | 0 | 91526 |
| Irregular | 43 | 80 | 20 | 34 | 2.81 | 3.99 | 0.37 | 8 | 0 | 51489 |
| Scattered | 17.45 | 21 | 1 | 33 | 0.66 | 1.92 | 0.05 | 3 | 0 | 13809 |

What it says: the pages asked for on a day almost never sit together
(contiguity 1–37%), a full ḥāfiẓ is given 26 separate rows, there are
crumbs everywhere, and the blob is 400 KB at 604 pages.

## R1–R5, R7 (days, the 03:00 day), part of R6 and R8 (2026-12-06)

One sitting's work, in the model (`src/quran/hifz.ts`, `hifzPages.ts`) and
the three screens that show it.

- **R1 no crumbs** — the grid joins a surah's piece of a page under a third
  of a page to its neighbour (`CELL_STARTS`). Portions cut at the bare page
  are joined on load and on merge, deterministically (`joinWithinCells`):
  the first keeps its id, the others are tombstoned at their own stamp.
- **R2 rows are runs** — `runsOf`; the Qur'an tab's card, the Hifz page
  (today and the stock), the practise cards, Home's door and the reminder
  all count and show runs. A row opens the whole run; a tick grades it.
- **R3 the rota** — `relayOld`: the old strand in the muṣḥaf's order, a
  share a recitation day, the rotation that moves the least. Run on a
  known mark, a change of cycle or of days, "Start the cycle again", and
  once for stock laid out the old way (`ensureLaid`, `laid: 1`). A page
  that climbs back to the cycle length rejoins its neighbour's day.
  Strands (`strandOf`) order the day: the lesson, then the most overdue,
  recent before old, weak before sound.
- **R4 grades** — `again` is two steps down (30 → 7), daily only on a
  second one running; the sitting's missed ayahs are kept on the portion
  (`missed`), shown in the read-over, and suggest the grade; three
  recitations kept, not thirty.
- **R5 pace** — `hifzPace`, `autoBudget` (the default when no amount is
  set), the pace line and the too-low warning; cycles of 7, 10, 14, 20, 30.
- **R7** — recitation days (`days`), and the Hifz day turns at 03:00.
- **R6, in part** — a run is one sitting within a surah, and "Done" goes
  on to the run's next surah in place; the muṣḥaf is one tap away. The
  verse list still holds one surah at a time.
- **R8, in part** — "N pages behind" with "Start the cycle again". No
  pause, no "rebuild" path yet.

Decisions taken as the plan's defaults (D1 two steps down, D2 automatic,
D3 03:00). D5: the stock is re-laid without a note — not built.

After:

| Reader | Pages | Portions | Crumbs | Longest wait | Mean day | Max day | Contiguity | Max rows | Backlog | Bytes |
|---|---|---|---|---|---|---|---|---|---|---|
| Beginner | 3.29 | 10 | 0 | 31 | 0.12 | 0.76 | 1 | 2 | 0 | 2580 |
| Juz' Amma | 23 | 41 | 0 | 31 | 0.82 | 1.9 | 1 | 3 | 0 | 10519 |
| Learner | 63 | 84 | 0 | 33 | 2.27 | 7.05 | 0.93 | 5 | 0 | 21501 |
| Half hafiz | 292.64 | 297 | 0 | 31 | 10.47 | 13 | 1 | 5 | 0 | 75676 |
| Full hafiz | 604 | 640 | 0 | 31 | 21.82 | 26 | 1 | 7 | 0 | 163495 |
| Full, weekly | 604 | 640 | 0 | 9 | 93.29 | 100.6 | 1 | 15 | 0 | 162835 |
| Returner | 102.5 | 127 | 0 | 61 | 3.74 | 5.64 | 0.97 | 6 | 0 | 32494 |
| Irregular | 43 | 63 | 0 | 33 | 2.7 | 4.58 | 1 | 4 | 0 | 16201 |
| Scattered | 17.45 | 20 | 0 | 32 | 0.63 | 2 | 0.88 | 2 | 0 | 5120 |

Against the targets: contiguity and crumbs met; rows 7 or 8 for the full
ḥāfiẓ (the day's stretch plus weak pages returning alone; it varies by a
row between runs); the blob is 163 KB at 604 pages, against 150; the
Returner's longest wait is the month away plus a cycle.

**Not done:** R6's single list across surahs and per-page grade sheet;
R8's pause and rebuild; R9 (thirty juz' chips, ḥizb, "weakly", "forgot
this"); R10 (the week ahead); D5's note; "continue reading" still moves
when the muṣḥaf is opened from a review (P11).

## R8–R10, P11, D5 (2026-12-06, later)

- **R8** — `pauseHifz` / `resumeHifz` (`pausedAt`: every date moves on by
  the days away); back after more than a cycle the page asks "I still
  hold it" or "I need to rebuild it" (`rebuildStock`: in order from
  tomorrow, a step below the cycle).
- **R9** — thirty juz' chips by their own bounds (`juzSpan`); a stock row
  held offers "It has weakened" and "I have forgotten it"
  (`demotePortions`). **No ḥizb**: the repo has no ḥizb table, and one
  has to be sourced and attributed before it is used.
- **R10** — `weekAhead`, seven bars on the Today card.
- **P11** — a review is its own kind of visit (`ReadingOwner` `hifz`):
  it moves neither "continue reading" nor the khatmah.
- **D5** — `laid` 1 → the note, once; 2 when dismissed or never owed.
- "Done" reads "Next" while the run has another surah to come.

Seen on the Pixel: the note, the week's bars, the held row's sheet, pause
and resume, and "continue reading" unchanged after opening the muṣḥaf
from a review.

**Still not done:** R6 as one list across surahs (a run goes surah by
surah, each on the reader's screen in turn) with a per-page grade sheet;
ḥizb chips (above); R11, by ear, which waits for Recite.

## The rota that moved on the phone, and older builds (2026-12-06, night)

**What happened.** Between 22:41 and 22:59 the maintainer's rota changed:
tomorrow's share went from al-Qāriʿah – al-ʿAṣr to al-Humazah – Quraysh,
and days 5–9 of the cycle were empty. Reproduced exactly in a test: two
adjacent surahs before Juz' 30 (64–65, 65–66 or 60–61 all give it) marked
as known and unmarked again. The marks were the agent's scripted swipes on
the surah grid landing as taps. Nothing was lost; but the rota had been
re-laid for 27 pages and stayed that way for 23.

**The fault it showed.** Taking old stock away did not re-lay the rota.
Fixed (`closeRota`): unmarking, Remove and its Undo lay it again by the
same rule as adding. A mark that is undone now leaves the layout exactly
as it was (`hifz.test.ts`, "a mark that is undone is undone").

**Lesson for testing on the phone:** no flings. Scroll with slow drags
from the screen's edge, where nothing is pressable; tap by test id.

**Older builds (2.42.0) on the same account.** Read from the tag: that
build neither cuts nor joins portions, so there is no tug-of-war over
the grid — what it marks or joins is cut here, once, the same on every
device. What it does do is rebuild the preferences from the fields it
knows, dropping `days` and `pausedAt`, and schedule to 30 days whatever
the cycle. So:

- `rev: 2` marks a copy this build wrote (`updateHifz`). In `mergeHifz`,
  `days` and `pausedAt` come from the side that has the mark when the
  newer side lacks it, and a tie goes to the marked copy.
- intervals longer than the cycle are brought down to it on merge.

Tested with a function that writes what 2.42.0 writes (`through242`):
a round trip loses nothing; a cycle changed on the old device arrives and
the days and the pause stay; what the old device marks whole or joins is
cut to the grid identically on both sides and stays put.

**Not tested:** two real devices on two builds. The above is the old
build's code read and replayed, not the old build run.
