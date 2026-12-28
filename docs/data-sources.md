# Data sources & content licensing

This document tracks the religious content the app ships and the steps
required to expand each dataset. Religious content must always be
attributable per the `reviewer` subagent's rule (the `source` field on
duas, ayahs, and event records is non-negotiable).

All resources listed below are **free and permissively licensed** for
inclusion in Mihrab. The F-Droid build's "no proprietary content"
constraint is honored throughout — every dataset uses an OSI-approved
or otherwise-FOSS-compatible license.

## Where things stand (2026-10)

The sections below are kept as the record of each decision — what was
searched, what was rejected and why — and the "Current state" paragraphs
under the first three are from the v1.x plan that preceded the work.
What ships today:

- **Quran text** — the full Tanzil Uthmani text and fourteen Tanzil-derived
  translation editions, as app assets (`assets/quran/surahs/`,
  `assets/quran/translations/`; `src/quran/translations.ts`). Tafsir,
  fifteen more translations and the Arabic meanings of harder words are
  downloads (`src/quran/tafsir.ts`, `translations.ts`, `wordMeanings.ts`;
  a `data-tafsir-<edition>` or `data-translation-<edition>` tag each, and
  `data-wordmeanings-v1`), served through the content mirrors.
- **Word study** — the Quranic Arabic Corpus's four data files (word
  meanings, morphology, lemma glosses, the dependency treebank), a
  download pinned to one commit in `src/quran/wordStudy/wordStudySource.ts`
  and mirrored verbatim as `data-qac-v1` with the corpus's notice; the
  phone builds its index from them. Section below.
- **The muṣḥaf** — the King Fahd Complex's QPC page fonts (v2, v4 and the
  v4 tajweed pair, one font per page, downloaded on demand; manifests in
  `src/quran/data/`), the Warsh riwāyah (`data-riwayah-v1`), tajweed
  rules for both (below), and the calligraphic sūrah names
  (`SurahNames.ttf`). `docs/mushaf-fidelity-rules.md` is the rendering
  contract. The IndoPak 15-line print is DigitalKhatt's text (MIT) and
  font (OFL), pinned to one commit in `src/quran/indopakSource.ts` and
  mirrored as `data-indopak-v1` with both licence texts; the phone turns
  the file into the app's own page, line and ayah tables
  (`src/quran/indopakImport.ts`) and runs it through the same verifier
  as every riwāyah. `tools/indopak/check.test.ts` runs the whole file
  before a pin moves and writes `reports/indopak-<commit>.md`.
- **Fonts** — Amiri, Amiri Quran, the medallion font built from Amiri's
  outlines, and the sūrah-name font are bundled on both platforms
  (`android/app/src/main/assets/fonts/README.md`,
  `ios/PrayerApp/Resources/fonts/README.md`).
- **Duas and adhkār** — `src/duas/duas.ts` (every entry with a `source`)
  and `src/dhikr/dhikr.ts`.
- **Prayer times** — Sweden (Islamiska Förbundet), Diyanet, Morocco
  (Habous), Algeria (the Ministry of Religious Affairs and Wakfs) and
  Indonesia (Kemenag) are not tables: the phone calculates each with the
  authority's own method, read off its published tables, and a small
  correction list for the few times the authority's program rounds the
  other way (`src/providers/congressMethod.ts`, `diyanetMethod.ts`,
  `moroccoMethod.ts`, `algeriaMethod.ts`, `indonesiaMethod.ts`;
  `src/providers/swedenCorrections.ts`); source:
  [MihrabHQ/mihrab-methods](https://github.com/MihrabHQ/mihrab-methods).
  Singapore (MUIS, from data.gov.sg), Malaysia (JAKIM e-Solat) and London
  (the London Unified Prayer Timetable, from londonprayertimes.com) and
  Kyrgyzstan (the Spiritual Administration's, from muftiyat.kg's public API)
  and Tajikistan (the Islamic Centre's, from shuroiulamo.tj) and Dagestan
  (the Muftiate's, from islamdag.ru) and Bashkortostan (the Spiritual
  Administration's, from dumrb.com) are
  built by `tools/national-tables/` and read through one module,
  `src/providers/nationalTable.ts`. Türkiye Takvimi (namazvakti.com):
  a workflow builds its city index (`tools/namazvakti-dataset/`). Where
  each comes from and what stands behind it:
  `docs/prayer-times-sources.md`.
- **Hijri calendars** — the standard tabular calendar, Indonesia's
  (Government & NU; Muhammadiyah's KHGT) and the published overrides in
  `data/hijri/v1/` (`tools/hijri-calendars/README.md`).

---

## Quran corpus — task #68

### Current state

The bundled Quran data (`src/quran/quran.ts`) currently contains:

- A 114-surah index (number, name, transliteration, ayah count, revelation type).
- The full Arabic + Sahih International translation for **Surah al-Fatiha** (#1).

The remaining 113 surahs are loaded as needed; loader currently surfaces
a "translation pending" placeholder.

### Free Arabic text — Tanzil Project

- **Source:** https://tanzil.net/download/ (Version 1.1, Feb 2021).
- **License:** Creative Commons Attribution 3.0. Verbatim copies may
  be redistributed; modifications are not permitted. Attribution to
  the Tanzil Project (with a link to tanzil.net) is required.
- **Recommended variant:** `simple-clean` (Uthmani) — minimal
  diacritics, ~1.6 MB JSON.
- **Why this one:** The text is fully attested against the
  Madinah Mushaf and is the canonical source for nearly every other
  digital Quran project (Quran.com, Ayah, Quran Android etc. all
  derive their Arabic text from Tanzil).

### Free English translation — Sahih International

The Sahih International translation is in the **public domain** for
non-commercial redistribution and is the most widely used English
Quran translation. Three convenient delivery channels:

- **Tanzil.net translations directory** — `https://tanzil.net/trans/`
  ships Sahih International alongside ~70 other translations in the
  same per-ayah JSON shape as the Arabic text. Same Tanzil attribution
  applies.
- **fawazahmed0/quran-api** (CDN-backed) — free, rate-limit-free public
  API at https://github.com/fawazahmed0/quran-api with 90+ languages
  and 400+ translations. Useful as a runtime fallback if we don't
  bundle locally.
- **Internet Archive** — has the published PDF and OCR'd text under
  `archive.org/details/the-quran-saheeh-international-translation` —
  useful as a verification reference, not as the canonical machine
  source.

### Concrete bundle plan

1. Download from Tanzil:
   - Arabic: `simple-clean` Uthmani JSON.
   - Translation: `en.sahih` JSON.
2. Run a one-time import script `scripts/quran-import.ts` (to be
   authored) that splits the corpus into 114 per-surah files at
   `src/quran/data/surahs/{NNN}.json` (zero-padded).
3. Update `src/quran/quran.ts` to expose `loadSurah(n)` that does a
   dynamic `require('./data/surahs/' + pad3(n) + '.json')`. The
   existing `QuranSurahScreen` already awaits a Promise — drop-in.
4. Bundle impact: ~3.5 MB compressed (Arabic + English).
   F-Droid build is unaffected — no native deps.
5. Add `QURAN_ATTRIBUTION` constant exported from `src/quran/quran.ts`
   surfaced on QuranScreen About row:

   > "Quran text from Tanzil.net (Uthmani simple-clean), used under
   > Creative Commons Attribution 3.0. English translation by Sahih
   > International, public domain."

### Why we haven't bundled it yet

- Single-PR scope — the data import is mechanical but produces a
  ~3.5 MB diff that wants its own review pass.
- The QuranScreen About row + attribution surface should land in the
  same PR as the data so the licence is visible from day one.

---

## Arabic fonts — task #69

### Current state

`src/theme/typography.ts` declares `FONTS.arabicQuran = 'Amiri'` and
`FONTS.arabicBody = 'Scheherazade New'`. The iOS `Info.plist` has
`UIAppFonts` entries; Android's `assets/fonts/` directory has README
placeholders. The `.ttf` binaries themselves aren't yet checked in.

### Free fonts — Amiri + Scheherazade New (both SIL OFL 1.1)

Both fonts are **OSI-approved SIL Open Font License 1.1** — explicitly
permitted for embedding in commercial / closed-source apps as long
as the OFL.txt accompanies the font file.

#### Amiri (Quran ayah face)

- **Repository:** https://github.com/aliftype/amiri
- **Direct .ttf downloads via Google Fonts mirror** (also OFL):
  - `https://github.com/google/fonts/blob/main/ofl/amiri/Amiri-Regular.ttf`
  - `https://github.com/google/fonts/blob/main/ofl/amiri/Amiri-Bold.ttf`
- **Releases page:** https://github.com/aliftype/amiri/releases
- **Family name** at runtime: `Amiri` (matches `FONTS.arabicQuran`).
- **Style:** classical Naskh, designed specifically for Quranic
  typesetting — the same family used in the printed Madina mushafs
  and most digital Quran apps.

#### Scheherazade New (Arabic body face)

- **Source:** https://software.sil.org/scheherazade/download/
- **Repository:** https://github.com/silnrsi/font-scheherazade
- **Latest version:** 4.500 (April 2026) — 2.86 MB ZIP for all
  platforms. Includes WOFF/WOFF2 web variants too.
- **Family name** at runtime: `Scheherazade New` (matches
  `FONTS.arabicBody`).
- **Style:** general-purpose Naskh covering the full Unicode 8.0
  Arabic block plus minority-language extensions — the right pick
  for body text that may include non-Quranic vocalisation.

### Concrete drop-in plan

1. Download:
   - `Amiri-Regular.ttf`, `Amiri-Bold.ttf` from Google Fonts mirror.
   - `ScheherazadeNew-Regular.ttf` from `software.sil.org/scheherazade/`.
   - The accompanying `OFL.txt` from each project's repo root.
2. Drop into:
   - **iOS:** `ios/PrayerApp/Resources/fonts/` and add to the Xcode
     `PrayerApp` target's *Copy Bundle Resources* build phase.
   - **Android:** `android/app/src/main/assets/fonts/` (RN's asset
     pipeline auto-bundles).
3. Verify with a one-line smoke test in DuasScreen / QuranSurahScreen:

   ```tsx
   <Text style={{ fontFamily: 'Amiri', fontSize: 24 }}>بِسْمِ ٱللَّٰهِ</Text>
   ```

   The text should render in classical Naskh. If it falls back to the
   system face, double-check the *family name* via macOS Font Book or
   `fc-query` on Linux — RN reads the PostScript family name, not the
   filename.
4. Total size on-disk: ~5 MB (Amiri Regular ~250 KB, Bold ~300 KB,
   Scheherazade Regular ~600 KB plus character tables).
5. **F-Droid compatibility:** OFL 1.1 is on F-Droid's accepted-license
   list — no metadata changes needed.

---

## Hisnul Muslim duas — task #70

### Current state

The bundled dua collection has three parts, and every entry names the
collection it is quoted from in its `source` field:

- `src/duas/duas.ts`: the cards typed and checked one at a time.
- `src/duas/hadithDuas.ts` (#179): duas quoted from the hadith
  collections the app carries, under the rule for duas in
  [hadith-policy.md](hadith-policy.md) (§5). `node
  scripts/hadith/check-duas.ts` checks every text, letter for letter,
  against the hadith it cites, and the grades of both parts.
- `src/duas/quranDuas.ts` (#179): duas in the words of the Qur'an, copied
  from the app's own muṣḥaf text; `__tests__/duaQuran.test.ts` holds each
  to it, mark for mark.

`src/duas/duaHadith.json` names the row of the app's books each card's
hadith is, for the card to open.

The English and the pronunciation are ours in all three.

### Free dataset — multiple open-source mirrors

The Hisnul Muslim collection by Sa'id bin 'Ali bin Wahf al-Qahtani is
widely treated as public domain. Three open-source JSON mirrors exist
on GitHub:

#### The Arabic: rn0x/hisn_almuslim_json

- **URL:** https://github.com/rn0x/hisn_almuslim_json
- **Format:** One JSON object, 134 chapters keyed by Arabic title, each
  with `text[]` and `footnote[]` — the footnotes carry the hadith
  citation (`أخرجه البخاري 1/45 ومسلم 1/283`, and so on).
- **Licence: NONE.** Checked against the GitHub API on 2026-09-07: the
  repository has no licence file and no licence field. **An earlier
  version of this page said "MIT" and that was wrong** — the kind of
  error that ends up in an attribution screen, which is worse than
  having no attribution screen.
- **What that means in practice:** the Arabic is quotation of hadith
  and is not this repository's to license — the citations let us
  attribute to Bukhārī, Muslim, Abū Dāwūd and the rest directly. So the
  file is usable as a CROSS-CHECK and an index, not as a thing to copy
  wholesale and credit.

#### wafaaelmaandy/Hisn-Muslim-Json — do NOT take the English

- **URL:** https://github.com/wafaaelmaandy/Hisn-Muslim-Json
- **Format:** Arabic + transliteration + English side by side.
- **Licence: NONE.**
- **Why not:** an earlier version of this page said the English
  "doesn't appear to be the Darussalam edition ... so it should be safe
  to redistribute". Read the records: every one carries an `AUDIO` field
  pointing at `hisnmuslim.com/audio/...`, which is the book's own site,
  and the English matches what that site publishes ("All Praise is for
  Allah who has clothed me with this garment and provided it for me,
  with no power nor might from myself"). That is the published
  translation, mirrored — exactly the thing this page says never to
  ship. Treat it as copyrighted.

#### Audio (optional follow-up): khDev01/islamic-data

- **URL:** https://github.com/khDev01/islamic-data
- **Format:** CSV index + per-dua MP3 files of recited audio.
- **Why consider it:** Lets us add a "play" button to each dua entry
  in DuasScreen — handy for users who don't read Arabic.
- **Bundle cost:** ~50 MB if we ship all audio; better to lazy-load
  on first play and cache.

### Concrete plan

1. Pull the JSON from `rn0x/hisn_almuslim_json` into a new file:
   `src/duas/data/hisnul-muslim.json`.
2. Write a converter `scripts/duas-import.js` that:
   - Reads the source JSON.
   - For each entry, produces a `Dua` record with our schema:
     `{ id, category, titleEn, arabic, transliteration, translation, source, repeat? }`.
   - Maps the source's `category` field (Arabic) to our `DuaCategory`
     enum via a small lookup table.
   - Ensures every output record has a non-empty `source` string. If
     the source JSON omits one, we fall back to "Hisn al-Muslim
     §{chapter}.{number}".
3. Translation strategy — and this is the whole cost of the task:
   - The Arabic is free to quote. **Every translation is a modern
     work with an author**, and this app ships thirteen languages, so
     one imported dua is one Arabic text and thirteen translation
     problems. No GitHub dataset found (2026-09-07) solves that: the
     multilingual ones are either unlicensed mirrors of the published
     translation, or machine-translated, and a machine translation of
     a supplication is not something to put in front of someone.
   - **Never** ship the Darussalam English translation (copyrighted),
     and treat any unattributed English mirror of Hisn al-Muslim as
     being that translation until shown otherwise.
   - **The route worth trying: IslamHouse.** islamhouse.com publishes
     this same book in 64 languages, including every one Mihrab ships.
     Its pages carry "© Islamhouse Website" and no redistribution
     licence, so it is a permission to ASK FOR rather than a file to
     take — but it is one request that would answer thirteen languages
     at once, from a publisher whose whole purpose is free
     distribution. https://islamhouse.com/en/books/39062/
   - Failing that, they are short texts: six of them for the lavatory
     and garment categories, one of which is a single word. Writing our
     own translations is a smaller job than it looks, and it is the only
     option that leaves the app owning what it ships.
4. Update DuasScreen About row attribution — naming the hadith
   collections, which is what the citations actually support:

   > "Supplications from the Qur'an and the hadith collections cited on
   > each entry; arranged after Hisn al-Muslim by Saʿīd b. ʿAlī b. Wahf
   > al-Qaḥṭānī. Translations by the Mihrab project."

   NOT "JSON adaptation: rn0x/hisn_almuslim_json under MIT license" —
   that repository has no licence, and crediting a licence that does not
   exist is worse than crediting nothing.

### Why we haven't shipped the full collection yet

The 30+ starter set is the high-coverage subset (every routine Sunnah
moment in a day). Expanding to ~150 entries means triaging which English
translations are public-domain vs. paraphrased — a deliberate task that
benefits from a single dedicated PR with translation review.

---

## Hijri events

`src/hijri/events.ts` ships the full Umm al-Qura tabular set (1 Muharram,
Mawlid, Mid-Sha'ban, Ramadan begin, Eid al-Fitr, Day of Arafah, Eid
al-Adha, Ashura). Source: `gregorianToHijri` in `src/hijri/convert.ts`,
which implements the standard Umm al-Qura tabular algorithm (30-year
cycle, 11 leap years).

No follow-up needed — coverage is complete.

---

## Adhan audio

`src/sound/sound.ts` catalogues the bundled adhan voices with their
target loudness (LUFS) and length. The actual `.m4a` files live in:

- iOS: `ios/PrayerApp/Resources/sounds/`
- Android: `android/app/src/main/res/raw/`

The 30-second iOS notification cap is asserted by
`profilesExceedingIosLimit()` and tested in `featureModulesPart3.test.ts`.
Normalization to -16 LUFS is documented as a build-time pipeline; the
catalogue's `normalized: false` flag tracks which files still need the
pass.

---

## Network-allowlist note for future fetches

The Cowork environment in which this codebase is developed has an
egress allowlist. Confirmed blocked as of 2026-09-08: `github.com`,
`tanzil.net`, `quranenc.com`, `api.alquran.cloud`. Confirmed reachable:
`raw.githubusercontent.com` (any repo's file contents) and, from the
Mac side, `api.github.com` via `gh`. So a dataset that lives in a
GitHub repository can be fetched here; one behind a project's own API
cannot. To pull the assets above, do one of:

- Run the download steps locally on your dev machine (no allowlist).
- Add the relevant hosts to *Settings → Capabilities → Network access*
  if you want to fetch them inside Cowork sessions.


## Tafsir in Bahasa Indonesia — issue #125, SHIPPED 2026-11-05

#125 asked for tafsir in Bahasa. The answer was already in the corpus the
six existing editions come from (spa5k/tafsir_api, the Quran.com tafsir
corpus): its `editions.json` lists 130-odd editions, three of them
Indonesian. Every surah file of each candidate was fetched from the CDN
and counted; 2:255 was read in each to confirm the language.

| Edition | Surahs | Size on disk | Decision |
|---|---|---|---|
| `indonesian-mokhtasar` (Al-Mukhtashar) | 114 | 2.2 MB | added, Indonesian default |
| `id-tafsir-as-saadi` (as-Sa'di) | 114 | 63 MB | added |
| `in-tafsir-jalalayn` | every file `[]` | — | not usable |
| `ar-tafsir-al-mukhtasar` | 114 | 2.0 MB | added |
| `bengali-mokhtasar` | 114 | 4.5 MB | added |
| `bn-tafsir-ahsanul-bayaan` | 114 | 9.3 MB | added |
| `russian-mokhtasar` | 114 | 3.1 MB | added, first Russian edition |

**The counts and sizes above were corrected on 2026-11-05**, when the whole
corpus was fetched into the mirror in one complete run (below). The first
pass had been ayah by ayah over a flaky afternoon, and a surah that failed
to answer was recorded as a gap upstream: as-Sa'di was written up as missing
22, 25 and 79, and five other editions as missing one to eight surahs each.
None of it was true — every edition here carries all 114. The same run
corrected the sizes, which had the same flaw: the Bengali Ibn Kathir was
recorded as 53 MB and is 90, the Urdu as 35 and is 48.

Same corpus, same terms, same attribution line (Settings → About), so no
new licence regime. Each joins AFTER its language's existing editions, so
no reader's default changes; Indonesian and Russian readers, who had only
English before, now open their own language first.

Also in the corpus and not added in this round: Turkish Ibn Kathir, the
Mukhtasar in Turkish, French, Spanish, Chinese and Hindi, Russian Ibn
Kathir, Arabic as-Sa'di and Urdu Bayan ul-Quran — all of which came in the
round below.

**Jalalayn and al-Muntakhab in Indonesian** exist complete in the
*Tanzil* corpus as `id.jalalayn` and `id.muntakhab` (6,236 ayahs each,
CC BY 3.0 like the shipped translations). Tanzil files them as
translations; they are tafsir, the same as `ar.muyassar` was, so they
would join `TAFSIR_EDITIONS` with a loader for Tanzil's shape, not
`QURAN_TRANSLATIONS`.

These editions are in the app's own mirror as of 2026-11-05 — see "The
mirror" in the round below, which is also where the surah counts and sizes
in this section were corrected from.

## More translations and tafsir — SHIPPED 2026-11-05

The second round after #125, chosen for who stands behind each text (a
printing complex, a ministry, a translation centre, or a mainstream
scholar), for a source already in use (no new licence regime), and for
completeness — every one fetched whole and counted before it went in.

### Translations that are downloads, not assets

Fifteen translations joined `QURAN_TRANSLATIONS` with a `source`: they do
not ship inside the app. As assets they would have put some twenty
megabytes on every install for editions most readers never open (the
fourteen bundled ones were moved off the JS bundle for the same reason).
Instead they are kept exactly as tafsir is, by the store the two now
share (`src/quran/surahStore.ts`): an ayah read on demand under an open
sheet and cached, a whole edition downloadable from the sheet or the
Quran downloads screen (`kind: 'translation'`), 114 surah files under
`<Documents>/quran/translations/<edition>/`, mirrored as
`data-translation-<edition>`. The three upstream shapes live in one table
(`src/quran/textSources.ts`).

| App language | Edition | Source | Compact file |
|---|---|---|---|
| English | Hilali & Khan `en.hilali` | Tanzil | 1.2 MB |
| English | Rowwad Translation Center `english_rwwad` | QuranEnc 1.0.20 | 1.2 MB |
| Swedish | Rowwad Translation Center `swedish_rwwad` | QuranEnc 1.0.2 | 0.9 MB |
| Urdu | Muhammad Junagarhi `ur.junagarhi` | Tanzil | 1.5 MB |
| Hindi | Azizul Haq al-Omari `hindi_omari` | QuranEnc 1.1.5 | 3.2 MB |
| French | Rachid Maach `french_rashid` | QuranEnc 1.0.3 | 1.3 MB |
| Spanish | Noor International `spanish_montada_eu` | QuranEnc 1.0.1 | 1.4 MB |
| German | Rowwad Translation Center `german_rwwad` | QuranEnc 1.0.16 | 1.1 MB |
| Turkish | Diyanet Vakfı `tr.vakfi` | Tanzil | 1.0 MB |
| Turkish | Elmalılı Hamdi Yazır `tr.yazir` | Tanzil | 1.0 MB |
| Indonesian | Kementerian Agama, 2019 `indonesian_affairs` | QuranEnc 1.0.1 | 1.3 MB |
| Indonesian | King Fahd Complex `indonesian_complex` | QuranEnc 1.0.1 | 1.5 MB |
| Russian | Abu Adel `ru.abuadel` | Tanzil | 2.8 MB |
| Chinese | Muhammad Makin `chinese_makin` | QuranEnc 1.0.2 | 0.8 MB |
| Malay (no app locale) | Abdullah Basmeih `ms.basmeih` | Tanzil | 1.5 MB |

All 6,236 ayahs in each, measured on 2026-11-05. The Tanzil editions
come through alquran.cloud on the terms the bundled fourteen already
carry (CC BY 3.0, verbatim). The QuranEnc editions are the second regime
the García note below chose to avoid; it is accepted here because the
Swedish, Hindi, French and Spanish options and the newer Indonesian
revision exist nowhere else, and its conditions are met as stated: the
text is shown as published (the translation, then its footnotes — the
markers in the text point at them), QuranEnc is credited in Settings →
About with the version each edition was checked against, and the app
reads the API's current revision. Not taken from QuranEnc: Abu Bakr
Zakaria's Bengali, which answers at the API but is absent from its
published list, so has no version to name; the same text is in the tafsir
registry from the Quran.com corpus.

### Tafsir, second round

All 114 surahs each, and all measured on disk, from the complete mirror
build of 2026-11-05.

| Language | Edition | Source | On disk |
|---|---|---|---|
| Indonesian | Tafsir Jalalain `id-tafsir-jalalayn` | Tanzil `id.jalalayn` | 2.8 MB |
| Indonesian | Al-Muntakhab, Quraish Shihab `id-tafsir-muntakhab` | Tanzil `id.muntakhab` | 2.6 MB |
| Russian | Kuliev with as-Sa'di's commentary `ru-tafsir-kuliev-alsaadi` | Tanzil `ru.kuliev-alsaadi` | 10 MB |
| Russian | Ibn Kathir `ru-tafsir-ibne-kahtir` | Quran.com | 16 MB |
| Arabic | as-Sa'di `ar-tafseer-al-saddi` | Quran.com | 6.0 MB |
| Arabic | aṭ-Ṭabarī, Jāmiʿ al-Bayān `ar-tafsir-al-tabari` | Quran.com | 61 MB |
| Arabic | Ibn ʿAṭiyya, al-Muḥarrar al-Wajīz `al-muharrar-al-wajiz-ibn-atiyyah` | Quran.com | 64 MB |
| Urdu | Bayan ul-Quran, Israr Ahmad `ur-tafsir-bayan-ul-quran` | Quran.com | 9.7 MB |
| Bengali | Abu Bakr Zakaria `bn-tafsir-abu-bakr-zakaria` | Quran.com | 14 MB |
| English | al-Mukhtasar `en-tafsir-al-mukhtasar` | Quran.com | 1.8 MB |
| Turkish | el-Muhtasar `turkish-mokhtasar` | Quran.com | 1.9 MB |
| French | al-Mukhtasar `french-mokhtasar` | Quran.com | 2.0 MB |
| Spanish | al-Mukhtasar `spanish-mokhtasar` | Quran.com | 1.8 MB |
| Chinese | 古兰经简明注释 `chinese-mokhtasar` | Quran.com | 1.3 MB |
| Hindi | अल-मुख़्तसर `hindi-mokhtasar` | Quran.com | 4.6 MB |

Tanzil files the three Indonesian and Russian texts as translations; they
are tafsir, as `ar.muyassar` was, so they are in `TAFSIR_EDITIONS` under
a `source: 'tanzil'` and never in the translation list.

**Not added.** The corpus's `tr-tafsir-ibne-kathir` (1.1 MB for the whole
Qur'an) is the ayah's meaning and nothing else — a translation wearing a
tafsir's name — and its `in-tafsir-jalalayn` is empty; of the big Arabic
classics, al-Tabari and Ibn ʿAṭiyya's al-Muḥarrar al-Wajīz were added on
2026-11-26 at the maintainer's request (every āyah has text in both);
al-Qurtubi, al-Baghawi and al-Wasit were not measured.
Quran-only readings (Yüksel, Öztürk) and the Shia translations (Qarai,
Shakir, Najafi, Jawadi) were left out: the first on reliability, the
second because every text in the app is Sunni and adding them is a
positioning decision, not a quality one.

### The picker

With twenty-nine translations and twenty-five tafsirs the ayah sheet's row of
chips became two rows (`src/quran/mushaf/EditionPicker.tsx`): a language,
then — where the language has more than one — an edition within it. The
companion-text sheet, already grouped by language, is unchanged.

### The mirror — a release per edition

`scripts/mirror/build-mirror.ts` reads both registries, fetches every
edition from its own source and writes one directory per release tag. They
were built and uploaded on 2026-11-05, so the app reads these editions from
this repository and asks a source only when the mirror cannot answer — an
edition whose release is not there yet simply comes from its source, which
is the same fallback a 404 has always taken.

Uploading all of it is 4,560 assets, which is close enough to GitHub's
5,000-an-hour API limit that it does not fit in one window; the upload
script skips what is already uploaded, so it is re-run until it reports
every tag complete.

**A release holds at most 1,000 assets.** GitHub refuses the 1,001st with
`422 file_count limited to 1000 assets per release`. One tag for all the
tafsir was fine at six editions and 684 files; twenty-five editions are
2,850, and the fifteen fetched translations another 1,710. So an edition
gets a release of its own, 114 assets in it:

```
data-tafsir-<edition>/<surah>.json
data-translation-<edition>/<surah>.json
```

`editionMirrorTag` in `src/config/mirrors.ts` works the name out on the
app's side, and the builder writes the same one. The tag comes from the
edition's id, which never changes — a tag derived from a POSITION in the
registry would have moved under the editions already on someone's phone
the first time that list was reordered, and it is deliberately ordered
(the order decides the defaults). It is the shape
`data-namazvakti-<year>` already uses, for the same reason.

`data-tafsir-v1` is **frozen**: every version up to 2.35.0 reads its six
editions from it, so it keeps its 684 files and must not be deleted while
those versions are out there. Nothing new is written to it.

Rebuilding and uploading, after adding an edition:

```sh
node scripts/mirror/build-mirror.ts /tmp/mihrab-mirror   # resumable; skips what it has
# then, per new tag: gh release create <tag> … && gh release upload <tag> <files>
```

The build is resumable (a file already written is kept) and polite: one
request pool per source, six at a time for the CDN and two for
alquran.cloud, which answers a sixth concurrent request with 429.

Mihrab Web is the exception. A release asset is served without an
`access-control-allow-origin` header, so a browser cannot read it; the web
app goes to the sources, which all do send one. That is why
`mirrorSurah` returns null under `IS_WEB_APP` rather than trying and
failing.

## The transliteration under each ayah — 2026-11-24

Asked for in a Play review ("add pronunciation in the Quran menu like the
pronunciation in the prayer and tasbih menu"). Code: `src/quran/transliteration.ts`,
the editions `QURAN_TRANSLITERATIONS` in `src/quran/translations.ts`.

There is no one way to write Arabic in Latin letters, so there are four
editions and the one shown follows the app's language until the reader
picks another:

| Edition | Spelling | For | Source | Licence |
|---|---|---|---|---|
| `translit.en-simple` | Bismillaahir-rahmaanir-raheem · dhaalika | English, Bengali, Hindi, Urdu | risan/quran-json `en-simple` | CC BY-SA 4.0 |
| `translit.en` | Bismillāhir-raḥmānir-raḥīm · dhālika | every other language | risan/quran-json `en` | CC BY-SA 4.0 |
| `translit.id-skb` | yaumid-dīn · żālika · syai' | Indonesian | risan/quran-json `id-skb` | CC BY-SA 4.0 |
| `tr.transliteration` | raḥîm · ẕâlike · şey' | Turkish | Muhammet Abay, Tanzil's list, via alquran.cloud | Tanzil's terms for translations: non-commercial use, with the link back |

- **risan/quran-json** (github.com/risan/quran-json, served from
  quran-json.risanb.com; the data is built, not committed, so there is no
  tag to pin). Its three transliterations are **generated by rule** from the
  Arabic of the Mushaf Standar Indonesia (Kemenag, Ḥafṣ): the connected-
  reading and pausal rules applied, then spelled by a table. `id-skb` is the
  SKB 1987 convention Kemenag itself writes in. The project says of them:
  "machine-generated; not yet reviewed by a qualified reader", and Settings →
  About says they are generated, and that they were checked here. Kemenag's own Latin text is protected and is
  not used by them or by us.
- **The full check (2026-11-24), every ayah of each** — `tools/transliteration-check`,
  whose README has the method and the lists. The Latin text was derived a
  second time from the bundled Arabic by a program written here, and each
  edition compared with it letter for letter: consonants, vowels, lengths,
  doubling, the joins between words.
  - **The three generated editions are one text** (the Indonesian and the
    plain English are the scholarly one respelt, in every ayah), and 6,222
    of its 6,236 ayahs are what the Arabic says. **Fourteen are not**: ten
    with a wrong word (7:196, 21:71, 21:88, 25:49, 26:14, 27:36, 46:33,
    59:7, 75:40, 81:9) and four with a join unlike the edition's own
    everywhere else (2:96, 3:30, 3:112, 74:40). The app puts these right
    as it reads them (`src/quran/transliterationCorrections.ts`), from the
    mirror or from the host alike; the stored and mirrored files stay as
    served. CC BY-SA asks that a change be said: it is said here, in the
    code and under Settings → About. Not yet reported upstream.
  - **Abay's Turkish is less exact than the generated text.** 5,900 ayahs
    match; 185 differ only in where he pauses; 23 write a length the script
    shows and the reading does not; **113 have a wrong letter, length or
    word** (emphatics, unassimilated articles, a singular for Ḥafṣ's
    plural, and in 29:13 and 29:46 words that are not the ayah's).
    **The 113 are put right as they are read** (the maintainer's decision,
    2026-11-25), exactly as the fourteen are: one fragment of one ayah,
    only when it is there, in his own spelling — the corrected word as he
    writes it elsewhere (`src/quran/transliterationCorrections.ts`, 123
    places). Each was proved by the check that found it: with the fragment
    replaced, the ayah reads as the Arabic does
    (`tools/transliteration-check/fixes_tr.py`). Where he pauses, and the
    23 lengths (enâ, ûlî, lâkinnâ), are his convention and are left. The
    stored and mirrored files stay as served, and Settings → About gives
    the count. His text is used under Tanzil's terms for translations;
    the change is to what is shown, and is said.
  - **Left to readers, with a way to say it.** No reciter has read these
    lines and there is none to ask. In the sheet that opens on an ayah,
    under the Transliteration switch, "A word spelled wrong in this ayah?
    Report it" opens a GitHub issue (label `transliteration`) already
    holding the edition, the ayah and the line as shown
    (`src/quran/transliterationReport.ts`); the app itself sends nothing.
    A report that holds becomes a row in the corrections.
  - **What the check is not:** a program checked a program and a second
    text checked both; two of the ten errors were in the program too and
    only the second text showed them. Nobody who recites the Qur'an has
    read these lines.
- **The edition tried first, and dropped.** alquran.cloud's
  `en.transliteration` ("English Transliteration", no author or licence
  named) went to `main` for a few hours on 2026-11-24 and was in no
  release. The same comparison found it wrong where the other two agree:
  37:60 is given as "Inna haazaa falya'ma lil'aamiloon" (half of 37:61),
  27:54 ends with 27:55's "qawmun tajjhaloon", 70:13 reads "faseelathil";
  and it breaks words ("as haabul"). A reading aid with a wrong ayah in it
  is worse than none.
- **Russian:** alquran.cloud's `ru.transliteration` is not fit to show
  (letters spaced apart, Arabic pause marks left in, mixed alphabets).
- **Looked for and not found, with a licence:** a Bengali-script, a
  Devanagari, a Cyrillic or a Chinese transliteration of the whole Qur'an,
  and one in Swedish, German, French or Spanish spelling. Those readers get
  one of the Latin ones above.
- **This repository's mirror first, the hosts second** (maintainer's
  decision, 2026-11-24). Each edition has a release of its own,
  `data-translation-<edition>`, 114 files exactly as the source served them
  on 2026-11-24 — the text that was checked above, so a change upstream
  does not reach readers until the mirror is rebuilt and looked at again.
  The app asks the mirror, and the edition's own host only when the mirror
  cannot answer (Mihrab Web always asks the host: a release asset has no
  CORS header). Each release's notes carry the credit and the licence.
  Rebuild: `MIRROR_ONLY=transliteration node scripts/mirror/build-mirror.ts`,
  then upload as for the translations. Abay's Turkish is mirrored on the
  same footing as the Tanzil translations already are.
- **Ḥafṣ only.** Shown only under an Arabic text that is Ḥafṣ
  (`transliterationFits`: the Madinah and IndoPak prints), never under
  Warsh, Qālūn or Shuʿbah.
- **Not a translation.** Never in the picker, never a default, not
  searched, not shared. Off until switched on.

## The Isa García Spanish translation — issue #37, SHIPPED 2026-09-08

The app shipped one Spanish edition, Julio Cortés. #37 asked for a
second: Muhammad Isa García's translation, which Quran.com uses. It now
ships as `es.garcia`, **beside** Cortés and not in place of it — Cortés
stays first in `QURAN_TRANSLATIONS` and therefore stays what
`defaultEditionForLocale('es')` returns, so nobody's reading changes
unless they choose it.

### Licence

Same slot as the other twelve. The text is the **Tanzil** edition of
García, redistributed by Tanzil under **CC BY 3.0** with the standing
condition that copies are verbatim (no modification) and attributed to
the Tanzil Project. That is the identical basis on which Cortés,
Bernström, Hamidullah, Bubenheim, Diyanet, Kuliev and Ma Jian already
ship, so #37 adds no new licence regime and nothing new for the F-Droid
build to answer for.

QuranEnc also publishes a García edition, under its own seven
conditions (no modification, credit quranenc.com, name the version,
keep transcript info, report errors, track the latest revision). It
was not used. Its terms are workable but they are a *second* regime to
honour, and its text is a later revision than the one the rest of the
Spanish tooling in this app is aligned to. Tanzil was already the
answer for every other edition here; adding a fourteenth from the same
place keeps one rule instead of two.

### Where the bytes came from, and how we know they are the right ones

Neither tanzil.net nor quranenc.com nor api.alquran.cloud is reachable
from this development environment (see the allowlist note above);
`raw.githubusercontent.com` is. So the file was assembled from GitHub
mirrors, and then **proved** rather than trusted:

1. **Two independent mirrors, compared against each other.**
   `jomtek/quran-translated` (`es.garcia/{1..114}`, one ayah per line)
   and `Damarcreative/QuranAPI` (`surah/{n}/es-garcia.json`) were both
   downloaded in full. After dropping the basmalah row that
   Damarcreative prepends to every surah but 1 and 9, the two agree on
   **all 6,236 ayahs, character for character**. Two unrelated
   repositories do not converge on 6,236 identical strings by accident.

2. **Both compared against a copy that names Tanzil as its source.**
   `fawazahmed0/quran-api` carries `spa-muhammadisagarc` with
   `"source": "http://tanzil.net"` in its `editions.json`. That
   aggregator strips punctuation, so the comparison normalises
   punctuation away on both sides — and then **6,235 of 6,236 ayahs
   match exactly**. The one exception, 26:69, is a leading "Y " the
   aggregator dropped.

3. **The same test, run against an edition we already had, as a
   control.** The aggregator's `spa-juliocortes` was compared to the
   `es.cortes.json` this app has shipped since v2.7.40 — which came
   from Tanzil through alquran.cloud. Same normalisation: **6,193 of
   6,236 exact, and every one of the 43 remainder is a punctuation mark
   or a muqaṭṭaʿāt backtick the aggregator removed**, not a word. That
   establishes what the aggregator does to a text we can already
   verify, which is what makes step 2 mean anything.

The shipped `assets/quran/translations/es.garcia.json` is built from the
mirror with punctuation intact (`jomtek`), keyed chapter → ayah exactly
like the other thirteen: 114 chapters, 6,236 ayahs, checked against the
per-surah counts of the existing corpus.

### If this needs redoing

Fetch the Tanzil text directly (`https://tanzil.net/trans/es.garcia`)
from a machine without the allowlist and diff it against the shipped
asset. If they differ, Tanzil is right and this file is wrong.

## The duʿāʾ khatm al-Qurʾān — issue #35, DECLINED 2026-09-07

Searched GitHub on 2026-09-07. **There is no usable dataset**, and the
reason is more interesting than the absence.

**It is not one text.** "دعاء ختم القرآن" names several different
supplications: the one printed at the end of many muṣḥafs, and — for
instance — the one attributed to ʿAbd al-Qādir al-Jīlānī, which turns up
in app repositories under exactly the same name. Choosing to ship one is
choosing between traditions, before any question of translation.

**Its provenance is contested, and the corpus says so.** The core of the
printed version — *اللهم ارحمني بالقرآن واجعله لي إماماً ونوراً وهدى
ورحمة* — appears in OpenITI's academic corpus of classical Arabic texts
(github.com/OpenITI), where it is quoted with its chain: reported by Abū
Manṣūr al-Muẓaffar b. al-Ḥusayn al-Arrajānī in *Faḍāʾil al-Qurʾān* and by
Abū Bakr b. al-Ḍaḥḥāk in *al-Shamāʾil*, through Abū Dharr al-Harawī. One
of the other places it turns up is al-ʿIrāqī's takhrīj of the *Iḥyāʾ* —
the section collecting reports **for which he found no isnād**.

### The decision, and why

**Mihrab does not ship it.** Not because it is disliked, and not because
nobody asked — it was requested with a reference, by someone who has
given this project more good reports than anyone.

Every dua in this app names its collection and stands on it. That rule is
what the Duas screen is worth: a reader can check any line in it against
a book. The printed khatm duʿāʾ cannot meet that bar. Its best honest
citation is "printed in most muṣḥafs", and the report behind it is one
al-ʿIrāqī lists among those for which he found no isnād. Printing it
beside sixty entries that each cite Bukhārī or Muslim would either
mislead by association, or need a disclaimer explaining that this one is
different — and a disclaimer on a supplication is a strange thing to hand
somebody who has just finished the Qurʾān.

There is also no single text to ship. The muṣḥaf version and the one
attributed to ʿAbd al-Qādir al-Jīlānī share the name, so shipping "the"
khatm duʿāʾ means picking a tradition on the reader's behalf, silently,
in an app used across all of them.

### What would change the answer

- A khatm supplication with a chain that stands — then it goes in like
  any other entry, citing that chain.
- A ruling from a scholar this project can name, that the printed text is
  sound enough to carry, and a form of words on screen that says exactly
  what it is.

Neither is a research task. Both are somebody's judgement, on the record.

Nothing stops a reader saying the duʿāʾ from the muṣḥaf in front of them;
this is about what the app puts its own name to.

---

## Warsh recitations — issue #46, SHIPPED 2026-09-13

A reader on a Warsh page had no Warsh voice to hear it in: all
forty-two recordings in `src/quran/audio/reciters.ts` were Ḥafṣ, which
went without saying while Ḥafṣ was the only muṣḥaf in the app.

### Where the bytes come from

EveryAyah keeps its non-Ḥafṣ recordings under `data/warsh/`, the same
host and the same per-ayah naming the other forty-two stream from, so
this adds no new source and no new licence regime — it is the
arrangement `docs/quran-reader-plan.md` records for recitation audio,
applied to two more folders.

| id | EveryAyah folder | probes |
|---|---|---|
| `warsh-dosari` | `warsh/warsh_ibrahim_aldosary_128kbps` | 1:1, 2:286, 114:6, 18:10, 36:1 — all 206 |
| `warsh-jazaery` | `warsh/warsh_yassin_al_jazaery_64kbps` | 1:1, 2:286, 114:6, 18:10, 36:1 — all 206 |

### The one that did not pass

`warsh/warsh_Abdul_Basit_128kbps` answers 206 at 1:1, 2:255, 2:285 and
114:6 — and **404 at 2:286**. The last ayah of al-Baqarah is missing from
the set. The probe list in `reciters.ts` exists precisely so a partial
set cannot pass, and a recitation that stops before the end of a surah is
not one to hand somebody mid-reading. If the folder is ever completed,
the entry is three lines.

### Word timings

Neither has them, and neither will soon: quran-align's corpus is Ḥafṣ and
timings are per-recording, so ayah-level highlight is the ceiling — the
same ceiling thirty-three of the Ḥafṣ recordings already sit at.

---

## Whole-surah recitations (mp3quran.net) — issue #110

Fifteen recordings in one file per surah, among them the first Qālūn
and Shuʿbah voices in the app and Mahmoud Khalil Al-Husary in Warsh
(issue #110). The app cuts each surah into ayahs with boundaries bundled
under `src/quran/data/surahRecitations/` and plays them from a full download
only. Every boundary was confirmed from the words (below), and the app cuts
them as exactly as a file per ayah. The one surah that could not be —
Al-Buʿayjan's Ṭā-Hā, whose recording ends partway through ayah 133 — is left
out of that voice altogether (the table's `x`): never played, streamed or
downloaded in it, and the ayah sheet says the recording is incomplete.

### Where the bytes come from

`https://cdn.mp3quran.net/audio/<reciter>/<rN>/SSS.mp3`, one per surah,
with the ayah start and end times mp3quran.net publishes for the same
recording (`/api/v3/ayat_timing?surah=S&read=<moshaf>`). The site's privacy
policy carries its only terms, in a "Copyrights" section: all rights are
available to everyone, and any visitor or developer may copy its material.
Credited in Settings → Attributions.

### How a recording was chosen

Only recordings with published ayah timings are usable at all. Of those,
each candidate was checked (October 2026) before going in:

* every surah's file present and every surah's timings present;
* the timings in the reading's own count (Madani for Warsh and Qālūn,
  6,214; Kufan otherwise, 6,236), in order, ending inside their files;
* a constant bitrate, so a jump to an ayah lands where it should;
* on eight sample surahs (1, 67, 78, 97, 103, 108, 112, 114 — the short
  ones, where a clipped syllable matters most), each ayah start measured
  against the pauses in the decoded audio.

Passed and shipped: Husary (Warsh, Qālūn), Al-Koshi (Warsh), Al-Hudhaify
(Qālūn, Shuʿbah), Az-Zahrani, Al-Maasaraawi, Balilah, Al-Dosari (Ḥafṣ),
Al-Hashim, Al-Tunaiji, Al-Salemi, Al-Buʿayjan, Al-Dukhain, Al-Yamani.

Passed and left out: Hasan Saleh, Abdullah Al-Mousa, Ahmad Al-Nufais, Majed
Al-Zamil and Abdulmohsin Al-Harthy — the five with the most ayahs the
pause alignment could not place (86 to 372 each), and among the least
listened to of the twenty. Placing every ayah of a recitation by aligning
it against the text (below) is a long job per reciter, and these were not
worth it.

Left out: Mohammad Saayed (Warsh — timings numbered by the Ḥafṣ count,
starts mostly wrong, five surahs' timings past their files), Omar
Al-Qazabri (Warsh), Ad-Dokali Mohammad Al-ʿAlim (Qālūn), Mustafa Ismail,
Abdullah Khayyat and Raad Al-Kurdi (starts off by more than a second too
often; Al-Kurdi's al-Muʾminūn and ar-Raḥmān timings run ~50 s past their
files), and Khalid Al-Jileel, whose eight sample surahs were clean but whose
Āl ʿImrān timings end 12 s past its 3,723-second file — the whole-book check
in `align.py` caught it. Borderline and not taken: Idrees Abkr (Yā-Sīn's timings run 69 s
past its file), Maher Al-Muaiqly's mujawwad, Al-Obaikan, Al-Thubaiti,
As-Sayegh. Duplicates, measured not guessed: "Al-Qaria Yassen" is the
EveryAyah Yassin Al-Jazaery already here (the same recording, ayah by
ayah), and "Ahmad Nauina" is Ahmed Neana.

### The boundaries

`tools/surah-audio/align.py` decodes every surah of every recording and
moves each published boundary onto the pause nearest it, within 0.75 s,
judging "quiet" against the passage around it. A boundary with no pause in
reach — a reciter who runs one ayah into the next — keeps the published
place, and the tool counts them; so does a boundary whose move would cross
its neighbour (short ayahs: "Ḥā Mīm", ar-Raḥmān's refrain). Any surah
failing the count, order or length checks keeps the whole recording out.

Each table also carries every surah file's exact size (`z`;
`tools/surah-audio/sizes.py` added them to the first tables from the
server's own Content-Length, and checked they sum to the size measured
when the audio was decoded). The app uses a surah file only at that size,
and marks a surah the server keeps serving at another as changed at its
source: the boundaries are the recording's, byte for byte.

### From the pauses to the words

`align.py`'s pauses were a first cut, and could not place a boundary where a
reciter runs one ayah into the next, or where the published time was far out.
`textalign.py` aligns each surah's text to its audio instead (a wav2vec2 model
fine-tuned on recitation, CTC forced alignment) and takes a boundary where one
ayah's last word ends and the next one's first begins; each is CONFIRMED only
when the alignment and the pause agree, or the words either side check out.
What it flagged (753 boundaries, about 0.8%) `resolve.py` heard again with a
second, independent model (`tarteel-ai/whisper-base-ar-quran`), transcribing
the seconds after and before every candidate — the alignment's, the pause's,
mp3quran's, and every other quiet stretch between the neighbouring
boundaries; a candidate stands when the next ayah's first words follow it
and the previous ayah's last words precede it. `realign.py` aligns what that
could not settle again between the confirmed boundaries either side, and
`verify.py` hears every surah's first and last boundary, confirmed or not
(an opening of disjoint letters — الٓمٓ, حمٓ — drawn out for seconds, or a
published start far out, had put some in the wrong silence); `realign.py
--suspect` takes those again. `picks.json` holds the two dozen decided by
reading the transcripts. `tables.py` folds the results into the bundled
tables (v3: a `c` bitset, one bit per boundary, confirmed or not; `x`, the
surahs the recording does not hold, written with `--exclude`).

Found and put right on the way: Al-Dukhain's Ghāfir, whose published timings
stop ~450 s short of the recording's end; Al-Buʿayjan's Quraysh, timed ~20 s
out; surahs opening with disjoint letters started after the letters instead
of before them; a basmalah spelt with a shaddah (at-Tīn, al-Qadr) not
stripped from ayah 1; joins a reciter goes back over and recites again (the
boundary falls where the ayah is first recited). Al-Buʿayjan's Ṭā-Hā file ends
partway through 20:133, so 134 and 135 are not in it at all — hence `x`.

Streaming keeps that rule: before a surah is streamed, the server is asked
for the file's size (a HEAD request), and only an exact match is played.
Short surahs (up to 30 MB) are saved to the device as they are listened to,
checked the same way. A listener who hears an ayah start or end in the
wrong place can report it from the ayah sheet (shown only for a surah with
an unconfirmed boundary): a GitHub issue with the recording, the ayah and its
current boundaries, for a corrected table.

## The Clear Quran (Dr. Mustafa Khattab) — issue #46, BLOCKED 2026-09-13

Requested alongside the Warsh work. **It is not shippable today**, and the
reason is a licence rather than a missing file.

### What the search found

- **Not in the Tanzil corpus.** `api.alquran.cloud`'s English translation
  list — the source all fourteen bundled editions came from — has
  seventeen entries and Khattab's is not among them (checked
  2026-09-13).
- **Not in Quran.com's public API either.** `api.quran.com/api/v4/
  resources/translations` returns 126 translations; none of them is
  Khattab's, under that name or the author's.
- **The rights sit with a publisher.** *The Clear Quran* is Dr. Mustafa
  Khattab's translation, published by the Book of Signs Foundation. Where
  it appears in other apps it appears by arrangement with them.

### Why that settles it

The first paragraph of this file is the bar: every dataset the app ships
is free and permissively licensed, and the F-Droid build's "no
proprietary content" constraint is honoured throughout. A translation
whose licence cannot be named in this table does not go in the table. The
same reasoning already keeps the QUL Warsh text and its QPC face out of
the build (`docs/design/riwayat-plan.md` §1).

### What would change the answer

Written permission from the Book of Signs Foundation to redistribute the
text inside a free, ad-free app, including the F-Droid build. That is a
letter to write, not a dataset to find — the same shape as the Hisnul
Muslim permission noted above.

### The near-miss worth knowing about

`en.itani` in the Tanzil corpus is **"Clear Qur'an" by Talal Itani** — a
different translation with a confusingly similar name, which is what a
search for "Clear Quran" usually turns up first. It is available on the
terms the other fourteen editions already ship under. It is not what was
asked for, so it is not in the app; it is written down here so the next
person to look does not mistake one for the other.

---

## Tajweed colours — SHIPPED 2.26.0 (Ḥafṣ) and 2.27.0 (Warsh)

### The fonts

The KFGQPC **QPC V4 Tajweed** page fonts, one per page, COLR/CPAL colour
fonts with the same glyph codes as the QPC v2 fonts the muṣḥaf already
draws. Source of truth: the Quranic Universal Library's font resources
(<https://qul.tarteel.ai/resources/font>); the build fetched a verbatim
mirror of that download (`YaseenDotDev/quran-qcf-v4`) and checked every
glyph the layout draws is in each file. Terms: KFGQPC's copyright page
for software use (<https://dm.qurancomplex.gov.sa/copyright-2/>), the same
terms the v2 fonts ship under. A permission request to QUL (issue #766 on
their tracker) was open and unanswered when this shipped.

`scripts/mushaf/build_tajweed_assets.py fonts` rewrites them: base-ink
layers to the foreground colour, the medallion fills cleared, one palette
per file. Hosted as two releases on this repo —
`mushaf-fonts-v4-tajweed-light` and `mushaf-fonts-v4-tajweed-dark`, 604
assets each (GitHub caps a release at 1,000) — and fetched on demand.

### The rules

Per-word rule spans from the quran.com API v4,
`verses/by_page/{p}?words=true&word_fields=text_uthmani_tajweed`
(<https://api-docs.quran.com/>), stored with the API's own word text in
`assets/quran/tajweed/{NNN}.json` (`build_tajweed_assets.py rules`). The
markup has no rule for tafkhīm; the build reads that off the fonts — a
word whose glyph has a layer in the tafkhīm ink carries the rule.

Also considered: `cpfair/quran-tajweed` (CC BY 4.0, Ḥafṣ, Tanzil text) —
a sound fallback if the API's markup ever stops being available.

### Warsh — issue #58

No published Warsh tajwīd data was reliable enough to colour a muṣḥaf
people memorise from (`ahkam_tajweed` was tested and set aside on the
issue: the basmalah's rāʾs, ذِكْراً, qalqalah after naql). So the rules
are Mihrab's own, in `scripts/mushaf/warsh_tajweed.py`, over the KFGQPC
Warsh text the app already fetches (Quranpedia `mushafs/4`). That text
writes most of the recitation into its orthography — an assimilated nūn
bare, tanwīn open, iqlāb's small mīm, naql moved onto the letter, taqlīl
as the low dot — and the script reads it, adding the rules the text does
not write (the rāʾ, the lām, madd al-badal, līn before a hamza) from
*Uṣūl riwāyat Warsh min ṭarīq al-Shāṭibiyyah — suʾāl wa-jawāb* (Muḥammad
Aḥmad ʿAbd al-Jalīl), the reference proposed on the issue.
`scripts/mushaf/test_warsh_tajweed.py` holds the issue's fixtures, each
cited, and `build_warsh_tajweed.py` will not write the files unless they
pass.

`assets/quran/tajweed-warsh/{NNN}.json` is the Ḥafṣ shape with a hash
where the word would be: Mihrab does not redistribute the Warsh text, so
the files carry FNV-1a hashes of each word and the app colours only a
word whose text on the device hashes the same.

## Word study: the Quranic Arabic Corpus, issue #147, 2026-12-03

The plan and its measurements are `docs/quran-word-study-plan.md`; this is
the record of what is downloaded, on what terms, and what was left out.

### What is downloaded

`kaisdukes/quranic-corpus-api` on GitHub, the data of the Quranic Arabic
Corpus 2.0, by the corpus's author, Kais Dukes. Pinned commit
`17a9062416eccc332111ef3e84f74072d709e187` (2023-09-04), files under
`src/main/resources/data/`:

| File | Bytes | SHA-256 | What it is |
|---|---|---|---|
| `translation/word-by-word.txt` | 858,475 | `f732efe12ed56c36c2f94525ed28f4b4e9a4290bdf31a2640bc210d6a9e015d5` | One English meaning per word, 77,429 lines |
| `morphology.txt` | 2,617,763 | `f1d3417be9aac22d54fff9ddc34db0818d7f490d836471a0d9163b3a2c11c065` | Segments, parts of speech, lemmas, roots and features, one line per word |
| `lemmas.txt` | 38,598 | `631fd141d1a0d7b771b638bf8a30a73c97391e5086af98978b9260062cf1ee04` | English glosses of 1,595 lemmas, mostly verbs |
| `syntax.txt` | 1,925,133 | `9a9037b23c2d8309838171af1b1d4d99528a4f07f8298e97a9d7fa04ce952491` | The dependency treebank: 7,373 graphs over 2,436 āyahs (surahs 1–9 and 59–114) |

The files carry no locations: line *n* is the *n*-th word of the muṣḥaf,
and the bundled layouts have the same 77,429 words with the same count in
every āyah (`__tests__/wordStudyAlignment.test.ts`).

Mirror first, original second, the same bytes checked against the same
pins: the release `data-qac-v1` of this repository
(`scripts/mirror/build-mirror.ts`, `MIRROR_ONLY=qac`; not marked Latest),
then `raw.githubusercontent.com` at the pinned commit. The four files,
`NOTICE.txt` and `manifest.json` were downloaded back from the release and
matched by SHA-256 when it was published. Not offered in the browser (no
storage there).

### Terms

- The corpus states its licence as the GNU GPL
  (<https://corpus.quran.com/license.jsp>), which this AGPL-3.0 app can
  include. Its terms ask that the source be clearly named, that a link be
  made to corpus.quran.com, that its copyright notice be kept with verbatim
  copies, and that the file not be changed.
- So the four files are hosted and stored byte for byte; everything the
  app derives is built on the device; the credit and the link are in
  Settings → Attributions (and, with the feature, under the words it
  shows); `scripts/word-study/NOTICE.txt` carries the corpus's notice and
  travels with the mirrored files and the test excerpts.
- The GitHub repository itself has no licence file; the basis is the
  corpus's own licence page. The corpus's located morphology v0.4 (6,181,227
  bytes, SHA-256
  `910b721a8f04f4334ac5d4c62b19e858f5d720c525bb975f2e750ea2c6bb532d`)
  carries the same terms in its header. It is used only to make the test
  fixtures and is never shipped.

### Looked at and left out

| What | Why | What would change it |
|---|---|---|
| `irab.tsv` in the same repository (Arabic iʿrāb prose, 12 MB) | It is the text of *al-Iʿrāb al-Mufaṣṣal*, a modern book by a third party; the corpus states no terms for it | Stated terms from the book's rights holder |
| The ontology of concepts | Not in the repository; only on the website | A published data file |
| Tarteel's library (QUL): word-by-word in ten more languages, mutashābihāt, themes, topics | Every resource page says "Licence: Not yet confirmed", and a download needs an account | A licence stated on the resource's page |
| `mustafa0x/quran-morphology` (Arabic-script fork with fixes) | No licence on the fork | Useful as a reference for the Arabic terms only; do not ship its files |

## HadeethEnc — the terms a shared card must meet (recorded 2026-12-15)

The hadith packs (`scripts/hadith/build-packs.ts`) are HadeethEnc.com's
translations, explanations, grades and topics, republished unmodified.
A daily card shared outside the app republishes them again, so the card
must meet HadeethEnc's own conditions, read on 2026-12-15 from the
"Terms and Policies" of <https://hadeethenc.com/en> and the API's overview
(<https://documenter.getpostman.com/view/5211979/TVev3j7q>):

| Condition (HadeethEnc's) | How the card meets it |
|---|---|
| No modification, addition or deletion of the content | The text is drawn exactly as the pack holds it. A hadith whose translation or explanation does not fit one card is not a candidate (docs/daily-cards-plan.md §6); nothing is shortened to fit |
| Clearly refer to the publisher and source (HadeethEnc.com) | "Source: HadeethEnc.com" on every hadith card and in its shared text (`src/daily/card/credits.ts`) |
| Mention the version number when republishing a translation | The pack's retrieval date, which is the version the API offered (`hencVersion` in `src/hadith/library.ts`), after the source: "Source: HadeethEnc.com · 2026-11-25" |
| Keep the translation's version information with it | The same line, on the card and in the shared text |
| Notify HadeethEnc of any note on a translation | A process matter: notes go to HadeethEnc, never into the text |
| Keep to the latest version | The packs are rebuilt and replaced as before (`packUpdates.ts`); a card reads whatever pack the device holds |
| No inappropriate advertisements beside the content; translations stay free | The app has no advertising and nothing behind a paywall |

The same shape of terms governs QuranEnc's translations (same publisher,
IslamHouse), which the cards meet the same way (`quranencVersions.ts`).

## EveryAyah — recitation in shared videos (recorded 2026-12-15)

The card videos (docs/daily-cards-plan.md §8) put a reciter's per-ayah
recordings under the card and let the reader share the MP4. The
recordings are the reader's own: Ḥafṣ from EveryAyah's `data/` folders,
Warsh from `data/warsh/` (above).

**What EveryAyah states.** Nothing. Its front page was read on 2026-12-15:
no licence, terms of use, copyright notice or condition on the audio, and
no page named terms, licence, copyright or about. Its only link of that
kind is "Contact Us", which goes to the Quran.com help desk
(`quran.zendesk.com`). So nothing forbids this use, and nothing grants it.

**The decision (D34, confirmed by Hassan 2026-12-15).** Video is offered
on the same footing as the reader's audio today:

| What | How |
|---|---|
| Who makes it | The reader, on their own device, from recordings the app already plays |
| Who distributes it | The reader, through their share sheet; the app hosts and sends nothing |
| Credit | The reciter's name on screen and in the shared text, beside the card's other credits |
| Which recordings | Per-ayah only (D35): the Ḥafṣ and Warsh reciters the reader offers |

This is a judgement, not a clearance. If EveryAyah, or the reciter of a
recording, states terms that forbid it, that reciter leaves the video
picker and stays in the reader. Re-read the site when video ships and at
each release that touches it, and note the date here.
