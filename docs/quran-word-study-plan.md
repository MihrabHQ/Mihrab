# Word study in the Qur'an reader — implementation plan

Status (2026-12-24): done. In the app; the comments in the code cite its sections.

Word-by-word meaning, roots, grammar and iʿrāb relations for every word of
the muṣḥaf, from the Quranic Arabic Corpus. Asked for in issue #147.

This plan is written for the agent that builds it. Read `AGENTS.md` and
`CLAUDE.md` first; nothing here overrides them. Phase 0 (the measuring) is
done and recorded in §2: do not redo it, verify it (T1 turns it into tests).

Keep a progress file, `docs/quran-word-study-progress.md`, one entry per
task, in the shape `docs/ramadan-excused-progress.md` uses: what changed
for the user, files, tests, commands run and their result, what was checked
on a device, what was not verified, differences from this plan and why.

---

## 1. What is being built

**The word is the way in.** A reader meets a word on the page and wants to
know what it means; they should not have to know that word study lives in
a tab somewhere. So there is one place a word is explained — the **word
card**, part of the āyah sheet — and every surface where a word can be
touched leads to it.

For a reader on the Ḥafṣ muṣḥaf:

1. **The word card** (§5.1): the word, its meaning, its root and lemma, a
   line of grammar, and a way to hear it. Three layers, the first always
   shown, the others one tap away.
2. **From the muṣḥaf** (§5.2): tapping a word opens the āyah sheet, as it
   does today, with *that word's* card already showing.
3. **From the word reader** (§5.3): a word that was held and heard also
   shows its meaning for a few seconds.
4. **Word by word in the verse view** (§5.4): each word with its meaning
   (or its root) under it — what issue #147 asks for.
5. **Roots** (§5.5): a page listing every place a root appears, reached
   from the card and from the Qur'an search.
6. **The āyah's words and grammar** (§5.6): the Words tab of the sheet —
   all the words at once, and the iʿrāb relations where the corpus has
   them. The drawn diagram is a later task.

All of it is one optional download (about 5.4 MB), run by the Quran
download manager, mirror first and the original second. Nothing is bundled
and nothing is fetched until the reader asks. Until it is downloaded the
app looks exactly as it does now, except for one quiet tab and one switch.

## 2. Phase 0 — what was measured (2026-12-03)

### 2.1 The source

`kaisdukes/quranic-corpus-api` on GitHub, the data of the Quranic Arabic
Corpus 2.0, by the corpus's author. Pinned commit
`17a9062416eccc332111ef3e84f74072d709e187` (2023-09-04). Files under
`src/main/resources/data/`:

| File | Bytes | SHA-256 | What it is |
|---|---|---|---|
| `translation/word-by-word.txt` | 858,475 | `f732efe12ed56c36c2f94525ed28f4b4e9a4290bdf31a2640bc210d6a9e015d5` | One English gloss per word, 77,429 lines, none empty, longest 56 characters |
| `morphology.txt` | 2,617,763 | `f1d3417be9aac22d54fff9ddc34db0818d7f490d836471a0d9163b3a2c11c065` | One line per word, 77,429 lines |
| `lemmas.txt` | 38,598 | `631fd141d1a0d7b771b638bf8a30a73c97391e5086af98978b9260062cf1ee04` | 1,595 lemmas with an English gloss (`lemma<TAB>gloss`), on 1,596 lines: `tabay~ana` has two. 1,478 are verbs; the rest are names, nouns and a few particles. 15 lines (names and a few nouns) add a third column, a one-word English key (`{ll~ah<TAB>Allah<TAB>allah`), which the app does not use |
| `syntax.txt` | 1,925,133 | `9a9037b23c2d8309838171af1b1d4d99528a4f07f8298e97a9d7fa04ce952491` | The dependency treebank, 7,373 graphs |

Total 5,439,969 bytes (about 945 KB gzipped).

### 2.2 Alignment with the app (the fact everything rests on)

- The files carry **no locations**. Line *n* is the *n*-th word of the
  Qur'an in muṣḥaf order.
- The app's layouts count the same words: `mushafLayoutV2.json` and
  `mushafLayoutV4.json` each have 6,236 āyahs and **77,429 words** once the
  end-of-āyah medallion (`isEnd`) is left out, and the count **per āyah**
  equals the corpus's for all 6,236 āyahs in both layouts (checked against
  the located v0.4 file, whose per-word roots match `morphology.txt` line
  for line except one corrected root at 7:22:1).
- So a word is `(surah, ayah, position)` with `position` exactly
  `MushafWord.position` — the number the word audio already uses
  (`speakWord(surah, ayah, w.position)`).

### 2.3 `morphology.txt`

A line is space-separated tokens for one word, e.g.

```
bi+ POS:N LEM:{som ROOT:smw M GEN
w:CONJ+ POS:PRON LEM:<iy~aA 2MS
POS:V IMPF (X) LEM:{sotaEiynu ROOT:Ewn 1P
POS:NEG LEM:laA SP:<in~
POS:INL
w:REM+ POS:P LEM:min POS:REL LEM:maA
POS:V IMPF LEM:>ataY ROOT:Aty 3MS +n:EMPH PRON:2MP
POS:PN LEM:{ll~ahum~a ROOT:Alh ACC +VOC
```

**A word is a sequence of segments, not one tag set.** In order:
prefixes (tokens ending `+`); then **one or more stems**, each starting at
a `POS:` token and owning the `LEM:`, `ROOT:`, `SP:`, `MOOD:` and bare
feature tokens up to the next `POS:`; then the energetic nūn `+n:EMPH`,
the vocative `+VOC`, and the attached (object or possessive) pronoun
`PRON:…` — twice in 11 words, a verb with two objects
(فَسَيَكْفِيكَهُمُ, 2:137: `PRON:2MS PRON:3MP`). **488 words have two stems** (مِمَّا = `min` + `maA`, إِنَّمَا =
`<in~` + `maA`). Two lines add one prefix at the end: فَمَالِ is `f:REM+
POS:INTG LEM:maA l:P+` (4:78:30, 70:36:1), the لِ written joined to مَا;
the treebank gives it a node in that place. No other line breaks this
order (checked over the whole file, every token, in T2).

- **Prefixes** end in `+` (24 kinds): `Al+ w:CONJ+ bi+ l:P+ f:REM+ w:REM+
  l:EMPH+ f:CONJ+ A:INTG+ f:RSLT+ ya+ l:PRP+ ka+ w:CIRC+ f:SUP+ sa+ f:CAUS+
  l:IMPV+ w:SUP+ w:P+ ha+ ta+ A:EQ+ w:COM+`.
- **`POS:`** 34 tags: `N V P PN REL PRON NEG ACC ADJ T DEM COND CONJ SUB LOC
  RES INTG CERT PRO PREV RET EXP INC EXL AMD INT FUT ANS EXH SUR AVR INL SUP
  IMPN`.
- **`LEM:` / `ROOT:`** in the corpus's extended Buckwalter. 4,835 lemmas,
  1,642 roots. 27,462 words have no root (particles, pronouns, names).
  A lemma may end in a digit (`2`) that tells two same-spelt lemmas apart:
  keep it in the key, drop it from what is shown.
- **Bare features** (47, plus `+VOC`): gender and number (`M F MS FS MD
  FD MP FP`, and `P` — plural with no gender, 386 times, e.g. أُولَٰٓئِكَ),
  case (`NOM ACC GEN`), `INDEF`, aspect (`PERF IMPF IMPV`), voice (`ACT
  PASS`), `PCPL`, `VN`, verb form `(II)`…`(XII)` (no mark means form I),
  person (`1S 1P 2MS 2FS 2D 2MD 2FD 2MP 2FP 3MS 3FS 3D 3MD 3FD 3MP 3FP`).
- **Keyed features**: `MOOD:JUS` (1,422) and `MOOD:SUBJ` (1,324) — the
  jussive and subjunctive (no mood on an imperfect means indicative);
  `+n:EMPH` (243), the energetic nūn; `PRON:` with 14 values (`3MP 3MS
  2MP 1P 2MS 3FS 1S 3FP 3D 2D 3MD 2FS 2FP 2MD`); `SP:` with 3 values —
  `<in~` (إنّ and its sisters, 2,342), `kaAn` (كان and its sisters,
  1,498), `kaAd` (كاد and its sisters, 32).
- **37:130:3 is one word written with a space** (`<ilo yaAsiyna`,
  إِلْ يَاسِينَ). The bundled text splits it into two tokens (§5.4).
- Characters used in `ROOT:` values: ``$*ADEHSTZbdfghjklmnqrstvwxyz``. In
  `LEM:` values, all of: ``#$&'*,.2<>@ADEFHNSTYZ[^_`abdfghijklmnopqrstuvwxyz{}~``.
- **The transliteration table is verified.** The corpus's extended
  Buckwalter table, each ASCII character and the code point it stands for
  (60 pairs; the space stays a space). Applied to the v0.4 file's word
  forms it reproduces the Tanzil Uthmani text exactly for **all 6,236
  āyahs** (pause marks aside). Write it in code as `\u` escapes.

  ```
  ' 0621  > 0623  & 0624  < 0625  } 0626  A 0627
  b 0628  p 0629  t 062A  v 062B  j 062C  H 062D
  x 062E  d 062F  * 0630  r 0631  z 0632  s 0633
  $ 0634  S 0635  D 0636  T 0637  Z 0638  E 0639
  g 063A  _ 0640  f 0641  q 0642  k 0643  l 0644
  m 0645  n 0646  h 0647  w 0648  Y 0649  y 064A
  F 064B  N 064C  K 064D  a 064E  u 064F  i 0650
  ~ 0651  o 0652  ^ 0653  # 0654  ` 0670  { 0671
  : 06DC  @ 06DF  " 06E0  [ 06E2  ; 06E3  , 06E5
  . 06E6  ! 06E8  - 06EA  + 06EB  % 06EC  ] 06ED
  ```

- **A root's `A` is its hamza radical**: `Amn`, `Alh`, `Aty`. Shown as
  أ (أ م ن), as the corpus shows it; every other letter by the table.
  The `2` that ends some lemmas is dropped from what is shown (§2.3 above).

### 2.4 `syntax.txt`

Graphs separated by a line `go`. A graph:

```
-- words
n1 = V(*)
n2, n3 = word(1:1:1)
n4 = word(1:1:2)

-- phrases
n7 = PP(n2 - n3)

-- edges
gen(n3 - n2)
link(n7 - n1)
poss(n4 - n3)
```

- `word(s:a:w)` is a word of the Qur'an; several node names on one line
  are its segments, in order (up to 5). `reference(s:a:w)` is a word from
  an earlier graph shown again. Anything else in `-- words` is a
  **hidden** node the grammar implies — exactly nine kinds: `PRON(…)` with
  the pronoun written in Arabic (هُوَ أَنتَ نَحْنُ هِىَ أَنَا هُم أَنتُم), and
  `N V ADJ VOC ACC SUB P T`, each as `(*)`.
- **Phrase kinds: exactly six**, `PP VS NS SC CS S`. An edge is
  `label(dependent - head)`; **45 labels**: `adj amd ans app avr caus cert
  circ cog com cond conj cpnd emph eq exh exl exp fut gen impv imrs inc int
  intg link neg obj pass poss pred predx prev pro prp res ret rslt spec sub
  subj subjx sup sur voc`.
- **Coverage: 2,436 of 6,236 āyahs (39%)** — surahs 1–9 and 59–114. An
  āyah can have several graphs; **67 graphs span more than one āyah**. No
  word reference is out of range. The largest graph has 19 nodes.
- **Which segment a node is.** The treebank's segments are the word's
  segments of §2.3 with three differences: the determiner `Al+` is **not**
  a node; `+n:EMPH` and `+VOC` **are** nodes; and a verb's **subject
  pronoun suffix** is a node of its own, placed right after the verb's
  stem, when the verb carries one:
  - perfect: every person except `3MS` and `3FS`;
  - imperfect: `2D 2FD 2FP 2MD 2MP 3FD 3FP 3MD 3MP` — but with `+n:EMPH`
    only `2D 2FD 2FP 2MD 3FD 3FP 3MD` (the nūn takes the place of the
    plural's wāw);
  - imperative: `2D 2FP 2FS 2MD 2MP 3FP 3MP`.

  So a word's nodes are: its non-`Al` prefixes, then each stem (a verb
  stem followed by its subject suffix when the rule says so), then
  `+n:EMPH`, then `+VOC`, then `PRON:`. This predicts the node count of
  **34,879 of the 34,880** `word`/`reference` lines; the one it misses is
  6:150:2 (هَلُمَّ). Where the counts disagree the word is shown whole, with
  no segment named (§5.6).

### 2.5 Terms

- The corpus states its licence as the GNU GPL
  (<https://corpus.quran.com/license.jsp>), which this AGPL-3.0 app can
  include. Its morphology file's own header asks that the source be
  clearly named, that a link be made to corpus.quran.com, that its
  copyright block be kept, and that the file not be changed.
- So: the four files are hosted and stored **byte for byte**; everything
  the app derives is built on the device; the credit and the link are
  shown in the feature and in Attributions; a `NOTICE.txt` carrying the
  corpus's copyright block ships beside the files.
- The GitHub repository itself has no licence file. The basis is the
  corpus's own licence page. If the maintainer later wants the stricter
  footing, the located v0.4 file (6,181,227 bytes, SHA-256
  `910b721a8f04f4334ac5d4c62b19e858f5d720c525bb975f2e750ea2c6bb532d`)
  carries its terms in its header and holds the same morphology.

### 2.6 Looked at and left out

| What | Why | What would change it |
|---|---|---|
| `irab.tsv` in the same repository (Arabic iʿrāb prose, 12 MB) | It is the text of *al-Iʿrāb al-Mufaṣṣal*, a modern book by a third party; the corpus states no terms for it | Stated terms from the book's rights holder |
| The ontology of concepts | Not in the repository; only on the website | A published data file |
| Tarteel's library (QUL): word-by-word in ten more languages, mutashābihāt, themes, topics | Every resource page says "Licence: Not yet confirmed", and a download needs an account | A licence stated on the resource's page |
| `mustafa0x/quran-morphology` (Arabic-script fork with fixes) | No licence on the fork | Useful as a reference for the Arabic terms only; do not ship its files |

Do not add any of these. Word meanings are English only in this plan.

### 2.7 What the code already has (checked 2026-12-03)

- **Pinned downloads exist.** `src/quran/pinnedDownload.ts`:
  `fetchPinned(file, hosts, path, signal)` downloads to disk, hashes with
  the platform's SHA-256 (`ReactNativeBlobUtil.fs.hash`), tries each host
  in turn, and falls back from the streaming transport to a plain fetch
  (which is what gets past the emulator's NAT). The IndoPak download uses
  it. **Use it; do not write another.**
- **The bundled text matches the corpus**: `assets/quran/surahs/NNN.json`
  (Tanzil Uthmani). With the basmalah of first āyahs (112 of them) and
  pause-mark tokens set aside, its token count equals the corpus's word
  count for **6,235 of 6,236 āyahs**; the one that differs is 37:130
  (§2.3).
- **Both readers share the selection.** `openSelection(ref, page)` lives
  in `src/quran/mushafReaderCore.tsx` and stores an `AyahSelection`; the
  phone and spread readers render `AyahActionSheet` from it. The tapped
  word is known in `MushafTextPage` (`onWordPress(ref, word)`) and dropped
  in `MushafTextPageSurface.handleWordPress`, which passes only the ref.
- **The page line can wash one word.** `MushafLineNative` takes runs with
  an optional wash `w` drawn behind the run (`native/MushafLineView.ts`).
  `TajweedAyahGlyphs`' `GlyphLine` does not use it yet.
- **The sheet's āyah takes taps only in the Tajweed tab today**:
  `AyahActionSheet` passes `onWordPress` to `TajweedAyahGlyphs` only when
  `panel === 'tajweed'` (it reads the word aloud with `speakWord`).
- **Windows/Linux and the browser differ.** The desktop build's
  `react-native-blob-util` shim (`desktop/web/shims/blob-util.js`) gives
  files, downloads and `hash` through Electron's main process. In a plain
  browser (`IS_WEB_APP`) every file call fails like a missing file. So
  this feature works on Windows/Linux and is **not offered in the
  browser** (no storage to put it in).
- **Data releases are not "Latest".** The mirror releases are created
  with `--latest=false`, titled "Data mirror: <tag>", with the body every
  `data-*` release carries. GitHub Releases is what Obtainium installs the
  app from: a data release marked Latest would hand Obtainium users a
  release with no APK. The account in `gh` has admin on the repository.
- No new network host: `github.com`, the release-asset hosts and
  `raw.githubusercontent.com` are already in `PRIVACY_POLICY.md`
  (`__tests__/networkHosts.test.ts` checks hosts, not paths).

---

## 3. Hosting and the download

### 3.1 The mirror (first source)

A new release on `MihrabHQ/Mihrab`, tag **`data-qac-v1`**, assets:

```
word-by-word.txt   morphology.txt   lemmas.txt   syntax.txt
NOTICE.txt         manifest.json
```

- The four data files are the upstream bytes; the SHA-256s of §2.1 must
  match or the build stops.
- `NOTICE.txt`: the corpus's name, author, licence line, the link, the
  repository and the pinned commit.
- `manifest.json`: `{ v: 1, commit, files: [{ name, bytes, sha256 }] }`.
- Add the tag to `MIRROR_TAGS` in `src/config/mirrors.ts` (`qac:
  'data-qac-v1'`) and the build to `scripts/mirror/build-mirror.js`, which
  fetches from the pinned commit and verifies before writing.
- Publish it exactly so (and write the same lines into the mirror
  script's header):

  ```sh
  gh release create data-qac-v1 -R MihrabHQ/Mihrab --latest=false \
    --title "Data mirror: data-qac-v1" \
    --notes "Mirror of open data the app downloads (built by scripts/mirror/build-mirror.js). The app reads these first and falls back to the original host. Not an app release."
  gh release upload data-qac-v1 -R MihrabHQ/Mihrab /tmp/mihrab-mirror/data-qac-v1/*
  ```

  Then download every asset back and compare its SHA-256. **Never** let
  it be marked Latest (§2.7). A change to a file's shape is a new tag,
  never an edit to this one.

### 3.2 The original (backup)

`https://raw.githubusercontent.com/kaisdukes/quranic-corpus-api/17a9062416eccc332111ef3e84f74072d709e187/src/main/resources/data/<path>`

Pinned to the commit, so the backup can never answer with different bytes.
Fetch each file with `fetchPinned(file, [{ url: mirror, tries: 1 }, { url:
original, tries: 3 }], path, signal)` (`pinnedDownload.ts`, §2.7) — not
`fetchMirrored`, which reads into memory and checks nothing.

### 3.3 The job

- `QuranDownloadJob` gains `{ kind: 'wordStudy' }` — one job for the whole
  set. Follow `kind: 'wordMeanings'` through every place it is handled
  (`quranDownloadManager.ts`: names, progress text, resume, the queue;
  `QuranDownloadsScreen.tsx`: size on disk, delete; the notification;
  `__tests__/downloadManagerStability.test.ts`).
- New module `src/quran/wordStudy/wordStudyStore.ts`:
  - `<Documents>/quran/wordstudy/src/<name>` — the four files, verbatim.
  - The four files' names, sizes and SHA-256s are constants in
    `wordStudySource.ts` (as `indopakSource.ts` holds the IndoPak pins);
    the app never trusts a downloaded manifest for them. A file is
    accepted only at that size and hash (`pinMismatch`), mirror or
    original alike; a wrong one is deleted and counted as a failure. A run
    that stops resumes with the files it lacks: a file already on disk
    that passes `pinMismatch` is not fetched again.
  - After the fourth file, **build the index** (§4) as the job's last
    step, with progress, in slices that yield to the UI. The job is done
    when the index is written. An index from an older `INDEX_VERSION` is
    rebuilt from the stored files without a download.
  - `wordStudyStats()`, `deleteWordStudy()`, `hasWordStudy()`.
- Space check before starting, as the other jobs do (`downloadSpace.ts`):
  the files plus the index: 5.4 MB and 13.9 MB measured (T4), so 25 MB.
- **Not in the browser** (`IS_WEB_APP`): the job is never offered, and
  §5's switches and tab are not drawn. Windows/Linux get it as phones do.

### 3.4 Privacy and attribution (AGENTS.md §4)

- `PRIVACY_POLICY.md` (English and Swedish), the site's privacy strings
  and the store paragraph: the download, the mirror, and the original
  host and path. `__tests__/networkHosts.test.ts` must pass.
- `docs/data-sources.md`: a section with §2.1, §2.5 and §2.6.
- Attributions screen: "Quranic Arabic Corpus — Kais Dukes — GNU GPL —
  corpus.quran.com", linked. The same credit, linked, at the foot of the
  Words tab and of the root page.

---

## 4. The on-device index

Built once from the stored files; never downloaded.

```
<Documents>/quran/wordstudy/idx/v1/
  s/<surah>.json    per surah: for each āyah, its words and its graphs
  roots.json        root → occurrences
  meta.json         { v, builtAt, sourceCommit }
```

- **Word record**: `{ m: meaning, s: Segment[], n?: nodeCount }`, `m`
  exactly as published, `s` the word's segments in order (§2.3):

  ```ts
  type Segment =
    | { k: 'pre'; t: string }            // the prefix token minus '+': 'Al', 'w:CONJ', 'bi'…
    | { k: 'stem'; pos: string; lem?: string; lemKey?: string; g?: string;
        root?: string; f: string[]; mood?: 'JUS' | 'SUBJ'; sp?: string }
    | { k: 'subj' }                      // derived, §2.4 — never in the file
    | { k: 'en' }                        // +n:EMPH
    | { k: 'voc' }                       // +VOC
    | { k: 'pron'; v: string };          // PRON:3MP
  ```

  `lem`, `root` and `sp` in Arabic script for showing (a stem can have
  no lemma — the disjoined letters `POS:INL`, a bare pronoun `POS:PRON
  3MP` — and then has neither `lem` nor `lemKey`); `lemKey` the raw
  lemma (digit and all), which is what `lemmas.txt` is keyed by; `g` that
  file's gloss where it has one (mostly verbs, §2.1) — both glosses, joined with
  "; ", for the one lemma the file lists twice (`tabay~ana`). `n` is the number of
  treebank nodes the word has by the rule of §2.4, written only for words
  the treebank uses.
- **The word's "main" stem** — what the card leads with — is its first
  stem with a root, or else its first stem.
- **Mapping lines to words**: walk the surahs with the per-āyah word
  counts from the bundled layout (`getPageLayoutIn(page, 'v2')`, medallions
  left out). Stop with an error, and write nothing, if the total is not
  77,429 or a file's line count differs.
- **Buckwalter to Arabic** in `src/quran/wordStudy/buckwalter.ts`, the
  corpus's extended table. Every character listed in §2.3 must map; an
  unmapped character fails the build of the index (and the test), never
  passes through as Latin.
- **`roots.json`**: `{ [rootArabic]: { n, surahs, lemmas: [lemma, …],
  at: [[surah, ayah, position, lemmaIndex], …] } }`, occurrences in muṣḥaf
  order. A word with two rooted stems is listed under each root (rare; let
  the check script count them). It gives the card its count and the root page its list and its
  forms without opening 114 surah files; the page reads a surah's file
  only for the rows on screen (their meanings). About 1 MB: read lazily,
  on the first card that needs a count, and kept in memory after.
- **Graphs**: parse `syntax.txt` into `{ nodes, phrases, edges }`. A word
  node is `[surah, ayah, position, nodeIndex, isReference]`, where
  `nodeIndex` counts that word's nodes from 0; a hidden node is `{ hidden:
  kind, pronoun? }`; a phrase is `{ kind, from, to }` over node names.
  Store each graph under every āyah one of its `word(...)` nodes belongs
  to (not `reference` nodes) — so a graph spanning two āyahs is shown with
  both.
- **Naming a node's segment**: map `nodeIndex` onto the word's segments
  with the rule of §2.4 (skip `Al`, insert `subj`). When the word's `n`
  does not equal the rule's count, do not name segments for that word
  (6:150:2 is the one case).
- Pure parsing lives in `src/quran/wordStudy/parse.ts` (no file system),
  so it is unit-tested with fixtures.

---

## 5. The interface

**Where it applies.** Only where `resolveRiwayah(prefs.riwayah)` is Ḥafṣ:
the positions are Ḥafṣ's words. Under another riwayah none of §5 is shown
— no tab, no switch, no card.

**One hook for the data.** `useWordStudy(surah, ayah)` in
`src/quran/wordStudy/useWordStudy.ts` returns `{ state: 'absent' |
'loading' | 'ready', words, graphs }` from the per-surah index file (kept
in memory once read, as `wordMeanings.ts` keeps its files). Every surface
below reads through it; none touches the file system or the network.

### 5.1 The word card

One component, `src/quran/wordStudy/WordCard.tsx`, drawn inside the āyah
sheet directly under the āyah at its top (above the tabs). It shows the
**selected word** of the sheet's āyah; with no word selected it is not
drawn. It is never a second modal: the sheet is already open, and a sheet
over a sheet is what makes a feature feel heavy.

**Layer 1 — always shown (one row, the "word line"):**

- the word, drawn as the sheet draws the āyah (`TajweedWordGlyph`, in the
  tajwīd set when the colours are on and the plain page font when not —
  the component needs the `glyphs` prop `TajweedAyahGlyphs` already has);
- its meaning, exactly as the corpus writes it, brackets included ("(of)
  Allah" — the brackets mark words the Arabic implies);
- a play button that reads the word (`speakWord(surah, ayah, position)`
  from `tajweed/TajweedAyahSection.tsx`, as the Tajweed tab's tap does).
  Always shown; offline with nothing on disk it plays nothing, exactly as
  the Tajweed tab's tap does today;
- a chevron: the row is a button that opens layers 2 and 3.

**Layer 2 — on expanding:**

- **Root**, spaced (ر ح م), as a button: "Root ر ح م · 339 places ›"
  opens the root page (§5.5). The count comes from `roots.json`. A word
  with no root (a particle, a pronoun, some names) has no such row; a
  word with two rooted stems has two.
- **Lemma** (the dictionary form), and the corpus's gloss of it from
  `lemmas.txt` where it has one ("to come, to bring") — most verbs and
  some names and nouns.

**Layer 3 — in the same expansion, under a small "Grammar" heading:**

- One line per stem, built from its tags, in the app's language: "Noun ·
  masculine · genitive"; "Verb · imperfect · jussive · form X · 1st person
  plural"; "Particle of negation"; for `SP:` "(of the sisters of إنّ)".
  Then the word's other parts when it has any: "With: the conjunction وَ,
  the preposition بِ" (the prefixes; `Al` reads "the definite article");
  "Ending: the energetic nūn" / "the vocative mīm"; "Attached pronoun: 3rd
  person masculine plural". A two-stem word (مِمَّا) gets two stem lines.
- Never a raw tag. A tag with no label is a test failure (§5.7), not a
  string on screen.

**Whether it is expanded is remembered** for the sitting (component
state in the sheet, not a stored preference): a reader studying grammar
taps through several words and should not reopen it each time.

**In Arabic** (`i18n.language === 'ar'`): layer 1 shows the root in place
of the English meaning (the meaning line is hidden entirely — an Arabic
reader gains nothing from an English gloss), and the card opens already
expanded.

**Selecting a word.** The āyah at the top of the sheet is drawn by
`TajweedAyahGlyphs`, which today takes taps only in the Tajweed tab
(§2.7). Pass `onWordPress` whenever the set is ready (and in the Tajweed
tab as now). A tap on a word selects it: the card shows it, and the word
is washed in `palette.accentBg`. The wash is new: give
`TajweedAyahGlyphs` (and `GlyphLine`) a `markedPosition?: number` prop
and set the native run's `w` for that word (`processColor`), or, on the
`<Text>` path, wrap that word in a nested `<Text>` with the background
(safe there: a page font needs no shaping across words). Tapping the
selected word again deselects it and the card goes. In the Tajweed tab a
tap also reads the word, as it does today — kept, not replaced. The
end-of-āyah medallion (`isEnd`) selects nothing.

**Credit.** Under the expanded card, one muted line: "Quranic Arabic
Corpus", linked to corpus.quran.com.

**When the set is not downloaded** the card is simply not drawn, and
taps on the sheet's words do what they do today. The way in is the Words
tab (§5.6) and the switch (§5.4); the card never nags.

### 5.2 From the muṣḥaf

Today a tap on a word of the page opens the āyah sheet for its āyah
(`MushafTextPage` → `onWordPress(ref, word)` → `MushafTextPageSurface` →
`onWordPress(ref, page)` → `openSelection` in `MushafPhoneReader` /
`MushafSpreadReader`), and the word is dropped on the way.

- Carry it: `MushafTextPageSurface.handleWordPress` (and
  `handleWordLongPress`) pass the word's `position` on, and
  `openSelection(ref, page, word?)` in `mushafReaderCore.tsx` stores it
  in `AyahSelection` as an optional `word`. `AyahRef` stays as it is, so
  nothing that reads one changes. The image-page path
  (`onAyahLongPress`, no words) passes none.
- `AyahActionSheet` gains the prop `word?: number`. When the set is
  ready, `word` is given **and the kept tab is Words**, the sheet opens
  with that word selected and its card showing (layer 1 only, unless
  Arabic). With any other tab kept, or none, the sheet opens as it always
  has: a tap on the page means the āyah, and the card is for a reader
  already studying words (the maintainer's choice, 2026-12-03).
- The long-press path (`onWordLongPress`, used when the word reader is
  off) does the same.
- Opening the sheet any other way (the header button, a bookmark, the
  verse view's card) passes no word, and no card is shown until a word
  in the sheet is tapped.
- The page's own selection wash stays on the whole āyah, as today. Do not
  add a word-level wash on the page: the sheet covers most of it, and two
  kinds of selection on one page is a new thing to explain.

Nothing about the tap changes for a reader without the download.

### 5.3 From the word reader

With the word reader on, a hold picks a word and lifting reads it
(`audio/wordReader.ts`: `hold`, `release`). Add, in the place
`WordReaderNotice` already uses at the foot of `MushafReader`:

- When a release has a word and the set is ready, show a chip for four
  seconds: the word and its meaning ("ٱلرَّحِيمِ — the Most Merciful"), or
  the word and its root in Arabic. Shown whether or not audio played, so
  a word with no timing still answers the hold with something.
- A tap on the chip opens the āyah sheet with that word selected (§5.2).
  It is dismissed by its timer, by a tap elsewhere, or by the next hold.
- The chip and `WordReaderNotice` never show together: the notice (a
  reason there was silence) wins, and the chip follows it if both apply.
- New module-level listener beside `onWordReaderSilent`:
  `onWordReaderRead(fn: (word: MushafWord) => void)`, called from
  `release` once per hold. Keep `wordReader.ts` free of UI and of the
  word-study store: the listener hands over the word, the component
  looks it up.

### 5.4 Word by word in the verse view

`TranslationSurahScreen` draws each āyah as a card: the Arabic, then the
companion text. Add a mode in which the Arabic is drawn as **word
blocks**, each word with one line under it.

**The switch.** A new preference `wordByWord: boolean` (default false) in
`QuranPrefs` (`quranTypes.ts`, its default and coercion in
`quranState.ts`; additive). Its control sits in the header block of the
list beside "Translation: … choose": a row "Word by word" with a switch.
Turning it on when the set is absent opens a confirmation in the app's
own sheet style (never a system alert): what it is, "about 5 MB", Download
/ Not now. Download starts the `wordStudy` job and turns the mode on; the
blocks appear as soon as the index is built (until then the āyahs draw as
before, with the download strip showing progress). Not now leaves it off.

**What is under each word.** `wordByWordLine: 'auto' | 'meaning' |
'root'`, default `'auto'`: root when the app is in Arabic, meaning
otherwise. Changeable in Settings → Quran, in the "Reading a surah" group
(`quran.readerTitle`): "Under each word: Automatic · Meaning · Root". A
word with no root shows an empty line in root mode (the block keeps its
height).

**The block.**

- Top: the word as one glyph, `TajweedWordGlyph` (tajwīd set when the
  colours are on, plain page font otherwise), at the size the coloured
  āyah uses (`AYAH_GLYPH_SIZE`, 30).
- Bottom: the line under it, centred, `TYPE.caption` scaled by the
  reading scale (`readingText.style`), `palette.muted`, at most two lines,
  `maxWidth` 9 em of the caption size; the block is as wide as the wider
  of its two parts plus `SPACING.xs` each side.
- Blocks flow right to left and wrap: a container with `flexDirection:
  'row'`, `flexWrap: 'wrap'`, `direction: 'rtl'`, `rowGap: SPACING.sm`.
  **Check it in an LTR app language and in Arabic and Urdu, on both
  platforms** — the direction of a wrapped row is the place this app has
  been bitten before; the first word must be at the right in every one.
- The āyah's end medallion is the last block, with nothing under it.
- A surah's first āyah: the basmalah is a plain line above the blocks,
  as the coloured āyah has it now (`leadingBasmalah`).
- A block is a button: a tap opens the verse view's own āyah sheet
  (`selectedAyah` / `sheetVisible` in `TranslationSurahScreen`, which
  gains a `selectedWord`) with that word selected. Accessibility label:
  the word's text and its meaning. The card's own press (anywhere outside
  a block) is unchanged.

**The word being recited** is washed in `palette.accentBg`, block and
all, from `activeWord` — which also gives back the highlight the coloured
āyah lost when it moved to page fonts.

**Without page fonts** (the muṣḥaf fonts not on the device, or a font
that failed — `TajweedAyahGlyphs`' `fallback` case): the blocks are drawn
from the bundled text instead. Split the āyah's text on spaces and map
tokens to counted words with `countedWordIndices(surah, ayah, words)`
(`audio/countedWords.ts`): a pause-mark token joins the block before it,
and the basmalah's four tokens are the line above. **37:130 is named in
the mapping**: its tokens 3 and 4 (إِلْ يَاسِينَ) are one block, as the
corpus has them one word (§2.3) — a table of such joins in
`wordStudy/textWords.ts`, with this one entry, and a test that walks all
6,236 āyahs and finds no other mismatch. Each block's word is a `<Text>`
in the Qur'an face with the bottom room `ayahArabic` now has. If the
token count still cannot be mapped for an āyah, that āyah is drawn as
plain text with no blocks: never a meaning under the wrong word.

**Where the mode is off, whatever the switch says:**

- a hidden āyah (Hifz review, or "hide while reviewing"): the mask is
  drawn as today. Once the āyah is revealed it draws as blocks only
  outside a Hifz review — in a review the revealed āyah stays plain, since
  the reader is checking their recitation against the text, not studying;
- a riwayah other than Ḥafṣ, including a review in another riwayah's own
  text (`ownText`);
- an āyah whose set is not ready.

**Cost.** One native view per word: 2:282 has 128. Memoise the row on
`(surah, ayah, mode, colours, lit word, set state)`, keep the list's
window as it is, and measure a scroll through Al-Baqarah on the emulator
and a mid-range phone before calling it done; record the numbers. If it
drops frames, draw a line of blocks' glyphs with one `GlyphLine` per
visual row (the native view takes runs with gaps) and lay the captions
out beneath by the same measured advances — but only if measurement says
so.

### 5.5 Roots

**The page.** A screen `QuranRoot` in the root stack (route param: the
root in Arabic letters, unspaced). Header: the root spaced (ر ح م). Then:

- one line: "339 places in 62 surahs" (counts from `roots.json`);
- the forms: the distinct lemmas this root appears as, each with its
  count, most frequent first, as chips; tapping one filters the list to
  it, tapping again clears the filter;
- the occurrences, a virtualised section list grouped by surah (the
  largest root has 2,851 entries): each row the reference (2:163), the
  word, its meaning, and the āyah's text with the word marked. A row
  opens the reader at that āyah (`QuranSurah` with `scrollToAyah`).

The āyah text of a row is the bundled text; the word is marked through
the same token mapping §5.4's fallback uses, and left unmarked where the
mapping fails.

**From search.** In the Qur'an tab's search (`QuranScreen`, `searchQuran`
in `quran/search.ts`): when the set is ready and the query, after
`normalizeArabic` and with spaces removed, is three or four Arabic
letters that are a key of `roots.json` (keys compared after the same
normalisation, so أ إ آ ا are one), show one row above the text results:
"Root ر ح م · 339 places ›", opening the page. Typed in Latin, or with
the set absent, nothing changes.

**From the card:** §5.1, layer 2.

### 5.6 The Words tab (the āyah's words, and its grammar)

`AyahSheetPanel` gains `'words'` (`quranTypes.ts`; `coerceSheetPanel` in
`quranState.ts` — additive, an older app reads it as `none`). The tab
sits after Tajweed, and is there whether or not the set is downloaded —
it is the one place a reader who has never heard of the feature can find
it.

- **Not downloaded:** two lines saying what it is ("The meaning, root
  and grammar of every word, from the Quranic Arabic Corpus. About
  5 MB.") and a button that starts the `wordStudy` job; progress shows in
  place, then the content. No request before the button.
- **Downloaded:** a compact list, one row per word in reading order: the
  word, its meaning, its root. A tap on a row selects that word (the card
  at the top shows it, and the sheet scrolls so the card is in view). The
  selected word's row is marked. This is an overview: grammar lives in the
  card, not in forty rows of tags.
- **Grammar (iʿrāb)**, under the list, on an āyah that has graphs: one
  line per relation, dependent first — the dependent's words, the
  relation's name, the head's words. A word node is its word, and — when
  the word has more than one node and the rule of §2.4 holds for it — the
  segment in brackets ("أَنْعَمْتَ (subject pronoun)", "بِسْمِ
  (preposition)"); where the rule does not hold, the word alone. A hidden
  node is shown in brackets with its kind ("(implied pronoun نَحْنُ)",
  "(implied verb)"). A phrase node is shown as the words of its span. A
  `reference` node carries its āyah number. Tapping a line selects the
  dependent word. An āyah with no graph shows no section and no apology.
- The credit line, linked, at the foot.
- "Harder words (in Arabic)" stays where it is, untouched.

### 5.7 Labels

- English and Arabic for every tag the data contains: 34 parts of
  speech, 24 prefixes, 47 bare features, the two moods, the energetic nūn,
  the vocative ending, the three `SP:` groups, the subject-pronoun
  segment, 45 relations, the 6 phrase kinds and the 9 hidden-node kinds.
  Persons are labelled once and reused for verbs, `PRON:` and hidden
  pronouns. Arabic uses the traditional terms (اسم، فعل، حرف جر،
  فاعل، مفعول به، مضاف إليه، نعت…); the corpus's documentation
  (corpus.quran.com/documentation) is the reference for what each tag
  means — check each Arabic term against it.
- All 13 locales stay in parity. For the grammar terms the other eleven
  carry their own translation where the `locale-translator` subagent has
  an established term and the English otherwise; list every string that
  needs native review in the progress file.
- Keys under `wordStudy.*`. `__tests__/wordStudyLabels.test.ts` reads the
  real tag inventory (§2.3, §2.4, held as a constant list in
  `wordStudy/tags.ts`) and asserts every tag has a label in every locale,
  and that the index builder rejects a tag that is not in the list.

### 5.8 Being told it exists

- `QuranFeaturesOffer` ("The mushaf can do more") gains a third feature,
  `'wordStudy'`: "Word meanings and grammar — tap a word to see what it
  means. About 5 MB." Turning it on starts the download. It is offered on
  Ḥafṣ only, and only while the set is absent. The offer is asked once
  per device (`OFFER_KEY`); do **not** bump the key to ask again —
  existing readers find the feature through the tab, the switch, the
  release notes and Settings.
- Settings → Downloads: a row with the size on disk and Delete, beside
  the word meanings row.
- Settings → Quran: "Word by word" and "Under each word" in the
  verse-by-verse group, shown only when that view is enabled.
- The release notes (`release-notes/{en,ar,sv}`) say it in one sentence.

---

## 6. Tasks, in order

Each is one commit or a few, ends with `npm run preflight` green, a
`CHANGELOG.md` line when the user can see it, and a progress entry. The
order is chosen so that every task after T5 ships something a reader can
use on its own; stop after any of them and the app is whole.

**Foundations (nothing visible)**

- **T1 — Fixtures and the alignment test.** Small excerpts of the four
  files as test fixtures (keep the corpus's notice beside them).
  `__tests__/wordStudyAlignment.test.ts`: the bundled layouts give 77,429
  words and the per-āyah counts the index builder will use; both layouts
  agree. No app change.
- **T2 — Parsers.** `buckwalter.ts`, `parse.ts` (word line, lemma gloss,
  graph, the segment rule), `tags.ts` (the inventory). Tests: every form
  in §2.3 and §2.4 — including a two-stem word, `+n:EMPH` with and without
  a subject suffix, `+VOC`, `MOOD:`, `SP:`, 37:130 and 6:150:2; the
  character sets; known pairs (`smw` → سمو, `rHm` → رحم, `Amn` → أمن,
  `{som` → ٱسْم); a malformed line or an unknown tag is an error, not a
  guess.
- **T3 — Mirror.** `build-mirror.js`, `MIRROR_TAGS`, `NOTICE.txt`,
  `manifest.json`; build the release directory, check the hashes, then
  create the release `data-qac-v1` **with `--latest=false`** and upload
  the six assets, exactly as §3.1 writes it (the maintainer asked for the
  mirror to exist before anything reads it). Confirm the repository's
  Latest release is unchanged afterwards. Download each asset back and
  compare its SHA-256. Record the commands.
- **T4 — Store, job and hook.** `wordStudyStore.ts`, the job kind through
  the manager, the Downloads screen row, delete, resume, the index build,
  `useWordStudy`. Tests: accept/reject by hash, resume,
  mirror-then-original, rebuild on a version bump; and a script
  (`scripts/word-study/check-index.js`) that builds the index from the
  real files and prints the totals of §2 (77,429 words, 1,642 roots,
  488 two-stem words, 7,373 graphs over 2,436 āyahs, 34,879 of 34,880
  word nodes explained by the segment rule, root رحم 339 places in 62
  surahs) and fails if any differs.
- **T5 — Privacy, sources, attribution** (§3.4).

**The word card and its ways in**

- **T6 — The word card in the āyah sheet** (§5.1), with the English and
  Arabic labels for parts of speech, prefixes and features (§5.7), and the
  Words tab in its *not downloaded* state only (§5.6) so there is a way to
  get the set. After this task: download from the tab, tap a word in the
  sheet, read its card.
- **T7 — The tapped word from the muṣḥaf** (§5.2): the selection carries
  the position through both readers and the long-press path; the sheet
  opens on that word. Tests: the position reaches the sheet from the phone
  reader and the spread reader; no word, no card; nothing changes without
  the set.
- **T8 — The word reader's chip** (§5.3).
- **T9 — Word by word in the verse view** (§5.4): the preference, the
  switch and its confirmation, the blocks, the fallback from the bundled
  text, the recited word, the places it stays off, and the measurements.
  Tests: the token mapping for āyahs with pause marks and for every
  surah's first āyah; an āyah that cannot be mapped draws plain; a Hifz
  review never draws blocks; the first block is at the right in an LTR
  and an RTL layout (a render test, and seen on a device).
- **T10 — Roots** (§5.5): the page, the forms filter, the row from search.
- **T11 — The Words tab's list and the grammar relations** (§5.6), with
  the relation labels, then the remaining eleven locales for every
  `wordStudy.*` key (§5.7).
- **T12 — Being told it exists** (§5.8): the features offer, Settings,
  release notes.
- **T13 — The drawn diagram** (later, on request): the dependency graph
  as the corpus draws it, right to left, arcs above the words, in the
  Words tab above the relations list. Not in the first release.

**Device checks**, recorded in the progress file. On the Android emulator
and the iPhone simulator, in English, Arabic and Urdu, at the default and
the largest text size:

- the download (the emulator's NAT stalls long responses — these files
  are small, but note what happened), delete, download again;
- tapping a word on a page of Al-Fātiḥah, of 2:255 and of 112:1, and a
  word that crosses a page turn's āyah;
- the card for a noun, a verb with an attached pronoun, a particle with
  no root, and a name;
- the word reader's chip, with and without audio;
- word by word on Al-Fātiḥah, on 2:282 (the longest āyah), on a surah's
  first āyah, with the colours on and off, with and without the muṣḥaf
  fonts on the device, during a recitation, and in a Hifz review;
- a root with thousands of places (أله, قول) and one with a handful;
- search for a root, and for a word that is not one;
- an āyah with grammar relations (1:1) and one without (10:1);
- Warsh: none of it appears.

## 7. Rules for this work

- The four files are never edited, re-encoded, trimmed or bundled.
- No word, meaning or tag is invented or "corrected" in the app. What the
  corpus says is shown as it says it, with its name on it.
- No request before the reader asks; no new host beyond §3.
- A missing or unreadable set never breaks the sheet: the tab offers the
  download again.
- A meaning is never shown under, beside or for a word it does not belong
  to. Wherever words are matched by counting, a count that does not agree
  means no meaning is shown for that āyah.
- A hidden āyah (Hifz, "hide while reviewing") shows no meaning, root or
  card until it is revealed: any of them is a prompt.
- Existing gestures keep their meaning: a tap on a word of the page still
  opens its āyah, a hold still reads it. Nothing is taken away to make
  room for this.
- The feature is described as a language aid. No wording that presents a
  grammatical analysis as a ruling or as the only reading.

## 8. For the maintainer to decide

1. Whether Arabic-language readers should be able to see the English
   meaning at all (the plan hides it and shows the root instead).
2. Whether the verse view's word by word should stay off in a Hifz review
   after an āyah is revealed (the plan: yes, off).
3. Whether the features offer should be asked again of readers who have
   already answered it (the plan: no).
4. Whether the browser version should get it later. It has no file
   storage today (§2.7); it would need the files served beside the site,
   as the Hadith packs are, and kept in memory or IndexedDB. The plan
   leaves it out; Windows/Linux have it.
