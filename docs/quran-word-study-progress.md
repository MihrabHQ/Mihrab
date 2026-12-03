# Word study in the Qur'an reader — progress

One entry per task of [quran-word-study-plan.md](quran-word-study-plan.md),
newest last. On `main`.

---

## T1 — Fixtures and the alignment test (2026-12-03)

**What changed for the user.** Nothing.

**Files.**
- `scripts/word-study/pins.json` (new): the repository, the commit, and the
  four files' paths, sizes and SHA-256s; and the located v0.4 file used
  only to make fixtures. The one place the pins are written; T4's
  `wordStudySource.ts` will be tested against it.
- `scripts/word-study/NOTICE.txt` (new): the corpus's notice, which ships
  beside the files in the mirror (T3) and beside the fixtures.
- `scripts/word-study/make-fixtures.js` (new): fetches the pinned files,
  checks each against its size and hash, places the unlocated lines by the
  located v0.4 file, and writes the fixtures.
- `__tests__/fixtures/wordStudy/` (new, made by the script):
  `ayahWordCounts.json` (the corpus's count for every āyah), `samples.json`
  (74 words: Al-Fātiḥah, 2:1–5, and one of each case §2.3 names — two
  stems, both moods, the three `SP:` groups, the gender-less plural, a
  perfect with a subject suffix, `+n:EMPH`, `+VOC`, 37:130:3, 6:150:2 —
  each with its location and its verbatim morphology and meaning lines),
  `lemmas.txt` (22 verbatim lines), `syntax.txt` (54 verbatim graphs),
  `totals.json`, `NOTICE.txt`.
- `src/quran/wordStudy/wordCounts.ts` (new, not yet used by the app):
  `ayahWordCounts(set)` — the count per āyah from the bundled layout, which
  throws on a gap in the positions; `lineOfWord`; `totalWords`. The index
  builder (T4) places lines with it. The plan said "no app change"; this is
  a new pure module nothing imports yet.

**Tests added.** `__tests__/wordStudyAlignment.test.ts` (7): 6,236 āyahs
and 77,429 words in the corpus, one line per word in both line files; the
V2 and the tajwīd layouts each equal the corpus's count on every āyah (the
test lists any that differ — none do); the two layouts agree; every sample
is placed on its exact line by the layout's counts alone; 1:1–7, 37:130
(three words), 2:282 (128 words), the first and last lines; the notice
beside the excerpts is the corpus's.

**Commands run and their result.**
- `node scripts/word-study/make-fixtures.js` — all five files passed their
  size and SHA-256; "words 77429, ayahs 6236, graphs 7373; 74 samples, 22
  lemma lines, 54 graphs".
- `npx jest __tests__/wordStudyAlignment.test.ts` — 7 passed. (The first
  run failed one hand-written expectation: 1:6 is three words, not five.
  The layout was right; the test was corrected.)
- `npm run preflight` — passed (805 suites, 11,685 tests; compiled and
  as-written agree; the F-Droid APK builds). The first run stopped at
  lint on an error already on main: `HomeScreen.tsx`'s `barFade` memo
  listed `desktopLayout`, a module constant, as a dependency (from
  5911e047). Removed from the array; nothing it does changes.

**Checked on a device.** Nothing to check: no change a reader can see.

**Not verified.** Nothing outstanding for this task.

**Differences from the plan and why.**
- Two of phase 0's counts were wrong and are corrected in the plan:
  **7,373** graphs, not 7,374 (the earlier count included the empty piece
  after the file's last `go`); `lemmas.txt` has **1,596 lines for 1,595
  lemmas** — `tabay~ana` is listed twice with two glosses; the plan now
  shows both.
- The fixtures read the located v0.4 file from a third-party copy on
  GitHub (`AhmedSaadi0/quran-words`, Git LFS), pinned by its SHA-256 —
  the corpus offers it only through an e-mail form. It is used to make the
  fixtures and is never shipped or read by the app.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** None.
