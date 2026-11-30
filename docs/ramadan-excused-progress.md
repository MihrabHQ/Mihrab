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
