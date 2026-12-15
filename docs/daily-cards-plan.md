# Daily cards — the ayah of the day, the hadith of the day, and a card to share

Status: **plan, nothing built.** Written 2026-12-15, revised the same day.

Written to be carried out phase by phase, including by an agent running
unattended: every decision has a default (§10), and every phase has its
files and its "done when" (§9). Where a run meets a choice this plan does
not settle, it does what fits the plan and earlier work, and reports it
at the end.

One feature in five parts. Each part ships on its own:

1. **A hand-picked ayah of the day.** An ayah, joined by the ayat that
   complete its meaning, with the joining taken from the tafsir the
   reader uses (§1).
2. **A background library**: licence-clean, with no people, sorted into
   categories paired with the ayat (§2).
3. **A card editor** for portrait and landscape, on every platform Mihrab
   runs on, with sliders that cannot make the text unreadable, and every
   source named on the card (§3–§5).
4. **The hadith of the day** on the same editor (§6).
5. **Video**: the card with the unit recited by a reciter the reader
   chooses, previewed in the app and exported as an MP4 (§8).

---

## 0. What exists today

| Piece | Where | State |
|---|---|---|
| Verse of the day | `src/quran/search.ts` `verseOfTheDayRef`, `useVerseOfTheDay.ts` | **Random over all 6,236 ayat** (date-seeded hash). It can open someone's day on a ruling or half a sentence. This is what gets replaced. |
| Hadith of the day | `src/hadith/daily.ts`, `daily-list.json`, `scripts/hadith/daily-list.js`, `daily-picks.json`, `docs/hadith/daily-review.md` | Rule-drawn candidates, then human picks; 104 picks in 9 areas; a date-seeded **cycle shuffle** that keeps two days running in different areas. `reviewed: false`. **The model to copy.** |
| Share cards | `src/quran/mushaf/ShareAyahModal.tsx`, `src/screens/hadith/ShareHadithModal.tsx` | A fixed dark card, `react-native-view-shot` → `react-native-share`. |
| Tafsir | `src/quran/tafsir.ts`, `textSources.ts` | ~25 editions from the Quran.com corpus and Tanzil, mirrored on Mihrab's GitHub. **Al-Mukhtasar is in the app and mirrored for ar, en, fr, es, id, bn, ru, tr, zh and hi** (`tafsir.ts`; `data-tafsir-<id>` releases with all 114 surahs, checked 2026-12-15). **No short tafsir for de, sv or ur.** |
| Downloads | `src/config/mirrors.ts`, the download manager | GitHub Release assets first, the original host as backup. |
| Platforms | — | iOS, iPadOS, Android, Mac (Catalyst), Windows/Linux (Electron), Mihrab Web. Desktop and Web are developed together. |
| Libraries | `package.json` | view-shot, share, blob-util. No video, blur, Skia or slider library. |
| Recitation | `src/quran/audio/reciters.ts`, `audioStore.ts`, Media3 1.11 on Android | 61 entries: EveryAyah per-ayah MP3s (so each ayah's exact length is known), and whole-surah mp3quran recordings with published ayah times. Word timings for 9 (quran-align, CC BY 4.0). **Every recording belongs to one riwāyah.** |

### What the tafsir data says about joined ayat (checked 2026-12-15)

Some editions write **one commentary for a group of ayat**, and the corpus
stores that same text under every ayah of the group. Consecutive identical
texts are one group, and a script can read that.

| Edition | Writes | Example (al-ʿAṣr 103, aḍ-Ḍuḥā 93) |
|---|---|---|
| Ibn Kathir (en, ur, ar, bn) | groups, often large | 103:1–3 one text; 93:1–11 one text (~11,000 characters) |
| Muyassar (ar) | groups | 93:4–5 one, 93:6–8 one. **But** 103:1–2 and 93:1–3 share the surah's naming note, so the data groups them even though Muyassar's commentary does not. Data artefacts exist; the review sees every group. |
| Al-Mukhtasar (all languages), as-Saʿdī | ayah by ayah | no groups; the connection is in the words ("Except for those who…") |

---

## 1. The ayah of the day

### 1.1 The day's choice and the unit

The **anchor** is the day's ayah: one ayah, the same for everyone on a
given calendar day. The **unit** is what the card shows: the anchor plus
the ayat that complete its meaning. Each unit is at most **5 ayat**
(D1).

**The unit belongs to the tafsir.** A reader who shows tafsir sees the
unit *that* tafsir explains together, so the ayat and the commentary
beside them always match. Changing the tafsir can change the ayat on the
card. With tafsir off, the card shows the unit of the **reference
edition**, the reader's language's short tafsir (§1.3).

How a unit is found, per edition:

- **Grouping editions** (Ibn Kathir, Muyassar): the group containing the
  anchor, read from the data (identical consecutive texts). If the group
  is longer than the cap, that edition is **not offered for that day**,
  and the picker says why. Its commentary would explain ayat the card
  cannot show.
- **Ayah-by-ayah editions** (Al-Mukhtasar, as-Saʿdī): the reviewed
  extension in the picks file (§1.4), for example 103:1 → 103:1–3,
  because 103:2's commentary only completes the oath and 103:3's begins
  "Except for those". The first pass proposes the extension from the
  tafsir's wording, and a person confirms it.
- A unit is always **consecutive ayat within one surah**.

### 1.2 What makes an anchor eligible

Judged **ayah by ayah, on the unit it makes**, never by topic. All must hold:

- **Complete as its unit.** A reader with no other context gets the right
  meaning from the unit alone. The unit may come from the tafsir, but it
  must not *need* the tafsir to be read correctly.
- **Needs no occasion of revelation** (*sabab al-nuzūl*) to land right.
- **Wisdom or virtue to live by**: mercy, gratitude, patience, trust,
  honesty, justice, kindness to parents and neighbours, humility,
  remembrance, hope, reflection on creation.
- **Tasteful to someone who is not Muslim** reading it on a friend's story.
- **Out by kind:**
  - rulings (inheritance, divorce, punishments, fighting);
  - polemic about named groups;
  - threats aimed at specific people;
  - ayat about specific events or the Prophet's household;
  - the *muqaṭṭaʿāt*.
- **Fits a card** in its reference unit (§4.3).

### 1.3 Reference edition per language

The unit shown with tafsir off, and the edition preselected for tafsir on:

| Languages | Reference |
|---|---|
| ar en fr es id bn ru tr zh hi | Al-Mukhtasar in that language |
| ur | Ibn Kathir (ur), the tafsir available in the language. Its groups give the unit. |
| de sv | Al-Mukhtasar in English, labelled as English (D2) |

**Any downloaded edition can be chosen** for the card, in any language
(D2), with its own unit, as in §1.1. The reference edition only decides
the default.

### 1.4 How the list is made

The hadith pipeline, again:

1. `scripts/quran/daily-candidates.js`: a mechanical filter that drops
   ayat over the length cap and in ruled-out ranges, and the
   *muqaṭṭaʿāt*. It narrows the 6,236 down to a few thousand candidates.
2. `scripts/quran/tafsir-units.js` reads every edition's groups for every
   candidate from the mirror (§0), and records each group and its source.
3. **First pass (a draft for a person, never a decision):** for each
   candidate, in/out, a one-line reason against §1.2, a proposed area
   (§1.5), and a proposed extension for the ayah-by-ayah editions, citing
   the words in the tafsir that make the connection.
4. `scripts/quran/daily-picks.json`: **the human decision**, and the only
   input that counts. Each pick has:
   - `anchor`, `area`;
   - `units`: an extension per ayah-by-ayah edition, where it differs
     from the anchor alone;
   - optional `scene`: a background category for this ayah, overriding
     the area's pairing (6:97, the stars → night sky).
5. `scripts/quran/daily-list.js` writes `src/quran/daily-list.json` and
   `docs/quran/daily-review.md`.

**The review document is built to test the bar, not just to list picks.**
Each pick shows:

- the reference unit in Arabic, with one translation;
- **the ayah before and the ayah after** the unit;
- **the reference tafsir** for the unit;
- every edition's unit where it differs from the reference, with the
  group's source;
- one line: **how someone with no background would read it.**

A pick passes when the plain reading, the tafsir and the surrounding ayat
all agree. `reviewed: true` only after sign-off (D7).

**Size:** the first release ships ~120 picks that have been checked
carefully, and the list grows in later releases. The cycle (§1.6) works
at any length.

### 1.5 Areas (draft; the picking decides the final set)

| Area | e.g. |
|---|---|
| Mercy & forgiveness | 39:53, 7:156 |
| Gratitude | 14:7, 2:152 |
| Patience & hardship | 2:153, 2:155–157 |
| Trust in Allah | 65:3 |
| Character | 17:23–24, 25:63 |
| Justice & honesty | 4:135, 16:90 |
| Signs in creation | 3:190–191, 36:38–40 |
| Remembrance & prayer | 13:28, 2:186, 40:60 |
| Knowledge & reflection | 20:114 |
| Hope & ease | 2:286 (its opening), 94:5–6 |

### 1.6 Which day gets which

**Move the cycle code out of `hadith/daily.ts`** into `src/daily/cycle.ts`.
It is a seeded shuffle per cycle that keeps two days running in different
areas, with a cycle's first day never the previous cycle's last. Use it
for both lists. Nothing is stored, and everyone gets the same anchor on
the same calendar day. `verseOfTheDayRef` keeps its signature and returns
the anchor, so the Quran card, the notification and `useVerseOfTheDay`
are unchanged. A new `dailyAyahUnit(anchor, editionId)` gives the unit.

**Phase A (§9) ships this alone, before any images.**

### 1.7 Numbering across riwāyāt

**Everything stored is in the Ḥafṣ (Kufan) count**: anchors, units, the
tafsir groups, and every translation and tafsir the app reads. The card
shows the **reader's** muṣḥaf (§4.3). Warsh and Qālūn (Madani count),
al-Dūrī and al-Sūsī (the print's Basran-named count), and al-Bazzī and
Qunbul (Makki count) divide the same text into different ayat. So one
mapping, in one place, sits between the two. It reuses the functions
that fixed the same bug in playback (#83, `src/quran/riwayahAudio.ts`):

1. **Ḥafṣ unit → the reader's ayat:**
   `[riwayahAyahOf(r, s, first), riwayahAyahOf(r, s, last, end = true)]`.
   `end` takes the later half of a split, so the unit keeps its last
   words.
2. **The reader's ayat → what is shown beside them:** the union of
   `meaningSpan(r, s, a)` over every ayah in that range. `meaningSpan`
   is already exported from `riwayahAudio.ts` (added in `bea1fab6`,
   2026-12-14) and is what the ayah sheet's translation uses today
   (`AyahActionSheet.tsx`). It is `hafsSpan` plus al-Fātiḥah's one case:
   both the Madani and the Basri maps record 1:1 as Ḥafṣ `[1, 2]`, and
   `meaningSpan` trims that to `[2, 2]`. Use it as it is, with no wrapper
   and no second table. This is the
   Ḥafṣ span that the translation and tafsir are keyed by. Where a
   riwāyah ayah **merges** two Ḥafṣ ayat and only one of them was in the
   unit, the card shows the whole riwāyah ayah, and the translation and
   tafsir widen by that one Ḥafṣ ayah. Text is never shown without its
   meaning beside it, and an ayah is never cut. The widened span must
   still fit (§4.3), or that riwāyah gets the reference unit with tafsir
   off, with a line saying why.
3. **The header uses the reader's own numbers**, with no Ḥafṣ numbers
   beside them: Warsh shows "Al-Baqarah · 2:284–285" for Ḥafṣ
   2:285–286. A unit that becomes one riwāyah ayah shows that single
   number ("· 79:37" where Ḥafṣ has 37–38). The riwāyah is named in the
   credits (§3), which is what makes the numbers unambiguous.
4. **Al-Fātiḥah's first ayah** in a count that does not number the
   basmalah follows `meaningSpan`'s own rule (its meaning is Ḥafṣ 1:2).
5. **The tafsir edition picker** applies the same mapping to each
   edition's own unit. An edition whose widened span breaks the cap (D1)
   is not offered in that riwāyah.
6. **The day's anchor is the same passage for everyone;** only its
   numbers differ by riwāyah.
7. **From the reader** (§4.5), the marked range is already in the
   reader's numbers. It goes the other way, through `meaningSpan`, for
   the translation, tafsir and units.

Fit (§4.3) is measured per riwāyah as well as per language and format,
because the riwāyāt differ in wording and in where ayat break.

---

## 2. Backgrounds — the library

### 2.1 What may be in a picture

- **Licence:** only **CC0 / public domain**, from the sources in §2.6
  and on the terms written there, or **Mihrab's own** (photos you take
  yourself, or generated, §2.4).
  - **Not Unsplash**: its licence excludes compiling its photos into a
    similar service, and an in-app background gallery is close enough to
    that to be a risk.
  - **Not the Pexels Licence**: it forbids redistribution on wallpaper
    platforms. Only Pexels files marked CC0 are allowed, each checked
    individually.
  - This also keeps F-Droid free of the NonFreeAssets anti-feature.
- **No people at all**: no faces, silhouettes, hands or crowds. **No
  animals** (D3).
- **Nothing inappropriate**: no skin, no religious symbols of other faiths,
  no figurative statues, no alcohol, flags, logos or text, and no NASA
  insignia.
- **Calm** (design principles 1, 2 and 4): low detail where the text sits.

### 2.2 Every image works in both orientations

Each image is stored as **two crops**, portrait 1080×1920 and landscape
1920×1080, cut at build time around its `focus` point. Square and 4:5
cards take the centre of the nearer crop. Sources must be big enough for
both crops: **the short side at least 1920 px** (in practice look for
2500 px and up, which leaves room for the `focus` point). The build rejects
anything smaller, and never upscales.

**Thumbnails are separate files, and the picker uses nothing else.**
- Every image gets a small WebP thumbnail (~240 px on its long side,
  ~10–15 KB).
- **All thumbnails ship with the app, for every tier**, so the picker can
  show what is downloadable without a network request. They count
  toward the size budget.
- The picker strip decodes **only** thumbnails. A full crop is decoded
  once, for the card itself, when it is chosen, and released when
  another is chosen.
- The picker strip is virtualised, with fixed item sizes, so scrolling
  through every category never lays out more than what is on screen.
- A test checks that the picker component's image sources can only be
  thumbnail paths.

### 2.3 The manifest

`scripts/backgrounds/sources.json` (hand-edited) → generated
`assets/backgrounds/manifest.json`:

```
{ id, category, tier: "standard" | "extended" | "full",
  crops: { portrait: {file, sha256, bytes}, landscape: {…}, thumb: {…} },
  source: { url, author, institution,          // provenance only, never fetched by the app
            licence: "CC0-1.0" | "PD-USGov" | "PDM-1.0" | "Mihrab",
            retrieved, licenceEvidence },      // the page text or API field that states the licence (§2.6)
  lum: { portrait: number[8][8], landscape: number[8][8] },   // mean luminance per cell
  busy: { portrait: number[8][8], landscape: number[8][8] },  // local contrast per cell
  scrim: "#0B1221",            // the picture's own dark hue, measured: the tint of its dim (§4.6)
  focus: [x, y],
  reviewed: bool }
```

`lum` and `busy` are what the readability rules in §5 work from, measured
at build time so the phone does no image analysis.

- **You review every image and video yourself.** The build generates a
  contact sheet, `docs/backgrounds/review.html`, showing every item, both
  crops, its source link, licence, category and tier on
  one page. You mark each one keep or drop in `sources.json`, and
  `reviewed` comes only from that. **An agent never sets `reviewed`**, and
  the build refuses to ship any item not marked by you.
- **A jest gate** fails on:
  - a licence outside the allowed set, or a missing source URL;
  - a hash mismatch, or a source too small for its crops;
  - a category with fewer than 4 images;
  - an area or `scene` that names a category that does not exist.
- Attribution for every image is listed in Settings → About, even where
  the licence does not require it.

### 2.4 Three download tiers

The tiers are cumulative, and each is one choice in the **existing
download manager**, which shows its size before downloading and lets it
be deleted and counted in storage.

| Tier | What it holds | Where | Budget |
|---|---|---|---|
| **Standard** | The generated backgrounds (Sky moods, gradients, quiet patterns: 0 bytes, with slow motion for video), one photo per category, and **every tier's thumbnails** | In the app | **≤ 4 MB** added to the app |
| **Extended** | About 8 photos per category, chosen by you as the best of each | One download | ~25–40 MB, stated exactly by the build |
| **Full** | The whole photo library | Extended plus one file per category for the rest, so moving up from Extended fetches only what is new | stated by the build; aim ≤ 150 MB |

**There are no video backgrounds** (decided 2026-12-15). The video export
(§8) is a photo or a generated background with slow motion, plus the
recitation. CC0 video with no people is scarce and heavy, would mean
reviewing every clip frame by frame, and would need a looping-video
player on every platform. A still is measured once for readability, and
the exported video is far smaller to share. Nothing here stops video
backgrounds being added later if people ask for them.

- **Hosted only on Mihrab's GitHub Releases. There is no backup host.**
  NASA, NOAA and Wikimedia have no packaged tier to fall back to anyway,
  and the app talking to them would be a new network host. That needs
  `PRIVACY_POLICY.md` (EN + SV), both site pages and the store copy, and
  `__tests__/networkHosts.test.ts` fails without them (AGENTS.md). Each
  source URL stays in `sources.json` for provenance and the About
  credits, and is read only by the build.
- **Mihrab Web cannot read a GitHub release** (the browser refuses it,
  the same reason the hadith comes from its original sources there). On
  the web:
  - Standard is part of the site.
  - Extended is served from the site itself (GitHub Pages,
    `mihrabhq.github.io`, already in the privacy policy), within Pages'
    size limits.
  - **Full is not offered on the web**, to keep the site within Pages'
    limits; the app and desktop have it. The web build's own budget is
    checked like Standard's.
- In the picker, an item from a tier not yet downloaded shows its
  thumbnail with the cloud icon. Tapping it offers that tier, with its
  size. Nothing downloads without that tap.
- **Big downloads resume, and come in small files.**
  - Extended is one file of about 40 MB.
  - Full's remainder is split **one file per category** (aim ≤ 25 MB
    each). One tap still downloads them all, but a dropped connection
    costs at most one file.
  - Every file downloads with **HTTP Range resume**: the `.part` file is
    kept across an interruption, including the app being killed, and
    the next attempt asks for `bytes=<have>-`. A server that ignores
    Range sends the whole file, which is then taken whole.
  - The piece-by-piece Range fetcher already in `audioStore.ts` is the
    starting point. It needs one change: its leftover `.part` files are
    cleared on the next run today, and for the tiers they are kept and
    resumed.
  - Every file is checked against its `sha256` before it is moved into
    place.
  - The tier counts as installed only when all of its files are, so it
    is still whole or nothing, and it stays usable offline afterwards.
  - Files over 2 MB download on Wi-Fi only unless the reader says
    otherwise, as the hadith updates do.
- The jest gate checks the Standard budget and that every item's tier
  file contains it.

### 2.5 Categories and pairing

| Background category | Recommended for these areas |
|---|---|
| Night sky & stars | Signs in creation, Remembrance |
| Dawn & sunrise | Hope, Trust |
| Sea & water | Mercy, Signs |
| Rain & green | Mercy, Gratitude |
| Mountains & desert | Patience, Trust |
| Fields & light | Gratitude, Character |
| Space (NASA) | Signs, Knowledge |
| Calm textures | everything (the fallback) |

The pairing is **one table**, `src/daily/pairing.ts`. A pick's `scene`
comes first, then its area's categories. In the picker, those come first
and are labelled **Recommended**. Every category is open to choose.
**No custom photos.** There is no code path that loads an image from
outside the manifest.

### 2.6 Where the photos come from

These sources are read **only by the build** (`scripts/backgrounds/`),
on your Mac, to gather candidates for the contact sheet. The app never
contacts any of them (§2.4), so none is a new network host.

| Source | Licence to accept | Best for | How the build reads it | Watch for |
|---|---|---|---|---|
| **NASA Image and Video Library** (`images-api.nasa.gov`), **NASA Earth Observatory** | PD-USGov | Space, Night sky, Sea, Mountains & desert | REST search API | Partner images (ESA, JAXA, universities, photographers) are **not** public domain: accept only items whose credit line is NASA alone. No NASA insignia, no astronauts or people. |
| **US National Park Service NPGallery** | PD-USGov | Mountains & desert, Dawn, Night sky, Rain & green, Sea | Search with the Public Domain filter | Many NPGallery items are copyrighted contributions: accept only items marked Public Domain on their own record. |
| **NOAA Photo Library** | PD-USGov | Sea, Dawn, Rain & green (clouds, horizons, storms) | Direct, or its Flickr account | Some are credited to outside photographers: NOAA credit only. |
| **BLM, US Forest Service, US Fish & Wildlife Service** (their Flickr accounts, FWS Digital Library) | PD-USGov | Mountains & desert, Fields & light, Rain & green, Dawn | Flickr API, licence **8** | Wildlife is the main subject of many FWS photos: no animals (D3). |
| **Wikimedia Commons** (Featured Pictures, Quality Images) | **CC0-1.0 or a PD-USGov tag only** | All eight categories | MediaWiki API, by category and `minwidth` | Most Featured Pictures are CC BY-SA, which is **not** accepted: filter on the file's own licence template, never on the gallery it is in. |
| **ambientCG**, **Poly Haven** | CC0-1.0 (whole site) | Calm textures (paper, plaster, stone, sand, linen); skies | JSON APIs | Poly Haven skies are HDRI panoramas: a crop of the sky only, never the stretched horizon, and no buildings in it. |
| **Rawpixel public-domain collection**, **National Gallery of Art Open Access** | CC0-1.0 | Calm textures, muted botanicals, classical skies | Direct download | Mostly artworks: §2.1 rules out figurative art, people and other faiths' symbols, so only textures, plants and skies. Rawpixel's own enhanced or premium versions are **not** CC0: only items its page marks CC0. |
| **Flickr** search | licence **9** (CC0) only; **10** (Public Domain Mark) only from institutional accounts; **8** (US Government Work) | Night sky, Fields, Sea, Rain & green | `flickr.photos.search` | **Licence 7 is "No known copyright restrictions"** (Flickr Commons archives), not US Government Work, and is **not** accepted. CC0 or PDM applied by individual uploaders is sometimes wrong (someone else's photo relabelled), so prefer the institutional sources above. |

**Rules for every candidate, enforced by the build and by you:**
- The licence is read from **the item's own record**, never assumed from
  the site or collection, and is saved in `licenceEvidence` with the
  date it was read.
- **PDM-1.0** is accepted only from an institution stating the work is
  public domain, because a mark is a claim, not a licence.
- The short side is at least 1920 px (§2.2).
- §2.1's content rules (no people, no animals, nothing inappropriate,
  calm) are **yours to judge on the contact sheet**. The build can
  pre-filter by keyword ("person", "visitor", "ranger", animal names) to
  save your time, but it never marks anything as reviewed.
- The jest gate rejects any manifest item whose licence is outside
  `CC0-1.0 | PD-USGov | PDM-1.0 | Mihrab`, or whose `licenceEvidence` is
  missing.

---

## 3. Every source named on the card

The card says where each part of it comes from, and **only the parts that
are showing**:

| Shown | Credit line (localised) |
|---|---|
| always | Surah name and number, ayah or range: **Al-ʿAṣr · 103:1–3** |
| Arabic (always) | the text's riwāyah and script where it is not Ḥafṣ Uthmani: "Warsh ʿan Nāfiʿ" (D9) |
| translation on | the translation's name and translator, **plus what its source requires** (below) |
| tafsir on | the edition and its author: "Tafsir: Al-Mukhtasar (Tafsir Center)". If its language is not the app's: "(English)" |
| hadith | collection and number, grade, and "Source: HadeethEnc.com" (§6) |
| video | the reciter and the recitation's riwāyah: "Recitation: Abu Bakr al-Shatri" |
| video, word highlighting on | "Word timings: quran-align (CC BY 4.0)", which the licence requires |
| always | a small Mihrab wordmark (D5) |

**A card shared outside the app carries the source's own conditions with
it.** Settings → About is not enough once the text leaves the app. Per
source, as recorded in `docs/data-sources.md`:

| Source | On the card |
|---|---|
| **QuranEnc** editions (`source: 'quranenc'`) | "Source: QuranEnc.com", the translation's name, and **the version** the app read. QuranEnc's conditions also include no modification and keeping the transcript information. |
| **Tanzil** editions (via alquran.cloud, CC BY 3.0) | the translator, and "Tanzil Project". The licence requires attribution and verbatim copies. |
| **HadeethEnc** | "Source: HadeethEnc.com". The terms are written into `docs/data-sources.md` in Phase F before anything ships, as QuranEnc's are. |
| Quran.com tafsir corpus | the edition's name and author, as listed in About |

**Verbatim means verbatim:**
- A translation is shown as published, **with its footnotes for the
  unit** where it has them, as the reader shows them. If the footnotes
  do not fit, that edition is not offered for that card (§4.3); they
  are never dropped.
- Tafsir split over pages (§4.3) is split only at sentence ends and is
  otherwise untouched.

- The credits sit in one quiet block at the foot of the card, using the
  tabular, small type already used for references.
- **The shared text carries the same lines**: the Arabic, the
  translation, the tafsir if shown, and the credits, with no tracking
  link. Screen readers, searches and people who cannot open images still
  get the words.
- A test checks that every combination of toggles produces exactly the
  credits for what is shown, and nothing for what is hidden.

---

## 4. The editor

### 4.1 Card formats

**Portrait 9:16** (stories), **portrait 4:5** (feeds), **square 1:1**,
and **landscape 16:9** (desktop wallpaper, slides, wide screens). The
format is chosen in the editor, and its default is the device's
orientation: landscape on desktop and on a tablet held wide.

### 4.2 Layout of the editor itself

It uses the app's responsive layout (`src/responsive`):

- **Narrow / portrait screens**: the card on top, the controls in a
  panel below (as in the reference screenshot).
- **Wide / landscape screens and desktop windows**: the card on the left
  at the largest size that fits, the controls in a side panel on the
  right. Mouse: hover states, and sliders that also take arrow keys.
  Keyboard: Escape closes, ⌘/Ctrl-S saves, ⌘/Ctrl-C copies the image
  where the platform can.
- Rotating, or resizing the window, keeps every choice.
- **The iPhone vertical bar (iPhone Duo, AGENTS.md §8).** The editor
  draws the card edge to edge, so the navigators' default padding does
  not cover it:
  - It takes the bar's side only, through `useVerticalBarInsets()`, never
    `Math.max(insets.left, insets.right)` on both sides.
  - The landscape side panel and the editor's own buttons sit clear of
    the bar's column, not under it.
  - Every bar-specific value is `vbar ? <new> : <what the shared layout
    does>`, and no shared padding or width is retuned for the Duo.
  - **The bar never reaches the exported image or video.** Exports are
    laid out at their fixed pixel size, independent of the screen and
    its insets. A test renders an export with a bar present and with none,
    and compares them byte for byte.

### 4.3 Text on the card

- **Arabic** always, and **exactly as the reader's chosen muṣḥaf shows
  it**: the same riwāyah (Ḥafṣ, Warsh, Qālūn, …), the same script (Uthmani
  or IndoPak), and the same face, with the reader's existing fallbacks
  (`drawableText`). The card takes it from the same source the reader
  renders from, never from a second copy of the text, **in the reader's
  own ayah numbering, mapped from the stored Ḥafṣ unit as §1.7 says**.
  Without that mapping a Warsh, Baṣrī or Makkī reader gets the wrong ayah
  (the bug #83 fixed in playback). The unit's ayat run
  on with their ayah-end markers. Tajwīd colouring is off on cards, because
  a single text tone is what keeps them readable (§5) (D10).
- **Translation** on/off, the reader's translation edition, for the
  **meaning span** of the ayat shown (`meaningSpan`, §1.7).
- **Tafsir** on/off, the chosen edition (§1.3), for the **unit that
  edition gives** (§1.1), mapped the same way.
- **Fitting:** type sizes step down to a floor per format. **Religious
  text is never cut.** If the tafsir does not fit on one card, it
  continues onto **extra pages**: page 1 has the ayah (and translation),
  and the following pages have the tafsir, split at sentence ends, each
  with the credits. They are exported as a set of images, which stories
  and posts show as a carousel. There are at most 6 pages. An edition
  that needs more for this unit is not offered for it, with a line saying
  why (Ibn Kathir on 93:1–11 is the case this exists for).
- Layout per format: in landscape, Arabic on top and translation below.
  With tafsir on, translation and tafsir side by side in two columns.
  RTL-correct throughout (`paddingStart/End`).
- The build measures every pick × language × format × reference edition,
  so none of these is discovered on a phone.

### 4.4 Controls

- **Background:** category tabs (Recommended first), then thumbnails.
  Items from a tier not yet downloaded show the cloud icon (§2.4), and
  downloading goes through the download manager.
- **Text tone:** a slider from white to black, through every grey (§5).
- **Style:** Atmospheric (default), Paper, or Soft Glass (§4.6). This is
  one segmented control, not more sliders.
- **Dim:** a veil, 0–85 %, tinted and shaped as §4.6 says.
- **Blur:** 0 to max. RN `Image` `blurRadius`, applied to a **downscaled
  copy**. A blurred image looks the same at a quarter of the size, and a
  full 1080×1920 blur is heavy on Android. Check on the Pixel 2.
- **Toggles:** translation, tafsir, and a tafsir edition picker that lists
  only editions that can be offered for this unit.
- **Recitation:** a play button that plays the unit's recitation in the
  reader's reciter while editing (the existing audio store / Media3
  player). It is not part of the export.
- The last tone, dim, blur, toggles and format are remembered. The
  background is chosen fresh each time, from Recommended.

### 4.5 Where it opens

- "Make a card" on the ayah of the day: the Today / Quran card, and the
  ayah-of-the-day notification.
- From the reader's ayah actions, for **any** ayah (D6). Those cards have
  no Recommended row, and their unit is the selected ayah or ayat as the
  reader marked them. The tafsir picker still only offers editions whose
  unit matches the ayat on the card.
- The existing `ShareAyahModal` / `ShareHadithModal` give way to the
  editor's **Paper** style (§4.6), so there is one share path.

### 4.6 The look

The aim is a card that feels like a page of a muṣḥaf over a quiet
scene, not text pasted on a photo. Every rule below sits inside §5
(readability) and the design principles. Where a suggestion broke a
principle, it was changed or dropped, and the reason is given.

**Light and atmosphere**
- **The dim is tinted, not black.** Each picture's own dark hue is
  measured at build time (`scrim` in the manifest, §2.3): deep indigo
  under a night sky or sea, warm brown under desert and dawn, deep green
  under rain and fields. A flat black veil muddies all three. Generated
  backgrounds carry their own. This is the picture's colour made darker,
  not a new accent colour, so principle 4 holds.
- **The dim is shaped**: strongest behind the text block, easing toward
  the edges and the horizon, so the light in the scene still shows around
  the words. §5 measures the scrim at its real strength under each text
  cell, so the shape can never make text unreadable.
- **Dim still turns the text white**, as §5 says. A tinted scrim is dark
  in the same way a black one is.
- **Fine grain on still cards (2–3 %)**, procedural, so it costs no
  bytes. It removes the banding of 8-bit gradients on generated
  backgrounds and takes the flat digital edge off photos. It comes from
  a **fixed seed**, so the same card exports identically every time (the
  exports are compared byte for byte, §4.2). **Not in video:** frozen
  grain looks wrong under motion, and moving grain is restless and
  inflates the file. Video gets a fine ordered dither on gradients
  instead.

**Typography and framing**
- **The surah's calligraphic name** (`SurahNames.ttf`, already on every
  platform), quiet at about 65–75 % ink, centred above the Arabic, as a
  muṣḥaf heads a surah. It is calligraphy for the Quran, so principle 2
  holds. The text reference stays in the credits for readers who cannot
  read it. **Ayah cards only:** a hadith has no surah, and its card names
  its collection in the credits.
- **Room to breathe:** the text block **aims** for at most 60 % of the
  canvas. It may grow to about 72 % before the fitting (§4.3) steps the
  type down or continues onto a page. A hard 60 % would push too many
  units onto extra pages or make their tafsir unavailable.
- **Sizes:** the Arabic about 1.8–2.2× the translation, with generous
  line height (about 1.9–2.1×). These are starting tokens, tuned against
  the tallest face (IndoPak) so they hold for every script.
- **Ayah medallions come from the reader's own `ayahMark()`**: the
  one-glyph `MihrabMedallion` font on Android, the face's own shaped
  medallion elsewhere. The card draws the reader's text (§4.3), so it
  never names a font for this itself.
- **Hierarchy by ink:** Arabic at full ink, the translation at about
  88 %. The 88 % is applied **before** the §5 contrast check. If it fails,
  the translation goes back to full ink.
- **Between the Arabic and the translation, a thin hairline** (about
  48 px, quiet). **No ۞ or other Quranic mark as an ornament:** ۞ marks
  ḥizb quarters in the muṣḥaf, and using it as decoration on a card is a
  misuse of it.

**Three styles** (the control in §4.4), each under §5:
- **Atmospheric** (default): the background full-bleed, with the tinted,
  shaped dim.
- **Paper**: a warm parchment or deep obsidian ground, no photo, with a
  double hairline frame. It is the one share path of §4.5, and
  suits a long translation or tafsir, where a photo distracts. **A
  geometric corner accent appears only on Eid and Laylat al-Qadr**, as a
  seasonal touch under Settings → Display → "Seasonal touches". Principle
  2 allows geometric motifs only as accents on such days, never on every
  card.
- **Soft Glass**: the background sharp, with a frosted panel behind the
  text. The panel is a blurred, cropped copy of the same background
  (the downscaled blur, §4.4) plus a light veil, so view-shot and every
  encoder capture it like any image. §5 reads the panel's own luminance.

**Pages after the first** (§4.3):
- The first page stays pure: the surah name, Arabic and translation.
- Pages 2 and after deepen the scrim a little, for reading comfort.
  Each repeats the reference at the top ("Al-ʿAṣr · 103:1–3") and shows
  a quiet "1 / 3" in tabular figures at the foot.
- **Every page keeps the credits.** WhatsApp and others forward single
  images, and a page without its sources would travel alone.
- *Not taken:* panning the crop across pages. A three-page pan needs a
  source about three times as wide as the portrait crop, and that
  storage is not worth the effect.

**Story-safe layout (9:16).** Instagram, TikTok and WhatsApp cover parts
of a 9:16 story with their own buttons and reply bars: a band at the
top, a deeper one at the foot, and a strip down one side. In 9:16, still
and video:
- the text block sits a little above the optical centre;
- the credits and wordmark sit above the bottom band.

The bands are constants in one file, kept adjustable. **Phase G checks
them against the platforms' own published guidance** rather than taking
any figure on trust. The working values are roughly 14 % at the top,
20 % at the foot and 15 % down one side.

**The wordmark** (D5): the **existing** Mihrab mark, not a new design,
small, at about 55–60 % ink, beside the credits and inside the safe zone.
It is quiet enough that it reads as a signature, not an advert. The
credits next to it stay at full readable ink (§5).

---

## 5. Readability safeguards

The sliders stay free. What changes is the **text tone**, which follows
the background so the text stays readable.

**What "readable" means:** the contrast ratio between the text and the
background **behind it** must be **≥ 4.5 : 1** for translation, tafsir and
credits, and **≥ 3 : 1** for the Arabic (large text). "Behind it" means
the cells of the `lum` grid (§2.3) that the text block covers, after blur
and dim, taking the **worst** cell, not the average.

**The rule:**

1. **The tone follows the background by default.** A bright picture with
   dim off gets black text. Turn the dim up until white reads, and the
   text turns white. Turn it back down, and the text turns black again.
2. **A tone the reader chose is kept while it stays readable.** If a later
   change (background, dim, blur, format, more text) makes it unreadable,
   it moves to the nearest readable tone, and a small note says so.
3. **The tone slider shows which part of its range is readable** on the
   current background: the unreadable part of the track is shaded, and
   letting go inside it settles on the nearest readable tone.
4. **When neither end is readable** (a mid-grey, busy picture with no
   dim), the better end is used, a soft text shadow is added where `busy`
   is high, and a hint suggests "Add some dim". Nothing is blocked.
5. The checks run on numbers measured at build time: a lookup and some
   arithmetic, so sliding is smooth.
6. Generated backgrounds have their own `lum` grid, computed when they are
   made.
7. **What is measured is what is drawn**: the scrim in its tint and at
   its shaped strength under each text cell, the Soft Glass panel's own
   luminance, and each text's ink after its opacity (the translation's
   88 %, resting words in video at 78 %, the surah name at 65–75 %).
   Anything that fails its threshold is raised to full ink before the
   tone is moved. The wordmark is the one element exempt, being a
   signature, not content. The credits beside it are not exempt.

Tests: for every manifest image × crop × format, and dim from 0 to 85 %
in steps, and every style (Atmospheric, Paper, Soft Glass) with its
tinted, shaped scrim, the chosen tone and every ink opacity meet the
thresholds, or rule 4 applies and the shadow is on.

---

## 6. Hadith of the day

- **Re-review the 104 picks against §1.2's bar.** The list is
  `reviewed: false`, and several entries need context or would not read
  well to an outsider (the devil's three knots, the two cups of the
  Isrāʾ, the merits of named Companions). They come out. Same review
  document shape as §1.4: the hadith, its explanation, and how it reads
  with no background.
- The hadith areas get **their own rows** in `pairing.ts`, and picks may
  carry a `scene`.
- **Text:** the Arabic and the translation, in any of HadeethEnc's
  languages (the packs already cover them), so every app language has a
  translation. In place of tafsir, the toggle shows HadeethEnc's
  explanation.
- **Long hadith are not in the set.** The build measures every candidate
  in every app language, and a hadith is a candidate only if **both** fit
  one card in every format:
  - its translation, with the Arabic;
  - its explanation.

  Fit is judged at the format's smallest type size (§4.3). A hadith of the
  day never needs extra pages. The review document shows each excluded
  hadith with the language and format that excluded it, so a hadith
  dropped by one long translation is visible, not silent.
- **Credits:** "Agreed upon: al-Bukhārī & Muslim", the grade, the
  number(s), and "Source: HadeethEnc.com" (§3).
- The cycle code is shared (§1.6).

---

## 7. Platforms and export

| Platform | Capture | Share | Save |
|---|---|---|---|
| iOS, iPadOS | view-shot | share sheet | Photos, add-only (`NSPhotoLibraryAddUsageDescription` exists already, but its text names only the monthly image, so it is reworded) |
| Mac (Catalyst) | view-shot | share sheet | share sheet → Save / Photos |
| Android | view-shot | share sheet | MediaStore `Pictures/Mihrab`; no permission needed on 10+ |
| Windows / Linux (Electron) | **new: render the card in a hidden offscreen window at export size**, then capture | a save dialog (the existing share shim) | same, plus copy the image to the clipboard |
| Mihrab Web | **new: no capture exists** (`bridge.js` throws). Draw the card to a canvas from the same layout data | Web Share with files where the browser has it | a download |

- **Exports are full size on every platform.** The desktop capture today
  (`capture:rect`) copies the on-screen pixels and resizes them, so a
  1920×1080 card captured from a 600 px preview would be blurry. Hence
  the hidden window.
- **Mihrab Web needs a spike first.** Canvas text must shape the Quran
  face exactly as the app does. Accept it only if the canvas output and
  the desktop capture of the same card match on a set of test units; if
  they do not, the web app offers "Copy text" and no image.
- A multi-page card (§4.3) exports as several files everywhere. Desktop
  saves them as `name-1.png…`, which the share shim already does.
- **Disclosures that change, in the phase that ships each part, kept
  exactly true** (AGENTS.md §4):
  - The iOS Photos strings (`NSPhotoLibraryAddUsageDescription`, and
    `NSPhotoLibraryUsageDescription` if still used) name "the images and
    videos you export", not only the monthly image.
  - `PRIVACY_POLICY.md` "Photos and files" / "Bilder och filer" (EN + SV)
    adds the cards and videos.
  - The "Quran content, on request" line adds the card backgrounds (a
    GitHub release of the Mihrab repository; GitHub Pages on the web).
  - **No new host is added**, so `__tests__/networkHosts.test.ts` and the
    site and store copy need no host change. The site and store copy only
    gain the feature's description when it ships.
- **Privacy:** nothing leaves the device except through the reader's own
  share action. Opening the editor makes no network request unless a
  tier or the recitation for a video is downloaded, each after the tap
  that asks for it.

---

## 8. Video recitation

The card becomes a video: the unit recited by a reciter the reader
chooses, one ayah on screen at a time (as in the reference screenshot),
previewed live in the editor and exported as an MP4.

### 8.1 What the video holds

- **Audio: the recitation only.** No music, no sound effects, no added
  isti'ādha.
- **Pacing:**
  - **An opening breath of 0.8 s.** The background is already drifting,
    and the calligraphic surah name (§4.6) fades in before the first word
    is recited.
  - **A hold of 1.2 s at the end**, so the last ayah lingers instead of
    cutting off.
  - **A 300–400 ms cross-fade between screens.** It starts **as the next
    ayah's audio starts**, never before, so no text is on screen ahead of
    its recitation. The outgoing screen fades over the same span.
- **On screen, per ayah:** the Arabic exactly as the reader's muṣḥaf
  shows it (§4.3), the translation if it is on, and the header "Surah ·
  ayah", which changes with each ayah. **Tafsir is not in the video**
  (D11): it is reading text, and it cannot be read at recitation speed.
- **Word highlighting** follows the recitation where the reciter has word
  timings (9 recordings today), and is credited (§3). Elsewhere the ayah
  simply changes at the ayah boundary.
- **Credits** on screen throughout, in the quiet block (§3), with the
  reciter added.
- **The unit** is the card's unit: the reference unit, or the chosen
  tafsir's (§1.1), even with tafsir off in the video, so the card and
  its video always show the same ayat. From the reader, it is the range
  the reader marked, **capped at 10 ayat or 3 minutes** (D14).

### 8.2 The reciter

- Defaults to the reader's own reciter. Any reciter can be chosen,
  **but only reciters of the riwāyah the card's Arabic is in.** A Warsh
  page is recited in Warsh, never a Ḥafṣ voice under Warsh text. If the
  muṣḥaf's riwāyah has no reciter in the app, video is not offered for
  it, with a line saying why.
- Audio comes through the existing audio store (`fetchAyahFile`, the
  download policy): only the unit's ayat are fetched, after the tap that
  asks for them, with the size shown, and from the cache if already there.
- **Timing:** the video runs in the **reader's ayat** (§1.7), and the
  audio files for each come from `filesOf(riwayah, surah, ayah,
  afterPrevious)`, exactly as playback queues them (#83).
  - EveryAyah recordings are cut by the Ḥafṣ count, even Warsh's.
  - A riwāyah ayah that **merges** Ḥafṣ ayat is on screen for the sum of
    its files.
  - A riwāyah ayah that is **split** inside one Ḥafṣ file has no time of
    its own. Both halves go on **one screen** for that file's length,
    with the header showing both numbers ("· 2:1–2"). No boundary is ever
    guessed inside a recording.
  - mp3quran whole-surah recordings use their published ayah times, cut
    exactly as the player already cuts them.
  - Word timings come from the existing quran-align data, which is Ḥafṣ
    only, so word highlighting exists only for Ḥafṣ reciters that have
    it.
- **Gate before video ships:** read the stated terms of each audio source
  (EveryAyah, mp3quran) and record them in `docs/data-sources.md`. A
  source whose terms forbid redistribution in a user's shared video is
  not offered in the video reciter picker (it stays in the reader). This
  follows the content-source rule: the stated terms decide, and no one is
  asked for permission.

### 8.3 Backgrounds in motion

- **A still photo gets a slow drift**: a subtle pan and zoom over the
  whole video, using the same crop and `focus`.
- **Generated backgrounds get slow motion**: Sky moods shifting,
  gradients breathing. They cost 0 bytes.
- Dim and blur apply to both. Readability (§5) uses the **worst**
  `lum`/`busy` cells over the whole drift path (every cell the crop
  passes through), so the text never turns unreadable mid-video.
- There are **no video backgrounds** (§2.4).

### 8.4 How it is made: one text renderer, native encoders

**Text is drawn by the same card renderer, never by the encoder.**
- **One PNG per screen, cropped to the text block**, not one per word
  and not full-frame. For each screen (an ayah, or a split pair, §8.2),
  the card component renders the text block, transparent elsewhere, at
  export resolution but **only at the block's own size**. It also
  records the block's position in the frame and the **rectangle of every
  word**. The reader's line renderer (`MushafTextPage`) already knows
  each word's horizontal extent on its line, which is how a tap finds its
  word (`wordAt`). That extent, plus the line's box, is the rectangle.
- **Word highlighting is by ink, not by a new colour.** Resting words
  sit at about 78 % ink, and the recited word at full ink, so it comes
  forward quietly. This is not karaoke, and there is no gold, because a
  second accent colour is what principle 4 rules out. It needs **no
  second capture**: the encoder draws the screen's one PNG at 78 %, and
  the **same PNG at 100 %, shown only inside the current word's
  rectangle**. The 78 % must pass the Arabic threshold of §5. If it does
  not, the resting ink rises until it does.
- **The clip rectangle is padded**, so no mark is cut mid-highlight:
  - **Vertically**, the whole line box plus a pad above and below for
    tall and deep marks (maddah, shaddah with its vowel, kasrah under a
    descender). The pad is measured from the face's own ascent and
    descent, not a fixed number of pixels.
  - **Horizontally**, a few pixels of bleed on each side for swashes and
    marks that overhang the word's advance.
  - **The pad never reaches a neighbour.** The full-ink copy has every
    word in it, so any pad over a neighbouring word would bring that
    word forward too. Each pad therefore stops at the midpoint between
    the active word and the word beside it on the same line. Vertically,
    it stops at the midpoint to the line above or below. Within those
    limits it takes the full bleed.
  - A test renders the words with the deepest and tallest marks in each
    supported face. It checks that no ink pixel of the active word falls
    outside its padded rectangle, and that no ink pixel of any other word
    falls inside it.
- A 10-ayah video is therefore about 10–12 captures, plus one for the
  credits block and wordmark, which are static over the whole video, and
  one for the surah name. Highlighting adds none.
- The encoder composites the background (moving, with the tinted, shaped
  dim and blur, and a fine dither on gradients but no grain, §4.6), the
  timed text-block PNGs at their positions with their cross-fades, the
  same PNG at full ink clipped to the current word, the static PNGs, and
  the audio.
- **Story-safe layout** (§4.6) applies to the 9:16 video exactly as to
  the still card.
- So the Quran face, shaping, riwāyah text, RTL and credits are
  identical to the still card on every platform, and no encoder ever
  shapes Arabic.
- Capture is budgeted. About 12–14 block-sized captures at about
  150–300 ms each on the Pixel 2 is 2–4 s, inside §8.5's 3× target for a
  30-second video. They are smaller than full-frame, so faster. If measuring on the
  Pixel 2 shows otherwise, captures run while the encoder starts (the
  first screens are ready first). Highlighting is never dropped
  silently.

| Platform | Encoder | Notes |
|---|---|---|
| Android | **Media3 Transformer + Effect** (`media3-transformer`, `media3-effect`, the same 1.11 version as the player; Apache-2.0, fine for F-Droid) | A Composition with **two sequences**, because every item in a sequence must have the same tracks: (1) the background as an image or video item, with blur, dim and drift as effects, and the text-block PNGs, credits and clipped highlight copy as timed overlays; (2) the ayah audio files in order. |
| iOS, iPadOS, Mac | **AVFoundation** | `AVMutableComposition` for the ayah audio and the background, `AVVideoComposition` with `CIGaussianBlur` and dim. The text PNGs, credits and highlight copy (a layer with a timed mask over the current word) are timed `CALayer`s through `AVVideoCompositionCoreAnimationTool`, **which works only in export** (`AVAssetExportSession`). An `AVPlayerItem` does not accept it, so the preview cannot use it (§8.5). Exported as H.264/AAC. |
| Windows / Linux, Web | **WebCodecs** in the hidden export window (desktop) or the page (Web), frames drawn on a canvas from the background and the text PNGs, muxed to MP4 with a small MIT-licensed muxer | **Spike first:** H.264 and AAC encoding is not available in every Chromium build (Linux especially). Accept MP4 where it works; otherwise WebM (VP9/Opus), labelled, because some apps refuse WebM. If neither works on a platform, video is not offered there. |

**Output:** MP4, H.264 + AAC, 30 fps, in the card's format: 1080×1920,
1080×1350, 1080×1080 or 1920×1080. It is saved to cache, then shared or
saved: Photos (iOS, add-only), MediaStore `Movies/Mihrab` (Android), or a
save dialog (desktop).

### 8.5 Preview and export, as a user sees them

- The editor gets a **Still / Video** switch. In Video, the card area
  plays the preview live, with the reciter picker beside the other
  controls and the play/scrub bar from the screenshot.
- **The preview is built the same way on every platform, and is not the
  export pipeline.**
  - The background is the card's own image, with dim and blur, and the
    drift as a transform animation (a native-driver `Animated` transform,
    so it stays smooth on the Pixel 2). No video player is needed for the
    preview, and no third-party React Native video library.
  - The existing recitation player plays the audio, with `filesOf` as in
    §8.2.
  - The **React Native card text** sits on top, switched screen by screen
    and word by word from the player's position, as the reader's word
    highlighting already is.
  - Because the export draws the same text PNGs from the same renderer,
    what is previewed is what is exported.
  - Apple's `AVSynchronizedLayer` route was considered. It would preview
    the `CALayer`s natively, but it gives a second, Apple-only preview,
    and the shared one needs no native text layer at all.
- **Export** runs in the background: progress, cancel, the screen kept
  awake, and the UI never blocked. A cancelled or failed export leaves no
  partial file.
- **Targets:** a 30-second 1080p video exports in at most its own length
  on the Pixel 10 Pro and the iPhone 13, and in at most 3× its length on
  the Pixel 2, with memory bounded (backgrounds streamed, text PNGs
  written to cache, not held in memory).

### 8.6 Not in the video

- **Hadith:** no video (D13). There is no recitation, and narrating text
  over a picture is a different feature.
- No custom audio, no music, no voice recording.

---

## 9. Phases

Each phase ends with jest green (`NODE_ENV` unset), `tsc` clean, all 13
locales in parity, the F-Droid flavour building, and a short CHANGELOG
entry.

### A — The ayah list (ships alone)
**Files:**
- `src/daily/cycle.ts`, extracted from `src/hadith/daily.ts`; the hadith's
  tests move with it.
- `scripts/quran/daily-candidates.js`, `tafsir-units.js`,
  `daily-list.js`, `daily-picks.json`.
- `src/quran/daily-list.json`, `src/quran/dailyAyah.ts`
  (`verseOfTheDayRef`, `dailyAyahUnit`, and `unitInRiwayah`: the §1.7
  mapping, built on `riwayahAyahOf` / `meaningSpan` from
  `riwayahAudio.ts`, never a second table).
- `docs/quran/daily-review.md`.

**Done when:**
- The first pass is drafted and **you have picked** (the agent stops for
  this, D7).
- `verseOfTheDayRef` returns picks only.
- The units are right for every edition in the app, and for every
  riwāyah (§1.7). Every pick is mapped into all four counts the app's
  riwāyāt use (Kufan, Madani, the Dūrī print's, Makki), and none falls
  on the wrong ayah.
- The hadith of the day is unchanged day for day: a test compares the
  next 400 days before and after the extraction.

### B — Backgrounds
**Files:**
- `scripts/backgrounds/sources.json`, `build.js` (crops, thumbnails,
  `lum`/`busy`, manifest, contact sheet);
- `assets/backgrounds/`;
- `src/daily/pairing.ts`;
- the generated backgrounds.

**Done when:**
- The licence gate and the Standard budget (≤ 4 MB) pass.
- Every category has ≥ 4 images, **each marked keep by you** on the
  contact sheet (the agent stops for this).
- Thumbnails exist for every item in every tier.
- Every area is paired.

### C — The editor (mobile and Mac)
**Files:** `src/daily/card/` (layout, fitting, readability, credits,
export), the editor screen, entry points (§4.5), settings memory,
locale keys.

**Done when:**
- §5's test matrix passes, and the credits test passes.
- Every pick × language × format fits, or pages, or is marked.
- Exports are checked on the Pixel 10 Pro, the Pixel 2 (blur speed) and
  the iPhone 13.
- **The editor is checked on the iPhone Duo simulator (iOS 27.1)**, in
  portrait and in landscape with the side panel (AGENTS.md §8):
  - nothing sits under the vertical bar's column;
  - the bar costs its width once, on its own side;
  - the export is identical with and without the bar.

  `__tests__/verticalBarIsDuoOnly.test.ts` stays green. Each commit that
  touches the editor says whether it was checked on the Duo.

### D — Desktop and Web export
**Files:** an offscreen-window capture IPC in `desktop/electron/`, the
view-shot shim using it, and the web canvas renderer (after the spike).

**Done when:** desktop exports at full size; Web either matches the
desktop on the test units or offers text only.

### E — Download tiers
**Files:** the Extended and Full tier files as mirror Release assets, the
download-manager entries, and the picker's "offer this tier" sheet.

**Done when:**
- Extended and Full each count as installed only when complete, show
  their size first, delete cleanly, and work offline afterwards.
- Moving from Extended to Full fetches only the photos not already there.
- **A download cut at 85 % resumes from 85 %**, including after the app is
  killed, and every file is checked against its `sha256`.
- Mihrab Web gets Extended from GitHub Pages and does not offer Full.
- No host outside GitHub Releases / GitHub Pages is contacted, so
  `networkHosts.test.ts` passes with no new host.

### F — Hadith
**Done when:**
- The length filter has run in every app language and format, and the
  review document lists every exclusion with its cause.
- HadeethEnc's stated terms are recorded in `docs/data-sources.md`, and
  the card meets them.
- The re-review is done (you decide; the agent stops for this).
- Pairing rows exist for the hadith areas.
- The hadith credits are tested.

### G — Video recitation
**Files:**
- `src/daily/video/` (the timeline from the unit and the reciter's
  timings, rendering the text PNGs, export state);
- Android: a `CardVideoModule.kt` on Media3 Transformer/Effect;
- Apple: `CardVideo.swift` on AVFoundation
  (both registered as in ARCHITECTURE.md §5; R8 keep rules);
- desktop/Web: a WebCodecs encoder after its spike;
- the audio-source terms in `docs/data-sources.md`.

**Done when:**
- The audio terms gate is recorded (§8.2).
- The reciter picker offers only the card's riwāyah.
- Exports meet §8.5's targets on the Pixel 10 Pro, the Pixel 2 and the
  iPhone 13.
- The video editor's preview and scrub bar are checked on the iPhone Duo
  simulator (iOS 27.1) in both orientations, as for Phase C.
- The F-Droid flavour builds with the Media3 additions.
- Desktop/Web either export MP4, or WebM labelled as such, or do not
  offer video.

---

## 10. Decisions — with the default a run takes

| # | Question | Default |
|---|---|---|
| D1 | Longest unit | 5 ayat |
| D2 | Tafsir for de / sv / ur | ur: its own Ibn Kathir as reference; de, sv: English Al-Mukhtasar, labelled; any downloaded edition selectable in every language |
| D3 | Animals in backgrounds | none |
| D5 | Mihrab wordmark on the card | always, small |
| D6 | Editor from the reader for any ayah | yes, without Recommended |
| D7 | Who signs off the lists | you; optionally a second reader with knowledge. Phases A and F **stop** for your picking |
| D8 | Video | **in scope** (decided): Phase G, after C |
| D9 | Arabic text on the card | **decided:** exactly the reader's chosen muṣḥaf (riwāyah, script, face), credited when not Ḥafṣ Uthmani |
| D10 | Tajwīd colouring on cards | off |
| D11 | Tafsir in the video | no; the translation only |
| D12 | Word highlighting in the video | on where the reciter has word timings |
| D13 | Hadith video | not offered |
| D14 | Longest video from the reader | 10 ayat or 3 minutes |
| D15 | Who reviews the images and videos | **decided:** you, every item, on the contact sheet. An agent never marks one reviewed |
| D16 | Download tiers | **decided:** Standard (in the app), Extended (~8 photos per category), Full (the whole library). Photos only: **no video backgrounds** |

(D4, a light veil, was dropped: dim is a black veil, and the text tone
follows it, §5.)

---

## 11. Tests (beyond each phase's "done when")

- **List integrity:**
  - every anchor and unit is valid and within one surah;
  - no duplicate anchors;
  - every pick has an area;
  - every unit is ≤ D1;
  - every edition's unit agrees with its groups in the data;
  - `reviewed` is known.
- `cycle.ts`: the existing hadith tests, plus ayah cases.
- Pairing coverage, manifest/licence gate, size budget (§2).
- Fit and pages: every pick × language × format × offered edition.
- Readability matrix (§5), and credits per toggle (§3).
- No custom-image path: a test that the editor's image source can only
  be a manifest id or a generated background.
- The picker decodes thumbnails only (§2.2).
- Hadith length filter: every listed hadith fits one card in every
  language and format; the exclusions are listed.
- Arabic source: the card's Arabic comes from the reader's text provider
  for the selected muṣḥaf. A test switches the riwāyah and script, and
  sees the card follow.
- Video timeline: per-ayah durations equal the audio files' lengths; the
  reciter list holds only the card's riwāyah; the text PNG for each ayah
  matches the still card's layout for that ayah.
- Tiers: every manifest item is in exactly one tier file, and Standard
  is within budget.
- **Riwāyah numbering (§1.7), for every riwāyah in the app (four counts):**
  - Ḥafṣ 2:285–286 is Warsh 2:284–285.
  - A merge at a unit's edge widens the translation span by exactly that
    Ḥafṣ ayah (79:37 in Warsh).
  - A split in the middle of a unit keeps both halves.
  - Al-Fātiḥah's first ayah takes its meaning from Ḥafṣ 1:2.
  - The header uses the reader's numbers.
  - A video screen for a split pair lasts exactly its one file.
  - The same cases go through `filesOf`, and they agree with playback.
- **Credits per source (§3):** QuranEnc editions show "QuranEnc.com" and
  the version; Tanzil editions show "Tanzil Project"; hadith show
  "Source: HadeethEnc.com"; translation footnotes are present whenever
  the edition has them for the unit.
- **No runtime host from the manifest:** a test that nothing under
  `src/daily/` names a URL, and that the app reads no field of
  `sources.json`.
- **Resume:** a fake server cut mid-file, then a restart, ends in one
  correct file, with no restart from zero.
- **Video text count:** a 10-ayah unit produces no more than one capture
  per screen plus the static ones (credits with wordmark, surah name).
  Highlighting adds none.
- No snapshot tests: every assertion is explicit, as everywhere in this repo.
