# Word study in the Qur'an reader — progress

One entry per task of [quran-word-study-plan.md](quran-word-study-plan.md),
newest last. On `main`.

---

## T1 — Fixtures and the alignment test (2026-12-03)

**What changed for the user.** Nothing.

**Files.**
- `scripts/word-study/pins.json` (new; replaced in T3 by
  `src/quran/wordStudy/wordStudySource.ts`): the repository, the commit, and the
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

---

## T2 — Parsers (2026-12-03)

**What changed for the user.** Nothing.

**Files.**
- `src/quran/wordStudy/buckwalter.ts` — the corpus's extended Buckwalter
  table (60 pairs and the space) as `\u` escapes; `toArabic`,
  `lemmaToArabic` (drops the disambiguating digit), `rootToArabic` (`A` is
  the hamza radical, أ). An unmapped character throws.
- `src/quran/wordStudy/tags.ts` — the inventory: 24 prefixes, 34 parts of
  speech, 47 bare features, moods, 14 attached pronouns, 3 SP groups; for
  the treebank, 8 hidden kinds and 7 hidden pronouns, 6 phrase kinds,
  45 relation labels.
- `src/quran/wordStudy/parse.ts` — `parseWordLine` (into the `Segment`
  of §4, glosses attached), `mainStem`, `hasSubjectSuffix` and
  `nodeSegments` (the rule of §2.4), `parseMeaning`, `parseLemmas`,
  `parseSyntax` and `graphAyahs`. Nodes and phrases share one numbering
  from 0 (the corpus's `n1`). Anything outside the inventory or out of
  order throws `WordStudyParseError` with the file and line.
- `__tests__/wordStudyParse.test.ts` — 83 tests on the fixtures: every
  form of §2.3 and §2.4, the known pairs, the subject-suffix rule person
  by person, the excerpt graphs' node counts (6:150:2 the one miss),
  1:1's graph exactly, and 43 malformed inputs that must throw.
- `__tests__/wordStudyParseFull.test.ts` — the same parsers over the whole
  of the four files, against phase 0's totals. Skipped unless
  `WORD_STUDY_DIR` points at the downloaded files.

**Commands run and their result.**
- `WORD_STUDY_DIR=/tmp/mihrab-word-study npx jest wordStudyParseFull` —
  5 passed: 77,429 lines in both word files, 1,595 glossed lemmas
  (`tabay~ana` joined), 488 two-stem words, 4,835 lemmas, 1,642 roots,
  27,462 rootless words, the mood, nūn, `P` and SP counts, 14 pronouns;
  7,373 graphs over 2,436 āyahs, 67 spanning more than one, every word
  reference a real word, 9 hidden kinds, 6 phrase kinds, 45 labels; the
  segment rule right for 34,879 of 34,880 word lines, the miss 6:150:2.
  The first runs stopped on the two forms below; each was looked at in
  the file and the treebank before the parser was changed.
- `npx jest wordStudyParse wordStudyParseFull` — 83 passed, 1 skipped.
- `npx tsc --noEmit`, `npx eslint` on the new files — clean.
- `npm run preflight` — passed (806 suites, 11,768 tests; the F-Droid
  APK builds).

**Checked on a device.** Nothing to check: no change a reader can see.

**Not verified.** Nothing outstanding for this task.

**Differences from the plan and why.** All corrected in the plan.
- **Two attached pronouns.** 11 words end `PRON:x PRON:y`, a verb with
  two objects (فَسَيَكْفِيكَهُمُ, 2:137). The parser takes one or two.
- **A prefix at the end.** Phase 0 said no line breaks the order
  prefixes → stems → suffixes; it had only checked how lines start. Two
  lines end in `l:P+` — فَمَالِ (4:78:30, 70:36:1), the لِ written joined
  to مَا. The treebank gives both three nodes in reading order, so the
  segment stays where it is written. Only `l:P+`, only as the last token,
  is allowed. Every token order in the file was then listed: 16 shapes,
  all covered.
- **Not every stem has a lemma** (`POS:INL`, a bare `POS:PRON 3MP`):
  `lem` and `lemKey` are optional in `Segment`.
- **`lemmas.txt` is not verbs only**: 1,478 of its 1,595 lemmas are
  verbs, the rest names, nouns and a few particles; 15 lines add a third
  column, a one-word English key, which is not used.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** None.

---

## T3 — Mirror (2026-12-03)

**What changed for the user.** Nothing in the app yet. The release
`data-qac-v1` now exists on `MihrabHQ/Mihrab` (not Latest).

**Files.**
- `src/quran/wordStudy/wordStudySource.ts` (new) — the one place the pins
  live (§3.3 placed it in T4; it came forward so the mirror and the
  fixtures read the same pins): repository, commit, directory, the four
  files' names, paths, sizes and SHA-256s; `wordStudyOriginalUrl`
  (pinned commit), `wordStudyMirrorUrl`, `WORD_STUDY_DOWNLOAD_BYTES`.
- `src/config/mirrors.ts` — `MIRROR_TAGS.qac = 'data-qac-v1'`.
- `scripts/word-study/source.js` (new) — reads those pins out of the
  TypeScript for the scripts.
- `scripts/word-study/pins.json` — removed. `make-fixtures.js` reads the
  pins through `source.js`; the v0.4 reference, used only there, is a
  constant in that script. The fixtures rebuild byte-identical.
- `scripts/mirror/build-mirror.js` — `mirrorQac()`: fetches each file at
  the pinned commit, stops on any size or hash mismatch, writes the four
  files, `NOTICE.txt` (`scripts/word-study/NOTICE.txt`, verbatim) and
  `manifest.json` (`{ v, repository, commit, files: [{ name, bytes,
  sha256 }] }`). `MIRROR_ONLY=qac` builds it alone; a full run includes
  it. The publish commands are in the script's header, as §3.1 asks.
- `__tests__/wordStudySource.test.ts` (new) — the scripts read exactly
  the app's pins; the mirror URL; the original URL names the commit.

**Commands run and their result.**
- `gh release view -R MihrabHQ/Mihrab` before: Latest is `v2.41.0`;
  `data-qac-v1` did not exist.
- `MIRROR_ONLY=qac node scripts/mirror/build-mirror.js` — six files in
  `/tmp/mihrab-mirror/data-qac-v1`; the four data files' SHA-256s equal
  the pins; `NOTICE.txt` equals the repository's.
- `gh release create data-qac-v1 -R MihrabHQ/Mihrab --latest=false --title
  "Data mirror: data-qac-v1" --notes "…"` and `gh release upload
  data-qac-v1 … /tmp/mihrab-mirror/data-qac-v1/*` — exit 0.
  https://github.com/MihrabHQ/Mihrab/releases/tag/data-qac-v1
- `gh release list` after: Latest is still `v2.41.0`; the new release is
  not a draft or a prerelease and has 6 assets.
- Every asset fetched back with `curl -L` from
  `https://github.com/MihrabHQ/Mihrab/releases/download/data-qac-v1/<name>`
  — all 200, all six SHA-256s equal to the built ones.
- `npx jest wordStudySource` — 3 passed.
- `npm run preflight` — passed (11,771 tests; the F-Droid APK builds).

**Checked on a device.** Nothing to check.

**Not verified.** Nothing outstanding for this task.

**Differences from the plan and why.**
- `wordStudySource.ts` was written here instead of in T4, and
  `pins.json` was dropped, so the pins exist once.
- `manifest.json` also names the repository, beside `v`, `commit` and
  `files`. The app never reads it (§3.3); it is for a person looking at
  the release.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** None.
