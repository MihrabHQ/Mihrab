# Word study in the Qur'an reader — implementation plan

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

For a reader on the Ḥafṣ muṣḥaf, in the āyah sheet:

1. A **Words** tab: each word of the āyah with its English meaning, its
   root and lemma, and its grammar in the app's language.
2. A **root page**: every other place a root appears, grouped by surah.
3. A **Grammar** (iʿrāb) section on the āyahs the corpus has analysed: the
   relations between the words, as a list. The drawn diagram is a later
   task (T9) and not part of the first release.

All of it is one optional download (about 5.4 MB), run by the Quran
download manager, mirror first and the original second. Nothing is bundled
and nothing is fetched until the reader asks.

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
| `lemmas.txt` | 38,598 | `631fd141d1a0d7b771b638bf8a30a73c97391e5086af98978b9260062cf1ee04` | 1,595 verb lemmas with an English gloss (`lemma<TAB>gloss`) |
| `syntax.txt` | 1,925,133 | `9a9037b23c2d8309838171af1b1d4d99528a4f07f8298e97a9d7fa04ce952491` | The dependency treebank, 7,374 graphs |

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
```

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
- **Features** (47): gender and number (`M F MS FS MD FD MP FP`), case
  (`NOM ACC GEN`), `INDEF`, aspect (`PERF IMPF IMPV`), voice (`ACT PASS`),
  `PCPL`, `VN`, verb form `(II)`…`(XII)` (no mark means form I), person
  (`1S 1P 2MS 2FS 2D 2MD 2FD 2MP 2FP 3MS 3FS 3D 3MD 3FD 3MP 3FP`).
- **Suffix pronoun** `PRON:3MP`; **`SP:`** names a special group (كان
  and its sisters, إنّ and its sisters).
- Characters used in `ROOT:` values: ``$*ADEHSTZbdfghjklmnqrstvwxyz``. In
  `LEM:` values, all of: ``#$&'*,.2<>@ADEFHNSTYZ[^_`abdfghijklmnopqrstuvwxyz{}~``.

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
  are its segments, in order. `reference(s:a:w)` is a word from an earlier
  graph shown again. Anything else in `-- words` is a **hidden** node the
  grammar implies: `V(*)`, `N(*)`, `PRON(نَحْنُ)`.
- Phrase kinds: `PP VS NS SC CS S` and a few rare ones. An edge is
  `label(dependent - head)`; 45 labels, the commonest `subj link gen obj
  poss conj sub pred subjx predx adj neg cond circ rslt emph pass app voc`.
- **Coverage: 2,436 of 6,236 āyahs (39%)** — surahs 1–9 and 59–114. An
  āyah can have several graphs and a graph can span āyahs. No word
  reference is out of range. The largest graph has 19 nodes.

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
  fetches from the pinned commit and verifies before writing. Document the
  upload beside the others (`gh release create data-qac-v1 … && gh release
  upload`). A change to a file's shape is a new tag, never an edit to this one.

### 3.2 The original (backup)

`https://raw.githubusercontent.com/kaisdukes/quranic-corpus-api/17a9062416eccc332111ef3e84f74072d709e187/src/main/resources/data/<path>`

Pinned to the commit, so the backup can never answer with different bytes.
Use `fetchMirrored(mirror, original, …)` as `wordMeanings.ts` does. On
Mihrab Web `fetchMirrored` already goes to the original.

### 3.3 The job

- `QuranDownloadJob` gains `{ kind: 'wordStudy' }` — one job for the whole
  set. Follow `kind: 'wordMeanings'` through every place it is handled
  (`quranDownloadManager.ts`: names, progress text, resume, the queue;
  `QuranDownloadsScreen.tsx`: size on disk, delete; the notification;
  `__tests__/downloadManagerStability.test.ts`).
- New module `src/quran/wordStudy/wordStudyStore.ts`:
  - `<Documents>/quran/wordstudy/src/<name>` — the four files, verbatim.
  - A file is accepted only at the manifest's size **and** SHA-256
    (mirror or original alike); a wrong one is deleted and counted as a
    failure. A run that stops resumes with the files it lacks.
  - After the fourth file, **build the index** (§4) as the job's last
    step, with progress, in slices that yield to the UI. The job is done
    when the index is written. An index from an older `INDEX_VERSION` is
    rebuilt from the stored files without a download.
  - `wordStudyStats()`, `deleteWordStudy()`, `hasWordStudy()`.
- Space check before starting, as the other jobs do (`downloadSpace.ts`):
  the files plus the index, about 15 MB to be safe.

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

- **Word record**: `{ m: meaning, p: prefixes[], pos, lem, root?, f:
  features[], pr?: suffixPronoun, sp?: special }`, with `lem` and `root`
  already in Arabic script and `m` exactly as published.
- **Mapping lines to words**: walk the surahs with the per-āyah word
  counts from the bundled layout (`getPageLayoutIn(page, 'v2')`, medallions
  left out). Stop with an error, and write nothing, if the total is not
  77,429 or a file's line count differs.
- **Buckwalter to Arabic** in `src/quran/wordStudy/buckwalter.ts`, the
  corpus's extended table. Every character listed in §2.3 must map; an
  unmapped character fails the build of the index (and the test), never
  passes through as Latin.
- **`roots.json`**: `{ [rootArabic]: [[surah, ayah, position], …] }`, in
  muṣḥaf order. Read lazily, only by the root page.
- **Graphs**: parse `syntax.txt` into `{ nodes, phrases, edges }` with word
  nodes as `[surah, ayah, position, segment]`; store each graph under every
  āyah one of its `word(...)` nodes belongs to (not `reference` nodes).
- Pure parsing lives in `src/quran/wordStudy/parse.ts` (no file system),
  so it is unit-tested with fixtures.

---

## 5. The interface

Only where `resolveRiwayah(prefs.riwayah)` is Ḥafṣ: the positions are
Ḥafṣ's words. Another riwayah does not see the tab.

### 5.1 The Words tab

- `AyahSheetPanel` gains `'words'` (`quranTypes.ts`; `coerceSheetPanel`
  in `quranState.ts` — additive, an older app reads it as `none`). The tab
  sits after Tajweed. It is offered whether or not the set is downloaded.
- **Not downloaded**: one line saying what it is and its size, and a
  button that starts the `wordStudy` job; progress shows in place. No
  network request before the button.
- **Downloaded**: one row per word, in reading order (right to left):
  - the word, drawn as the sheet's āyah is (`TajweedWordGlyph`, or the
    plain page font when the colours are off);
  - its meaning in English — hidden when the app's language is Arabic;
  - root and lemma; the root is a button to the root page; a word with no
    root shows none;
  - one line of grammar built from the tags, in the app's language:
    "Noun · masculine · genitive", "Verb · imperfect · form X · 1st
    person plural", with its prefixes named ("with the preposition بـ").
- Tapping a word in the āyah at the top of the sheet scrolls to and
  marks its row; the word audio keeps its present behaviour.
- "Harder words (in Arabic)" stays where it is, untouched.

### 5.2 The root page

A screen `QuranRoot` (route param: the root). Title: the root, spaced
(ر ح م). Then the count, and the occurrences grouped by surah: the āyah
reference, the word, its English meaning, and the āyah's text with the
word marked. A row opens the reader at that āyah. A long list is
virtualised (the largest roots have thousands of entries).

### 5.3 Grammar (iʿrāb) — list form

In the Words tab, under the words, on an āyah that has graphs: a section
"Grammar" with one line per edge, dependent first: the dependent's words,
the relation's name, the head's words. Hidden nodes are shown in brackets
with their kind ("(implied pronoun نَحْنُ)"). A phrase node is shown as its
span of words. A `reference` node is shown with its āyah number. An āyah
with no graph shows no section and says nothing.

### 5.4 Labels

- English and Arabic for every tag: 34 parts of speech, 24 prefixes, 47
  features, 45 relations, the phrase and hidden-node kinds. Arabic uses the
  traditional terms (اسم، فعل، حرف جر، فاعل، مفعول به، مضاف إليه، نعت…);
  the corpus's documentation (corpus.quran.com/documentation) is the
  reference for what each tag means; check each Arabic term against it.
- All 13 locales stay in parity. For the grammar terms the other eleven
  carry their own translation where the `locale-translator` subagent has
  an established term and the English otherwise; list every string that
  needs native review in the progress file.
- Keys under `wordStudy.*`; a test asserts that every tag found in the
  data has a label, so a tag can never render raw.

---

## 6. Tasks, in order

Each is one commit or a few, ends with `npm run preflight` green, a
`CHANGELOG.md` line when the user can see it, and a progress entry.

- **T1 — Fixtures and the alignment test.** Small excerpts of the four
  files as test fixtures (keep the corpus's notice beside them).
  `__tests__/wordStudyAlignment.test.ts`: the bundled layouts give 77,429
  words and the per-āyah counts the index builder will use; both layouts
  agree. No app change.
- **T2 — Parsers.** `buckwalter.ts`, `parse.ts` (word line, lemma gloss,
  graph). Tests: every form in §2.3 and §2.4; the character sets; known
  pairs (`smw` → سمو, `rHm` → رحم, `{som` → ٱسْم); a malformed line is an
  error, not a guess.
- **T3 — Mirror.** `build-mirror.js`, `MIRROR_TAGS`, `NOTICE.txt`,
  `manifest.json`; build the release directory, check the hashes, then
  create the release `data-qac-v1` and upload the six assets (the
  maintainer asked for the mirror to exist before anything reads it).
  Download each asset back and compare its SHA-256. Record the commands.
- **T4 — Store and job.** `wordStudyStore.ts`, the job kind through the
  manager, the Downloads screen row, delete, resume, the index build.
  Tests: accept/reject by hash, resume, mirror-then-original, rebuild on a
  version bump, a full build from the real files in a script
  (`scripts/word-study/check-index.js`) that prints the totals of §2.
- **T5 — Privacy, sources, attribution** (§3.4).
- **T6 — Words tab** (§5.1) with English and Arabic labels.
- **T7 — Root page** (§5.2).
- **T8 — Grammar list** (§5.3), then the remaining locales (§5.4).
- **T9 — The drawn diagram** (later, on request): the dependency graph as
  the corpus draws it, right to left, arcs above the words. Not in the
  first release.

Device checks, recorded in the progress file: the download on the Android
emulator (its NAT stalls long responses — these files are small, but note
what happened), the tab on 1:1, 2:255 and 112:1, a root with thousands of
occurrences, the sheet in Arabic and in one other RTL and one LTR locale,
large text, and the iPhone simulator.

## 7. Rules for this work

- The four files are never edited, re-encoded, trimmed or bundled.
- No word, meaning or tag is invented or "corrected" in the app. What the
  corpus says is shown as it says it, with its name on it.
- No request before the reader asks; no new host beyond §3.
- A missing or unreadable set never breaks the sheet: the tab offers the
  download again.
- The feature is described as a language aid. No wording that presents a
  grammatical analysis as a ruling or as the only reading.

## 8. For the maintainer to decide

1. Whether Arabic-language users see the English meaning at all (the plan
   hides it).
2. Whether the Words tab is offered on Mihrab Web (the plan: yes, it reads
   the original host there).
