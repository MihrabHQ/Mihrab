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

---

## T4 — Store, job and hook (2026-12-03)

**What changed for the user.** Nothing they can reach yet: nothing in the
app starts the download until the Words tab (T6). Once the set is on the
device, Settings → Downloads lists it with its size and Delete (and
Continue while it is unfinished), and the strip and notification name it.

**Files.**
- `src/quran/wordStudy/indexBuild.ts` (new) — `buildWordStudyIndex`:
  pure. Walks the surahs with the muṣḥaf's per-āyah counts; refuses, before
  handing out a surah, a total that is not 77,429, a file whose line count
  differs, or a graph naming a word the muṣḥaf lacks. Per surah: each
  āyah's word records `{ m, s, n? }` and the indices of the graphs it owns
  words in (a graph kept once per surah file). `roots`: places in muṣḥaf
  order with lemma indices. `totals` for the checks.
- `src/quran/wordStudy/wordStudyStore.ts` (new) — the files under
  `wordstudy/src`, the index under `wordstudy/idx/v1`, `meta.json` written
  last and naming the version and the commit; `downloadWordStudy` (each
  missing file to `.part` through `fetchPinned`, mirror once then the
  original three times, moved into place; then the index, a surah at a
  time with a pause between; progress in hundredths, files to 60);
  `hasWordStudy`, `hasWordStudyFiles`, `wordStudySurah` (six kept in
  memory), `wordStudyAyah`, `wordStudyRoots`, `wordStudyStats`,
  `deleteWordStudy`, `subscribeWordStudy`. Unreachable hosts end the run as
  interrupted, offered again; wrong bytes as a failure with the reason.
- `src/quran/wordStudy/useWordStudy.ts` (new) — `useWordStudy(surah,
  ayah)` → `{ state, words, graphs }`, re-read when the set changes;
  `rebuildWordStudyIfNeeded`, once per launch, queues the job when the
  four files are there and the index is not current (no download).
- `src/quran/quranDownloadManager.ts` — `{ kind: 'wordStudy' }` through
  the job type, the notification text (the riwayah wording: a name and
  what happened to it), the display name, dispatch, the space check,
  the first progress, identity, the resume note, and dropping that note
  once the set is whole.
- `src/quran/QuranDownloadStrip.tsx`, `src/screens/QuranDownloadsScreen.tsx`
  — the strip's two names; the Downloads row beside the word meanings row.
- `src/i18n/locales/*.json` — `downloads.wordStudy`, `downloads.wordStudySub`,
  `downloads.wordStudyUnfinished`, `wordStudy.doneBody`, in all 13.
- `scripts/word-study/check-index.js` (new) — fetches and checks the pinned
  files (`make-fixtures.js`), then runs the two full-file suites.
- `jest.setup.js` — the in-memory `fs.unlink` now removes a directory with
  everything under it, as the platform's does; the stores delete by folder,
  and the mock had made that untestable.
- Tests: `wordStudyIndex.test.ts` (12, on the corpus's first 65 words —
  `__tests__/fixtures/wordStudyExcerpt.ts`), `wordStudyStore.test.ts` (13:
  mirror, original after wrong bytes, nothing kept when no host has the
  file, unreachable = interrupted, resume with only the missing files and a
  wrong one refetched, cancel, a short file stops the build, version and
  commit changes rebuild without the network, once per launch, through the
  manager, the resume note after a restart, delete),
  `wordStudyIndexFull.test.ts` (whole files, gated);
  `downloadManagerStability.test.ts` gains the job in its random runs.

**Commands run and their result.**
- `node scripts/word-study/check-index.js` — the fixtures rebuilt
  byte-identical; 10 passed: 114 surahs, 77,429 words, 1,642 roots, 488
  two-stem words, 7,373 graphs, 2,436 āyahs with graphs (none outside
  surahs 1–9 and 59–114), 34,880 word lines with only 6:150:2 unexplained,
  رحم at 339 places in 62 surahs. The index is **13.9 MB**.
- `npx jest wordStudyStore wordStudyIndex downloadManagerStability` —
  45 passed. (Two of my own expectations were wrong on the first run and
  were corrected: هدي has three places in the excerpt, not four; and the
  size check needed the mock to delete folders, above.)
- `npx tsc --noEmit`, `npx eslint` on every changed file — clean.
- `npm run preflight` — passed (11,796 tests; the F-Droid APK builds).

**Checked on a device.** Not yet: nothing in the app starts the job
before T6. T6 records the first run on the emulator and the iPhone
simulator — the `mv` of each file, reading the 2.6 MB file, and how long
the index takes to build on a phone.

**Not verified.** The job on a device (above).

**Differences from the plan and why.**
- The index is 13.9 MB, not the plan's "about 15 MB" for files and index
  together: with the files it is 19.3 MB on the device. The space check asks
  for 25 MB (plan corrected). The offer's "About 5 MB" (§5.8) is the
  download and stays true; the Downloads row shows what is on the device.
- `WordRecord.n` is the treebank's own node count for the word, not the
  rule's (the plan's wording read as the rule's, which would make the
  comparison it exists for always agree). Segments are named when the two
  are equal.
- The notification reuses the riwayah download's sentences with the set's
  name, and the strip the tafsir strip's; only four strings are new.
- An index of an older version is rebuilt through the download manager,
  so its progress shows in the strip and the shade like any other run; it
  fetches nothing that is on the device.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** The four new strings in the eleven
locales other than English and Swedish — `downloads.wordStudy` ("Word
meanings and grammar"; Arabic "صرف الكلمات وإعرابها", chosen so it does
not repeat "معاني الكلمات", the name of the QuranEnc set beside it),
`downloads.wordStudySub`, `downloads.wordStudyUnfinished`,
`wordStudy.doneBody`.

---

## T5 — Privacy, sources, attribution (2026-12-03)

**What changed for the user.** Settings → Attributions lists "Word
meanings, roots and grammar (downloaded, not bundled)" — Quranic Arabic
Corpus · © 2011 Kais Dukes · GNU GPL — linked to corpus.quran.com, beside
the QuranEnc word meanings. The privacy policy and the store description
name the download.

**Files.**
- `PRIVACY_POLICY.md` — English and Swedish: in "Quran content, on
  request", the word study download, from Mihrab's own GitHub release or,
  failing that, the corpus's repository on `raw.githubusercontent.com`.
  Effective date 2026-12-03 in both.
- `scripts/copy/store/full.en.txt` — "word grammar" in the list of what is
  downloaded when asked; `node scripts/build-copy.js` rewrote
  `fastlane/metadata/android/en-US/full_description.txt`,
  `fastlane/metadata/ios/en-US/description.txt` and
  `branding/store/mihrab-play-store-listing.csv`.
- The site's privacy card already says "and the downloads you ask for"
  without listing them; unchanged.
- `docs/data-sources.md` — a line under "Where things stand", and a
  section: the four files with sizes and hashes, mirror and original,
  the terms, and what was looked at and left out (plan §2.1, §2.5, §2.6).
- `src/screens/settings/pages/AttributionsSettingsScreen.tsx` and
  `attributions.wordStudy` in all 13 locales.
- `__tests__/networkHosts.test.ts` — `corpus.quran.com` as a link the app
  opens and never fetches. No new fetched host: `github.com` and
  `raw.githubusercontent.com` were already in the policy.

**Commands run and their result.**
- `node scripts/build-copy.js` — wrote the three store files; `--check`
  runs in preflight.
- `npx jest networkHosts` — 30 passed. `npx tsc --noEmit` — clean.
- `npm run preflight` — passed (11,797 tests; the F-Droid APK builds).

**Checked on a device.** Not yet; the Attributions row is checked with
T6's device run.

**Not verified.** The row on a device (above).

**Differences from the plan and why.**
- The credit at the foot of the Words tab and of the root page (§3.4)
  comes with those surfaces, in T6/T11 and T10.
- No `CHANGELOG.md` line yet: a credit for a feature nobody can reach is
  not news. The feature's line, with the credit, comes with T6.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** `attributions.wordStudy` in the eleven
locales other than English and Swedish.

---

## T6 — The word card in the āyah sheet (2026-12-03)

**What changed for the user.** On Ḥafṣ, the āyah sheet has a fourth tab,
**Words**. Before the set is on the device it says what it is ("The
meaning, root and grammar of every word, from the Quranic Arabic Corpus.
About 5 MB.") and has a Download button; the download's progress shows in
place, and a failure says why with "Try again". Once it is here, a tap on a
word of the āyah at the top of the sheet washes it and opens the word card
under the āyah: the word in the page's font, its meaning as the corpus
writes it, a button that reads it, and a chevron. Expanded: the root
(spaced) and how many places it occurs, the lemma and its gloss, and the
grammar in words. Tapping the word again, or moving to another āyah, puts
the card away; the medallion selects nothing; in the Tajweed tab a tap
still reads the word, and now also selects it. In Arabic the card shows
the root where the meaning would be, no English at all, opens expanded,
and uses the traditional terms. `CHANGELOG.md` has the line.

**Files.**
- `src/quran/wordStudy/labels.ts` (new) — `tagKey` (`w:CONJ` → `w_CONJ`,
  `(IV)` → `IV`: a colon is i18next's namespace separator), `labelKeys`,
  `stemLine` (part of speech, then aspect, mood, voice or a whole
  participle, verbal noun, form, person, gender and number, case,
  indefinite, SP group), `wordGrammar` (stems, prefixes, endings,
  attached pronouns), `spacedRoot`, `wordRoots`, `isolate`.
- `src/quran/wordStudy/WordCard.tsx` (new), `src/quran/wordStudy/WordsPanel.tsx`
  (new: the tab's offer, progress, failure, and "tap a word" once here).
- `src/quran/tajweed/TajweedAyahGlyphs.tsx` — `markedPosition` and
  `markColor` wash one word, through the native run's `w` and, on the
  `<Text>` path, a nested run (only when a word is marked; the line still
  joins with its no-break space); `TajweedWordGlyph` takes `glyphs`, so
  the card draws the word in plain ink when the page is plain.
- `src/quran/mushaf/AyahActionSheet.tsx` — `wordStudyOffered` (not in the
  browser, Ḥafṣ, page fonts), the tab, the selection (reset with the
  āyah), the card under the āyah, the panel.
- `src/quran/quranTypes.ts`, `quranState.ts` — `AyahSheetPanel` gains
  `'words'`, coerced (an older app reads it as `none`).
- Locales, all 13: `wordStudy.tab`, `offerBody`, `tapAWord`, `grammar`,
  `with`, `ending`, `attached`, `root`, `rootPlaces` (with each locale's
  plural forms), `lemma`, `listen`, `showMore`, `credit`; and the grammar
  labels — 34 parts of speech, 24 prefixes, 47 features (persons reused
  for attached pronouns), 2 moods, 3 SP groups, the nūn, the vocative,
  the subject pronoun, the two participles — in English and Arabic, and
  in English in the other eleven until T11.
- Tests: `wordStudyLabels.test.ts` (21: every tag has a label in every
  locale, every Arabic label is Arabic, the lines read in order, no raw tag
  for any excerpt word), `wordStudySheet.test.tsx` (13: the card, Arabic,
  no gloss in Arabic, the tab before, during and after a download and on
  failure, the wash, the sheet's wiring); `ayahSheetPanel.test.ts` keeps
  `words`.

**Commands run and their result.**
- `npx jest wordStudyLabels wordStudySheet ayahSheetPanel localeParity` —
  all passed. `npx tsc --noEmit`, `npx eslint` on the changed files — clean
  (three inline-style warnings in `AyahActionSheet.tsx` are older).
- `npm run preflight` — passed (11,831 tests; the F-Droid APK builds).

**Checked on a device.** Android emulator (`Medium_Phone_API_36.1`),
"Mihrab test" (`com.prayer_times.t16`, `githubBeta`, arm64), installed for
the main user; the muṣḥaf fonts copied in from the debug app's data rather
than downloaded again. Screenshots in
`~/Downloads/mihrab-ramadan-review/word-study/`.
- The tab on 1:5 (the four tab labels fit); the offer; **the download**:
  tap at 22:16:43, index written 22:16:53 — files and the whole index in
  about ten seconds. On disk: the four files at their pinned sizes, 114
  surah files, `meta.json` with the commit; 5.2 MB and 15 MB of disk
  blocks (the index is 13.9 MB). Settings → Downloads: "Word meanings and
  grammar · 19.1 MB". Delete: the folder gone, the row gone. Downloaded
  again from the tab, in Arabic.
- The card: إِيَّاكَ ("You Alone"; a pronoun, no root row; lemma; "Personal
  pronoun · 2nd person masculine singular"); نَعْبُدُ ("Root ع ب د · 275
  places", "Lemma عَبَدَ “to worship”", "Verb · imperfect · 1st person
  plural"); 22:8 بِغَيْرِ ("Root غ ي ر · 154 places", "Noun · masculine ·
  genitive", "With: the preposition بِ"). The wash on the tapped word;
  tapped again, the card goes; the medallion, nothing; Next ayah, cleared.
  The Tajweed tab: a tap played the word (a new MediaPlayer for the app in
  `dumpsys audio`) and selected it.
- Arabic: the offer and its button at the start of the line; the card
  opened expanded, the root in place of the meaning, "فعل · مضارع · متكلّم
  جمع", "الجذر ع ب د · 275 موضعًا".
- Settings → Attributions: the row and its credit line.
- **Found and fixed on the device:** (1) "Root ع ب د · 275 places" drew as
  "Root 275 · ع ب د places" — the spaced letters took the number into
  their run; the root and the lemma are now set in a first-strong isolate.
  (2) In Arabic the lemma's English gloss still showed, its quotes turned
  round; it is now hidden in Arabic, as the meaning is, and isolated
  elsewhere.
- The test app was put back in English. The emulator's clock was not
  touched (`auto_time` 1).
- iPhone 17 simulator (iOS, Debug build, Metro), the app in Arabic: the
  features offer dismissed, the Words tab's offer, Download at 22:32:04,
  ready at 22:32:18 (a Debug build's JS is slower); نَعْبُدُ in the sheet:
  washed, the card open with "الجذر ع ب د · 275 موضعًا", "المدخل المعجمي
  عَبَدَ" with no English gloss, "فعل · مضارع · متكلّم جمع", the credit.

**Not verified.** Urdu, and the largest text size — with T9's device
checks, where the verse view's blocks are the part that can overflow.

**Differences from the plan and why.**
- Until T5's root page exists (T10), the card's root row is text, not a
  button.
- The grammar labels are English in the eleven other locales for now
  (§5.7 allows it; T11 translates them).
- In Arabic the lemma's English gloss is hidden too, not only the meaning:
  the same reason (§5.1).
- The wash is the accent at 20% (`accentSolid` + `33`), not
  `palette.accentBg`: that can be a platform colour object, which the native
  line's run cannot take.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** Every new `wordStudy.*` string except
the grammar labels in the eleven locales other than English and Arabic
(those are English placeholders until T11): the Arabic grammar terms
especially — `wordStudy.pos.*`, `pre.*`, `f.*` (the verb forms are given by
their patterns, "على وزن أَفْعَلَ"), `mood.*`, `sp.*`, `part.*`,
`deriv.*` — and the Arabic name of the set's heading, "الصرف".

---

## T7 — The tapped word, from the muṣḥaf (2026-12-04)

**What changed for the user.** With word study on the device and the
Words tab the one the sheet keeps open, a tap (or, with the word reader
off, a hold) on a word of the page opens the āyah sheet on that word: the
word washed in the sheet's āyah and its card showing. With any other tab,
or none, the sheet opens exactly as before. A tap inside the sheet selects
a word in every tab, as in T6.

**The decision.** The plan had every tap on a word open its card. The
maintainer asked whether that would turn a tap meant for the āyah into
word details; three ways were set out and he chose the second: only with
the Words tab open. The plan (§5.2) now says so.

**Files.**
- `src/quran/MushafTextPageSurface.tsx` — the tap and the hold pass the
  word's position (`tappedWordPosition`: none for the medallion); without
  one the handler is called with two arguments, as it always was.
- `src/quran/mushafReaderCore.tsx` — `AyahSelection` carries an optional
  `word`; `openSelection(ref, page, word?)`.
- `src/quran/MushafPhoneReader.tsx`, `MushafSpreadReader.tsx` — the page
  prop's type, and `word={core.sheetSelected.word}` to the sheet.
- `src/quran/mushaf/AyahActionSheet.tsx` — `word?: number`; an effect,
  after the one that clears the word on each āyah and each opening, that
  selects it when the sheet is open, the Words tab is the kept one, the set
  is ready, and the āyah shown is the one tapped.
- `__tests__/wordStudyFromPage.test.ts` (7).

**Commands run and their result.**
- `npx jest wordStudyFromPage mushafTapSelects mushafRenderChurn
  mushafNativeLine wordStudySheet` — 65 passed (the render-churn test had
  pinned the two-argument call; the handler keeps that call when there is
  no word). `npx tsc --noEmit` — clean.
- `npm run preflight` — passed (11,838 tests; the F-Droid APK builds).

**Checked on a device.** Android emulator, "Mihrab test", Al-Fātiḥah:
with the Words tab kept, a tap on نَعْبُدُ on the page opened the sheet on
1:5 with "we worship," in the card (collapsed); Next ayah (1:6), no card;
Previous ayah, back on 1:5, the tapped word's card again; the Translation
tab kept, the sheet closed and the same word tapped: the sheet opened on
1:5 with no card; a tap on the word inside that sheet still opened it.

**Not verified.** The spread reader (a tablet or a wide window) on a
device; its wiring is the phone reader's line for line and is in the test.

**Differences from the plan and why.** Only with the Words tab kept (the
maintainer's choice, above). Stepping back to the tapped āyah shows its
word again; stepping anywhere else shows none.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** None.

---

## T8 — The word reader's chip (2026-12-04)

**What changed for the user.** With the word reader on and word study on
the device, a hold on a word of the page shows, as the finger lifts, a
chip at the foot of the reader for four seconds: the word in the page's
font and its meaning (in Arabic, its root), and ›. It shows whether or not
the word played. A tap on it opens the āyah sheet on that word with its
card, whatever tab the sheet keeps — the maintainer agreed (2026-12-04)
that a word picked from the chip is a word asked for. It goes with its
timer, the next hold, or the sheet opening. When a release plays nothing
the word reader's notice says why first, and the chip follows it.

**Files.**
- `src/quran/audio/wordReader.ts` — `onWordReaderRead(fn)` (once per hold
  on the page, when the finger lifts, with the word; returns its
  unsubscribe), `subscribeWordReaderSilent(fn)` (beside the notice's own
  slot), `hold(word, source)` with `source` `'page' | 'sheet'`; no UI and
  no word-study import, as §5.3 asks.
- `src/quran/tajweed/TajweedAyahSection.tsx` — `speakWord` holds with
  `'sheet'`: a word the sheet reads must not put a chip on the page under
  the sheet.
- `src/quran/wordStudy/WordReaderChip.tsx` (new) — Ḥafṣ, not in the
  browser; looks the word up through `wordStudyAyah`; waits out
  `NOTICE_MS` after a silence; `CHIP_MS` 4,000. No new strings: the root
  line and the hint are the card's.
- `src/quran/MushafPhoneReader.tsx`, `MushafSpreadReader.tsx` — the chip,
  beside the sheet, opening it through `core.openSelection`.
- `src/quran/mushafReaderCore.tsx`, `mushaf/AyahActionSheet.tsx` —
  `wordAsked` beside `word`: the sheet opens on an asked-for word whatever
  its tab.
- Tests: `wordReader.test.ts` (+4: told once per hold, even silent; never
  for the sheet's word or a cancelled hold; silence beside the notice),
  `wordStudyChip.test.tsx` (6), `wordStudyFromPage.test.ts` (the asked
  word).

**Commands run and their result.**
- `npx jest wordReader wordStudyChip wordStudyFromPage` — all passed.
  `npx tsc --noEmit` — clean; `npx eslint` — no new warnings.
- `npm run preflight` — passed (11,848 tests; the F-Droid APK builds).

**Checked on a device.** Android emulator, "Mihrab test": the word reader
switched on in Settings › Quran (off again afterwards); a hold on
ٱلرَّحِيمِ in 1:1 — the chip "ٱلرَّحِيمِ the Most Merciful. ›" at the foot,
over the page bar; held again and the chip tapped — the sheet opened on
1:1 with "the Most Merciful." in the card, with the Translation tab the
kept one.
- While finding the setting, a back key left the test app and two taps
  reached the emulator's other Mihrab install (its Today card); nothing was
  changed there.

**Not verified.** The notice-then-chip order on a device (it needs a word
with no timing or no audio and no connection); it is covered by the test.
The spread reader on a device.

**Differences from the plan and why.**
- "Dismissed by a tap elsewhere": a tap on the page opens the sheet, which
  hides the chip; a tap on the chrome does not. Its timer is four seconds.
- The chip opens the word whatever the sheet's tab (`wordAsked`), as
  agreed.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** None.

## T9 — Word by word in the verse view (2026-12-04)

**What changed for the user.** The verse view's header has a "Word by
word" switch (Ḥafṣ, page-font riwayah, not in the browser). On, each āyah
is drawn as blocks: the word in the page's own font, and under it its
meaning or its root, flowing right to left and wrapping in every app
language; the end medallion is the last block. The basmalah of a surah's
first āyah stands on its own line above. A tap on a block opens the āyah
sheet on that word, card open. The word being recited is washed. Turning
it on without the set asks first, in the app's sheet ("Download and turn
on"), and queues the download in the download manager. Settings › Quran,
with verse by verse on, has "Under each word": Automatic (the root in
Arabic, the meaning otherwise), Meaning, Root. Off whatever the switch
says: a hidden or Hifz-review āyah, another riwayah's own text, an āyah
whose set is not ready (drawn as before).

**Files.**
- `src/quran/wordStudy/textWords.ts` (new) — `textWords` cuts the bundled
  text into the corpus's words (pause marks join the word before; 37:130's
  join); null when the counts differ. `basmalahOf`.
- `src/quran/wordStudy/AyahWordBlocks.tsx` (new) — the blocks; glyphs when
  the page words match the corpus count and no font failed, otherwise the
  text words, otherwise the āyah as before. Memoised on everything but
  `fallback`.
- `src/quran/tajweed/TajweedAyahGlyphs.tsx` — `PageWordGlyph`, shared with
  `TajweedWordGlyph`.
- `src/quran/wordStudy/wordStudyStore.ts`, `useWordStudy.ts` —
  `wordStudyAyahCached`: a list row mounts with what is in memory, not a
  frame of the plain āyah first.
- `src/quran/quranTypes.ts`, `quranState.ts` — `wordByWord` (false),
  `wordByWordLine` ('auto').
- `src/screens/quran/TranslationSurahScreen.tsx` — the switch, the ask,
  the blocks in `renderAyah`, the sheet opened on the word.
- `src/screens/settings/QuranCard.tsx` — "Under each word".
- 13 locales: `wordStudy.wordByWord`, `downloadAndShow`, `underEachWord`,
  `lineAuto`, `lineAutoSub`, `lineMeaning`, `lineRoot`.
- Tests: `wordStudyTextWords.test.ts` (5: every one of the 6,236 āyahs
  cuts to the corpus's count), `wordStudyBlocks.test.tsx` (16).

**Commands run and their result.**
- `npx tsc --noEmit` — clean; `npx eslint` — no new warnings.
- `node tools/compiler-report.js --update` — records `AyahWordBlocks`'s
  `'use no memo'` (it reads `findPageForAyah`'s cache while rendering, as
  `TajweedAyahGlyphs` does).
- `npm run preflight` — passed (11,869 tests; the F-Droid APK builds).

**Checked on a device.** Android emulator, "Mihrab test":
- English: Al-Fatihah as blocks, the first word at the right, the meaning
  under each word, ① last; a tap on ٱللَّهِ opened the sheet on 1:1 with
  "(of) Allah," in the card.
- Arabic: right to left, roots under the words (Automatic); a tap on
  ٱلرَّحِيمِ opened the sheet on it, root ر ح م.
- Urdu: right to left, English meanings (Automatic).
- Afterwards verse by verse off again, the switch off, the language English.

iPhone 17 simulator (Arabic): the blocks right to left with roots; a tap on
a block opened the sheet on 1:1, root ر ح م. The switch's label touched the
switch there (the row had no gap), fixed with `gap: SPACING.md` and seen
again. Verse by verse and the switch off again afterwards.

**Cost (§5.4).** Al-Baqarah, verse view, twelve 250 ms swipes, `dumpsys
gfxinfo`, emulator (arm64, Apple Silicon):

| | janky frames | 50th | 90th |
|---|---|---|---|
| blocks off (two runs) | 30.1 %, 33.1 % | 32–34 ms | 48 ms |
| blocks on (three runs) | 40.6 %, 42.2 %, 46.6 % | 40–42 ms | 53–61 ms |

The emulator drops frames with the blocks off too, so these numbers do not
say whether a phone does. The blocks add about a third more janky frames
and 8 ms at the median. The phone measurement is still to be made: the
Pixel was not connected.

**Not verified.**
- The lit word during recitation on a device (covered by the tests).
- The scroll on a phone (above).
- The ask sheet on a device: the set was already on both devices.

**Differences from the plan and why.**
- None in behaviour. The `GlyphLine` path (§5.4) is not built: the plan
  builds it only if a measurement says so, and the emulator alone cannot.

**For the maintainer to decide.** Whether the phone measurement decides
the `GlyphLine` path, or the emulator's relative cost is enough to build it.

**Strings needing native review.** The seven new keys in the eleven
languages other than English and Arabic.

## T10 — Roots (2026-12-04)

**What changed for the user.** Every root has a page, its letters spaced
in the header (ر ح م). On it: "339 places in 62 surahs"; the root's forms
as chips, most places first ("رَحِيم 116"), a tap showing only that form's
places and a second tap all of them; then every place, grouped by surah
("Al-Baqarah · 20 places"): the reference, the word, its meaning (not in
Arabic, as the card does not show it there), and the āyah around the word
with the word marked. A tap opens the reader at that āyah. Two ways in:
the word card's root line ("Root ر ح م · 339 places ›", now a button that
closes the sheet and opens the page), and the Qur'an tab's search — three
or four Arabic letters that are a root give a row above the text results.
Without the set the page says what it is and offers the download.

**Files.**
- `src/quran/wordStudy/rootPage.ts` (new) — `rootForQuery` (folded as
  `normalizeArabic` folds, spaces dropped, 3–4 letters; two keys that fold
  together keep the one with more places), `rootForms`, `rootSections`,
  `excerptAround`, `bareWord`.
- `src/screens/quran/QuranRootScreen.tsx` (new) — the page: a
  `SectionList`, rows reading their surah's index and bundled text only
  when drawn.
- `src/navigation/types.ts`, `RootNavigator.tsx`, `resumeWhereLeft.ts` —
  the route `QuranRoot { root }`, titled with the spaced root, restorable.
- `src/quran/wordStudy/WordCard.tsx` — `onRoot`: the root line as a
  button where the sheet can navigate.
- `src/quran/mushaf/AyahActionSheet.tsx` — `onRoot` closes the sheet and
  pushes the page (`StackActions.push`, see below).
- `src/screens/QuranScreen.tsx` — the search row.
- 13 locales: `wordStudy.rootSummary`, `wordStudy.rootInSurahs_*` (each
  language's plural forms).
- Tests: `wordStudyRootPage.test.tsx` (13), `wordStudySheet.test.tsx` (+1,
  the root button), `compiledScreensTour.test.tsx` (the page).

**Commands run and their result.**
- `npx tsc --noEmit` — clean; `npx eslint` — no new warnings.
- `npm run preflight` — passed (11,884 tests; the F-Droid APK builds). Its
  first run failed on locale parity: Arabic's "one" form had no
  `{{count}}` ("في سورة واحدة"); it is "في {{count}} سورة", as
  `rootPlaces_one` is.

**Checked on a device.**
- iPhone 17 simulator, Arabic: رحم pasted into the search — the row
  "الجذر ر ح م · 339 موضعًا" above the 50 text results; the page: "339
  موضعًا في 62 سورة", nine chips, the rows with the word marked; the
  رَحْمَة chip narrowed it to 2:64, 2:105…; 2:64 opened the muṣḥaf at
  page 10; a tap on وَرَحْمَتُهُۥ there, then the card's root line, opened
  the page again, and back returned to page 10. A tap on عَلَيْكُمْ showed
  a card with no root line, as it should.
- Android emulator, "Mihrab test", English: ٱللَّهِ in 1:1, the card's
  root line "Root أ ل ه · 2851 places" opened its page — "2851 places in
  86 surahs", three chips, Al-Fatihah · 2 places, Al-Baqarah · 289
  places; thirty fast flings reached 3:4 with every row drawn. Twelve
  250 ms swipes: 38 % janky frames, 40 ms at the median (the verse view
  on the same emulator: 30–33 % with no blocks).
- Afterwards the emulator's sheet tab back on Translation, which it was.

Fixed while checking:
- On iOS the list started under the see-through header:
  `contentInsetAdjustmentBehavior="automatic"`, as the other pushed lists.
- The surah heading read "4 · الفاتحة .1" in Arabic — a number and a full
  stop move to the far end of a right-to-left line. It is now the name and
  its count of places ("الفاتحة · 4 مواضع"), no number.
- The word heading a row carried its pause mark ("وَرَحْمَةٌۭ ۖ"):
  `bareWord` drops it there; the āyah below keeps it.
- From a reader opened from a root's page, the card's root line went
  back to that page and closed the reader (`navigate` returns to a route
  already in the stack). It pushes now, and back returns to the reader.

**Not verified.**
- Urdu on a device (the summary orders the words differently there:
  "62 سورتوں میں 339 مقامات"); the Arabic and English pages were seen.
- The search row on Android: the emulator's input cannot type Arabic.
- The page without the set, on a device (covered by the test).

**Differences from the plan and why.**
- A row shows a stretch of the āyah around the word (six words each side,
  with …), not the whole āyah: 2:282 is 128 words, and the marked word
  must be in view. Where the text cannot be cut into the corpus's words
  the whole āyah is shown, unmarked, in three lines.
- The surah heading carries the count of the root's places in it.
- The search row needs Ḥafṣ as well as the set (§5: the positions are
  Ḥafṣ's words).

**For the maintainer to decide.** Nothing.

**Strings needing native review.** `rootSummary` and `rootInSurahs` in
the eleven languages other than English and Arabic.

## T11 — The Words tab's list, the grammar relations, eleven languages (2026-12-04)

**What changed for the user.** With the set on the device, the Words tab
lists the āyah's words in reading order: the word as the text writes it,
its meaning (not in Arabic) and its root, spaced. A tap selects the word
for the card and scrolls the sheet up to it; the card's word's row is
marked. Under the list, on an āyah the treebank covers, "Grammar (iʿrāb)"
(الإعراب): one line per relation, dependent first — "ٱللَّهِ — possessive
construction → بِسْمِ (noun)"; in Arabic "ٱللَّهِ — مضاف إليه ← بِسْمِ
(اسم)". A word with several nodes names its segment in brackets where the
treebank's count agrees with the rule of §2.4; a hidden node is its kind
in brackets ("(implied verb)", "(ضمير مستتر تقديره نَحْنُ)"); a phrase is
its words and its kind ("بِسْمِ (preposition phrase)"); a word from an
earlier graph carries its āyah. A tap on a line selects its dependent's
word in this āyah. An āyah with no graph shows no section. The credit
closes the tab. The hint above the list now reads "Tap a word to see its
meaning, root and grammar" (it said "of the āyah above"; the list takes
taps too).

Every `wordStudy.*` key is now in its own words in all thirteen languages
— the tags (parts of speech, prefixes, features, moods, the SP groups,
the parts and derivations: 115) and, new, the 45 relations, 6 phrase
kinds and 9 hidden-node kinds.

**Files.**
- `src/quran/wordStudy/relations.ts` (new) — `relationLines`,
  `nodeText`, `segmentLabel`.
- `src/quran/wordStudy/WordsPanel.tsx` — the list, the relations, the
  credit; the words of every āyah a graph reaches cut once
  (`textWords`), any without text or words shown by their place.
- `src/quran/wordStudy/labels.ts` — `labelKeys.rel`, `.phrase`, `.hidden`.
- `src/quran/mushaf/AyahActionSheet.tsx` — the panel gets the āyah, its
  text, the card's word and `onSelect`.
- 13 locales: `wordStudy.rel.*`, `phrase.*`, `hidden.*`, `relations`,
  `relationLine` (the arrow points left in Arabic and Urdu), `tapAWord`
  changed; the eleven languages' tag labels.
- Tests: `wordStudyRelations.test.tsx` (9: the corpus's graphs for 1:1
  and 1:3 from the fixture, a reference, 6:150:2's disagreeing count, a
  hidden pronoun, Arabic, the panel), `wordStudyLabels.test.ts` (the new
  inventories in every locale).

**Sources for the terms.** English and Arabic for the relations from the
corpus's own table, corpus.quran.com/documentation/syntaxrelation.jsp;
the phrase kinds from phrasetags.jsp; the hidden nodes after
dependencygraph.jsp, which calls them ضمير مستتر and محذوف. Where the
page drops a mark the app writes it: منادى (منادي), مستثنى (مستثني),
إضراب (اضراب), كافّة (كاف, as the part of speech PREV already reads).
English wording follows the corpus's names, a little shortened ("subject
of a verb", "attached to" for "PP attachment").

**Commands run and their result.**
- `npx tsc --noEmit` — clean; `npx eslint` — no new warnings (a first
  version cached the cut words lazily inside a memo, which the React
  Compiler refuses; they are cut up front).
- `npm run preflight` — passed (11,893 tests; the F-Droid APK builds).

**Checked on a device.**
- iPhone 17 simulator, Arabic: 1:1, Words tab — four rows with roots
  (س م و، أ ل ه، ر ح م، ر ح م), ٱللَّهِ marked as the card's word, five
  iʿrāb lines; a tap on "ٱلرَّحْمَٰنِ — صفة ← ٱللَّهِ" showed ٱلرَّحْمَٰنِ in
  the card (lemma رَّحْمَٰن) with the sheet scrolled up to it.
- Android emulator, "Mihrab test", English: the same āyah — the rows
  with meanings, "Grammar (iʿrāb)", the lines as above. The sheet's kept
  tab put back on Translation afterwards.

**Not verified.**
- An āyah with no graph (10:1) on a device; covered by the test.
- A graph across two āyahs, and a reference, on a device; the reference
  is covered by the test over the corpus's 1:3.
- The eleven languages on a device.

**Differences from the plan and why.**
- A phrase node names its kind after its words, as the corpus's graphs
  do; without it "بِسْمِ — attached to → (implied verb)" does not say the
  whole phrase is attached.
- The relation line is a template per language (`relationLine`), so a
  right-to-left language points its arrow the way it reads.

**For the maintainer to decide.** Nothing.

**Strings needing native review.** All of `wordStudy.*` in the eleven
languages other than English and Arabic — about 175 each, every one a
term of Arabic grammar. Choices worth a native eye:
- Indonesian and Turkish use the Arabic terms as their schools teach them
  (isim, fi'il, huruf jar, mudhaf ilaih; fâil, mef'ûlün bih, câr-mecrûr);
  Urdu the Arabic terms of its nahw books (فاعل، مفعول بہ، جار و مجرور);
- Bengali and Hindi their own grammar words (বিশেষ্য, संज्ञा, कर्ताकारक…),
  which a madrasa-trained reader may know by the Arabic terms instead;
- German "Stamm II" and Russian "порода II" for the verb forms; French
  "accompli/inaccompli" for perfect/imperfect, as French Arabic grammars
  have them;
- Chinese 伊阿拉布 for iʿrāb.

## T12 — Being told it exists (2026-12-04)

**What changed for the user.**
- The muṣḥaf's one-time "The mushaf can do more" offer has a third row,
  "Word meanings and grammar — In the āyah sheet, tap a word to see its
  meaning, root and grammar. About 5 MB.", offered on Ḥafṣ while the set
  is neither on the device nor downloading, never in the browser. Left on,
  "Turn on" queues its download behind anything running; there is no
  switch to set — the tab and the card appear once the set is here. The
  offer is still asked once per device (`OFFER_KEY` not bumped): readers
  who answered it before find word study through the Words tab, the verse
  view's switch, Settings and the release notes.
- The offer's body said "Two things are off until you ask for them. Both
  can be changed later in Settings → Quran." — already wrong whenever one
  was offered, and word study is changed in Settings › Downloads. It is
  now "Each is off until you ask for it, and can be changed later in
  Settings." in all thirteen languages.
- Settings › Quran, with the verse view on: a "Word by word" switch above
  "Under each word". Its footer says it downloads word study (about 5 MB)
  if it is not here, and turning it on does exactly that — the verse
  view's own switch asks first; this one has said it already.
- Release notes for 305 (`release-notes/{en,ar,sv}/305.txt`), one sentence
  each. They are the first lines of 305's notes; the release's other
  changes still need theirs, and Play's changelogs (≤ 500 characters) are
  not written yet.
- Settings › Downloads already listed the set, with its size and Delete
  (T4).

**Files.**
- `src/quran/QuranFeaturesOffer.tsx` — `'wordStudy'`, `wordStudyHere`.
- `src/screens/settings/QuranCard.tsx` — the switch.
- 13 locales: `wordStudy.offerFeature`, `wordStudy.wordByWordSub`;
  `quran.featuresOfferBody` changed.
- `release-notes/{en,ar,sv}/305.txt` (new).
- Tests: `quranFeaturesOffer.test.tsx` (+5: offered while the set is not
  here, on Ḥafṣ only, not in the browser; asked of someone with both other
  features on; "Turn on" queues the download and sets nothing; a switch
  turned off queues nothing), `wordStudyToldItExists.test.ts` (3).

**Commands run and their result.**
- `npx tsc --noEmit` — clean; `npx eslint` — no warnings in either file.
- `npm run preflight` — passed (11,902 tests; the F-Droid APK builds).

**Checked on a device.** iPhone 17 simulator, Arabic: Settings › القرآن
with عرض آية بآية on — "كلمة كلمة" below it, "تحت كل كلمة" under that;
turned off again afterwards, and the two rows went.

**Not verified.**
- The offer on a device: both devices answered it long ago and have the
  set; showing it means clearing the answer and deleting the set. Covered
  by the tests.
- The Settings switch's download on a device (the set was already here).

**Differences from the plan and why.**
- The Settings switch queues the download where the verse view's asks
  first: Settings states it in the footer, and a confirmation under a
  footer that already said it is a second question for one answer.

**For the maintainer to decide.** Whether 305's notes should lead with
word study, or keep it as one line among the release's others.

**Strings needing native review.** `wordStudy.offerFeature`,
`wordStudy.wordByWordSub` and `quran.featuresOfferBody` in the eleven
languages other than English and Arabic; the Swedish release note.

## Complete test (2026-12-04)

The plan's device checks (§6), run end to end after T12, with the
automated checks against the real files. Four faults found and fixed in
word study; one older fault found in the verse view and left for its own
change (below).

**Automated, on the real corpus.**
- `node scripts/word-study/check-index.js` — the index built from the
  four real files matches phase 0: 77,429 words, 6,236 āyahs, 7,373
  graphs, the totals of T4. Passed.
- Every word-study suite (`npx jest wordStudy quranFeaturesOffer
  compiledScreensTour localeParity`): 345 passed, 2 skipped.
- The mirror `data-qac-v1`: the four files downloaded back, each SHA-256
  equal to the pin in `wordStudySource.ts`. The original at the pinned
  commit on raw.githubusercontent.com: the same four hashes.

**Download, delete, download again** (emulator, "Mihrab test").
- Settings › Downloads listed "Word meanings and grammar · 19.1 MB".
  Delete asked first, then removed it. With the set gone: a tap on a page
  word opened the āyah with no card; the Words tab offered "About 5 MB"
  and Download. Download → downloaded, checked and indexed in 13 s; the
  tab filled in by itself. No stall from the emulator's NAT this time.
- Seen: the offers say "About 5 MB" (the download) and the set takes
  19.1 MB on the device (the index adds ~14 MB). Not changed — for the
  maintainer.

**Taps and cards** (emulator, English).
- Al-Fātiḥah (1:1), 2:255 on page 42, 112:1 on page 604: a tap on a page
  word opened the sheet on that word. The basmalah line above 112:1 opens
  nothing (not part of the āyah).
- No āyah crosses a page in either layout (`mushafLayoutV2/V4.json`:
  0 of 6,236 on two pages), so "a word that crosses a page turn" does not
  arise in this muṣḥaf.
- Cards: a noun with a prefix and an attached pronoun (بِإِذْنِهِۦ: root
  أ ذ ن · 102 places, lemma إِذْن "permission", "Noun · masculine ·
  genitive", "With: the preposition بِ", "Attached pronoun: 3rd person
  masculine singular"); a verb with its subject suffix (يُحِيطُونَ: root
  ح و ط · 28, lemma أَحَاطَ "to surround, to encompass", "Verb · imperfect
  · form IV · 3rd person masculine plural"); a two-stem particle with no
  root (مِمَّا: lemmas مِن and مَا, "Preposition", "Relative pronoun", no
  root line); a name (ٱللَّهِ, seen in T10/T11: "اسم علم · مجرور", root
  أ ل ه).
- Word reader chip: with audio, "(of) Allah, ›" at the foot as the word
  played (a new MediaPlayer at each hold); with the network off, on page
  300, the notice "That word is not on this device yet, and there is no
  connection to fetch it." first, then the chip "and (as) warners.".
  Network and the word reader put back afterwards.

**Word by word** (emulator).
- 2:1: the basmalah on its own line, الٓمٓ "alif lām mīm." and its
  medallion. 2:282, 128 words: every word with its meaning.
- Tajwīd colours on: Al-Fātiḥah's blocks in the colour font; 2:215 too,
  its page's colour font fetched as the page was drawn. Colours off again.
  Turning them on downloaded the whole light-page set (159 MB) within two
  minutes; it was deleted again, as it was not on the test app before.
- Recitation (Husary): **fault 1**, below. After the fix the recited
  word's block is washed and its line in the accent, moving word to word.
- Largest text size: **fault 2**, below.
- Hifz review: not on a device — the test app has no portion, and making
  one leaves review state behind. The rule is the test's
  (`wordStudyBlocks`: a review never draws blocks).

**Roots, search, grammar, Warsh.**
- قول from the card of قُلْ (112:1): "1722 places in 84 surahs", قَالَ 1618
  · قَوْل 92 · قَآئِل 5 · قِيل 4 · تَقَوَّلَ 2; the last chip narrowed the
  list to 52:44 and 69:44. أله (2,851) was seen in T10.
- Search (iPhone simulator, Arabic): "الرحمن" — 50 text results, no root
  row; "قول" — "الجذر ق و ل · 1722 موضعًا" above them. (The emulator
  cannot type Arabic.)
- 10:1, outside the treebank: the words, then the credit; no grammar
  section, nothing said about it. 1:1's relations were seen in T11.
- Warsh, downloaded for the check (1.7 MB) and deleted after: the sheet
  has Translation, Tafsir and Tajweed — no Words tab, no card.

**iPhone simulator** (Arabic): the search above; word by word in
Al-Fātiḥah with roots under the words, glyphs still drawn straight after
a text-size step (iOS draws them its own way, and was not affected by
fault 2). Verse by verse, word by word and the text size put back.

**Faults found and fixed.**
1. *The recited word was not visible in word by word.* The block was
   washed in `palette.accentBg`, which in dark mode is the accent darkened
   by 70% — the card's own colour, near enough. Now the sheet's wash for a
   marked word (`accentSolid` at 20%) and the word's line in the accent,
   as the plain āyah lights its word. `wordStudyBlocks` checks both.
2. *After a text-size step the verse view's words went blank for
   seconds* (Android). Every block re-rendered its glyph, and each glyph
   is a native line view that repaints its bitmap off the UI thread when
   handed props — dozens per āyah, all queued for nothing. The glyph is
   now memoised (`BlockGlyph`); a step leaves the words drawn. A test
   counts the glyph renders across a caption change, and fails without
   the memo.
3. *The Words tab wrote the pause mark after a word* ("ٱلْقَيُّومُ ۚ") in
   its rows and relation lines. Dropped there, as on the root page; the
   āyah above keeps it.
4. *A block's spoken label carried the pause mark*, which a screen reader
   reads as a symbol. Dropped from the label; the block still draws it.

**Found, not fixed: the verse view lands 40 āyahs short.** Opening the
verse view at an āyah — a link, a root page row, a search result —
showed 2:242 for 2:282, and 2:215 for 2:255, with word by word off as
well as on: it is the reader, not word study. The landing opens the list
at the āyah; the first chunk of 40 āyahs above it arrives at once (the
list is at its own top, inside `onStartReachedThreshold`), and
`maintainVisibleContentPosition={{ minIndexForVisible: 1 }}` does not
hold row 0 — the landed āyah — so the view ends on the chunk's first
row. Setting it to 0 was tried: the list then opened on blank space until
touched, the failure the comment there describes. Reverted. A fix needs
the first chunk held back until the reader scrolls up, or a leading spacer
row so the landed āyah is row 1; left for a change of its own. The
restored-on-launch reader also showed blank until touched once.

**Not verified.** Urdu on a device for the root page (the summary's word
order differs: "62 سورتوں میں 339 مقامات"); the features offer on a
device (both devices answered it long ago); the eleven languages beyond
Arabic, Urdu and English.

**Commands run and their result.** `npm run preflight` — passed (11,905 tests; the F-Droid APK builds).

## The remaining checks (2026-12-04, morning)

What the complete test left unverified, checked on the devices.

**The features offer** (iPhone simulator, Arabic). The simulator had
answered the offer long ago and its answer is in MMKV, which nothing
outside the app can clear; so for this check only, `QuranFeaturesOffer`
was served by Metro with the "already answered" test taken out (a local
edit, reverted afterwards — `git checkout` of that file; nothing
committed). The set was deleted in Settings › التنزيلات first, so the
real "not on this device" path ran.
- Al-Fātiḥah opened; the sheet "المصحف يستطيع أكثر", body "كلٌّ منها
  متوقف حتى تطلبه، ويمكن تغييره لاحقًا من الإعدادات.", three rows:
  ألوان التجويد, قارئ الكلمة, and the new "صرف الكلمات وإعرابها — في نافذة
  الآية، اضغط كلمة لترى معناها وجذرها وصرفها. نحو 5 ميغابايت.", all
  switched on, the colours' 170 MB note under them.
- The first two switched off, تشغيل pressed: the word set downloaded
  (its row back in Downloads with Delete); no colour pages were
  downloaded and the word reader stayed off — a switch left off is a no.

**A Hifz review with word by word on** (iPhone simulator). Verse by verse
and word by word turned on; the plan's due review (الكوثر) opened in the
verse view, three āyahs hidden; 108:1 revealed — drawn as plain text, no
blocks, no meanings, the switch still on. Left without Done: Today still
said 0 of 3 recited. Word by word and verse by verse off again.
- Seen, not word study: after the review Today's "Continue reading" said
  الكوثر 108:1 (it said الفاتحة 1:1). The verse view records the reading
  place once the reader has "taken the list" — any scroll after the
  landing's settle window — and revealing an āyah grows it and moves the
  list. Whether a revision should move the reading place is for the
  maintainer.

**Urdu** (emulator). Al-Fātiḥah, ٱللَّهِ's card: "اسم علم · مجرور", "مادّہ
أ ل ه · 2851 مقامات"; the Words tab's relations in Urdu, arrow pointing
left ("بِسْمِ (اسم) — جار و مجرور ← بِسْمِ (حرف جر بِ)"); the root page:
"86 سورتوں میں 2851 مقامات" — the order the Urdu template gives — the
chips, the surah headings ("الفاتحة · 2 مقامات") and the word marked in
each āyah. The header's back arrow sits on the left in Urdu on Android;
so does every pushed page's (the reader's own "پیچھے" too) —
`trailingBackOptions` moves it on iOS only. Not word study.

**German** (emulator): "Eigenname · Genitiv", "Wurzel أ ل ه · 2851
Stellen ›", "Lemma الله “Allah”"; relations "ٱللَّهِ — Genitivverbindung
→ بِسْمِ (Nomen)", "بِسْمِ (Präpositionalphrase) — bezogen auf →
(mitverstandenes Verb)". The meanings stay English: the corpus has no
other.

**Put back.** Emulator: English, the sheet's kept tab Translation.
Simulator: word by word and verse by verse off, the text size reset from
the sheet, the sheet's kept tab Words (as it was), the set downloaded
again (as it was).

**Still open.** The scrolling measurement on a phone: the Pixel was not
connected this morning either.

**The verse view's landing, fixed (2026-12-04).** The fault the complete
test found — the verse view opening 40 āyahs short — is fixed in the
reader, in its own commit; `CHANGELOG.md` (Fixed) has the account. A root
page's row and a search result now open the verse view on their āyah.

**Scrolling on a phone (2026-12-04).** Pixel 10 Pro (120 Hz), "Mihrab
test" installed beside the real app; the word set fetched by the Settings
switch on that fresh install (19.1 MB, the T12 path, on a phone). The
verse view, al-Baqarah from āyah 1, after a warm-up pass so the pages'
fonts were on the phone; twelve 250 ms swipes per run, `dumpsys gfxinfo`:

| | janky frames | 50th | 90th | 95th | 99th |
|---|---|---|---|---|---|
| word by word on (3 runs) | 0.75 %, 0.68 %, 0.36 % | 5 ms | 6–10 ms | 9–13 ms | 13–27 ms |
| word by word off (3 runs) | 0.06 %, 0.18 %, 0.06 % | 5 ms | 5 ms | 5 ms | 9 ms |

About 1,600 frames a run; the blocks add five to ten slow frames per run,
the median is the same. Smooth on the phone: the emulator's numbers (T9)
were the emulator. So the `GlyphLine` path of §5.4 is not built — the
measurement does not call for it.

## Recheck against the plan (2026-12-04, midday)

The whole implementation read again beside `docs/quran-word-study-plan.md`,
section by section, at the maintainer's request.

**What was checked.**
- The data: `node scripts/word-study/check-index.js` over the real files —
  77,429 words, 6,236 āyahs, 7,373 graphs, the index 13.9 MB; "the index
  matches phase 0". The fixtures it rewrites came out byte-identical.
- The mirror: `data-qac-v1` holds the six assets; each of the four data
  files downloaded back matches its pin, and so does each file at the
  corpus's repository at the pinned commit. The repository's Latest
  release is still an app release (v2.41.0).
- The code against §3–§5 and the rules of §7: the store and the job, the
  hook, the card, the sheet, the page-to-sheet path, the chip, the verse
  view's blocks and where they stay off, the root page and the search
  row, the Words tab and the relations, the offer, Settings, Downloads,
  the privacy policy (English and Swedish), `docs/data-sources.md`,
  Attributions, the release notes. No `Left`/`Right` style and no raw
  colour in the feature's files; every `wordStudy.*` key is in all
  thirteen languages (204 keys in English).
- On the Android emulator: a word tapped on Al-Fātiḥah's page, the Words
  tab (four rows, five relations for 1:5, the credit), the card expanded
  ("Root ع و ن · 11 places", the lemma and its gloss, "Verb · imperfect ·
  form X · 1st person plural"), the root's page (11 places in 8 surahs,
  five forms) down to its foot.

**Three faults found, and fixed.**
- **The root page had no credit.** §3.4 asks for the corpus's name,
  linked, at the foot of the Words tab *and of the root page*; T5 left it
  for T10 and T10 did not add it. It is the list's footer now. Seen on the
  emulator under 25:4, the last of عون's places.
- **Settings › Quran showed "Word by word" and "Under each word" under
  any riwayah.** §5: under another riwayah there is no switch. Under
  Warsh the switch would have downloaded a set nothing could show. Both
  groups are now drawn only on Ḥafṣ.
- **The "›" that leads on pointed backward in Arabic and Urdu** — on the
  card's root line and on the search's root row. Both follow the layout
  now, as the word reader's chip already did.

**Left as they are, for the maintainer.**
- *The switch can be on with nothing to show.* Delete the set in
  Downloads with "Word by word" on, and the verse view's switch stays on
  over plain āyahs until it is turned off and on again (which asks).
- *The Words tab's Download button is dimmed while any other download
  runs*, with no word of why; it could queue behind it instead, as the
  offer and Settings do.
- *In Arabic a word with no root has an empty first line on its card*
  (the root stands where the meaning would be, §5.1); the card is open,
  so its grammar is under it.
- *The offers say "About 5 MB"* — the download — and the set is 19.3 MB
  on the device once the index is built (T4).

**Files.** `src/screens/quran/QuranRootScreen.tsx`,
`src/quran/wordStudy/WordCard.tsx`, `src/screens/QuranScreen.tsx`,
`src/screens/settings/QuranCard.tsx`;
`__tests__/wordStudyRootPage.test.tsx`,
`__tests__/wordStudyToldItExists.test.ts`.

**Commands run and their result.** `npx tsc --noEmit` — clean. `npx
eslint` on the changed files — no errors. `npx jest` — 819 suites,
11,925 tests passed.

**Not verified.** The two chevrons in Arabic on a device (the test pins
them). Settings under Warsh on a device (the test pins the gate). iOS.

**Put back.** Emulator: the sheet's kept tab Translation.
