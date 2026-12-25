# Daily cards — the ayah of the day, the hadith of the day, and a card to share

Status (2026-12-23): done. The days, the card editor and the video are in the app; the comments in the code cite its sections.

Written 2026-12-15, before anything was built, and revised the same day.

Written to be carried out phase by phase, including by an agent running
unattended: every decision has a default (§10), every phase has its
files and its "done when" (§9), and §12 is the step-by-step guide to
carrying it out. Where a run meets a choice this plan does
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
| Hadith of the day | `src/hadith/daily.ts`, `daily-list.json`, `scripts/hadith/daily-list.ts`, `daily-picks.json`, `docs/hadith/daily-review.md` | Rule-drawn candidates, then human picks; 104 picks in 9 areas; a date-seeded **cycle shuffle** that keeps two days running in different areas. `reviewed: false`. **The model to copy.** |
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
- **Not al-Fātiḥah's basmalah as a unit's start**: it has no ayah of its
  own in Warsh, Qālūn, al-Dūrī or al-Sūsī (§1.7). The list refuses it.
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

1. `scripts/quran/daily-candidates.ts`: a mechanical filter that drops
   ayat over the length cap and in ruled-out ranges, and the
   *muqaṭṭaʿāt*. It narrows the 6,236 down to a few thousand candidates.
2. `scripts/quran/tafsir-units.ts` reads every edition's groups for every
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
5. `scripts/quran/daily-list.ts` writes `src/quran/daily-list.json` and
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

- **You review every image yourself.** The build generates a
  contact sheet, `~/Mihrab-backgrounds/review.html`, showing every item, both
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

### 2.3a Mihrab's own pictures

Added 2026-12-16, at Hassan's request for more Standard backgrounds that
suit the cards: calm ones, moving ones, and Islamic-inspired ones.

- They are **drawn by code**, not fetched and not made by an image model:
  `scripts/backgrounds/generate/` (numpy, scipy, Pillow). Every picture
  comes from a seed, so `generate.py` makes the same file again. Licence
  `Mihrab`; the source URL is the scene's own file in this repository.
- What is drawn: skies, cloud, sea and stars from seeded fields
  (`core.py`, `nature.py`, `nature2.py`); peaks, dunes and cloud seen from
  above from a lit height map with cast shadows (`terrain.py`, `land.py`);
  and the Islamic-inspired set (`patterns.py`, `islamic.py`). The
  geometric patterns are constructed as the craft constructs them: a
  tiling of regular polygons with two lines leaving the middle of every
  edge at a fixed angle ("polygons in contact"), giving the eight-pointed
  star and the twelve-pointed star.
- **No living things** are drawn, and no real building: the skyline is an
  invented town, the niche and the dome are no particular mosque.
- **Portrait and landscape are separate drawings**, each composed for its
  shape, at twice the crop (2160×3840, 3840×2160). The build only resizes
  them, at WebP quality 90. The portrait is composed so that its 4:5 and
  1:1 centre crops still hold the subject, and the middle, where the words
  go, is the quiet part of the picture.
- `node scripts/backgrounds/build.ts --own` lists them in `sources.json`
  as undecided; like every other picture, one is built only when `keep` is
  set. The first 21 were kept as Standard on Hassan's instruction to add
  them, and are his to drop on the review sheet.
- **They are the only pictures in the app** (decided 2026-12-16, to save
  space). The 17 photographs that were Standard moved to Extended, so
  Standard is the drawn backgrounds of §2.4 and these: 5.9 MB in the
  app with every tier's thumbnails, where it was 14.4 MB. Extended is 66
  photographs (36.5 MB) and Full 123 more (119.7 MB with Extended). The
  editor opens on one of these, and lists what is on the phone before
  what is still to download.
- The northern lights were dropped by Hassan the same day (20 left).
- **The picker has two rows beside the kinds of scene**: Mihrab, what
  ships in the app; and All, every picture, those on the phone first.
- **Recommended is gone, and Standard is called Mihrab** (decided
  2026-12-23). Half of what was under one was under the other, and neither
  name said that one was about the subject and the other about what is in
  the app. The day's ayah or hadith now puts the scenes that suit it (§2.5)
  first in the Mihrab row.
- **Every way in opens the same way** (decided 2026-12-23): the first card
  on one of Mihrab's own pictures, and after that on the style and picture
  last chosen. The first is one of seven (`OPENING_PICTURES`) that a long text
  reads on; the rest are a tap away. "Share as image" in the readers opened on Paper each time,
  whatever had been picked there before; the `style` parameter that did it
  is gone. Where §2.5, §4.4, §4.5 and the build steps below say otherwise,
  this is what holds.
- **The picture last chosen is the picture next time**, for an ayah and a
  hadith alike (`CardChoices.background`), replacing "chosen fresh each
  time" in §4: the two editors opened on different pictures, and neither
  on the one just picked.
- **The tiers' downloads** read the disk with one listing of the folder,
  run six at a time and try a failed file once more
  (`backgroundStore.ts`).

### 2.4 Three download tiers

The tiers are cumulative, and each is one choice in the **existing
download manager**, which shows its size before downloading and lets it
be deleted and counted in storage.

| Tier | What it holds | Where | Budget |
|---|---|---|---|
| **Standard** | The generated backgrounds (Sky moods, gradients, quiet patterns: 0 bytes), one photo per category, and **every tier's thumbnails** | In the app | **≤ 6 MB** added to the app (8 photos ≈ 3 MB, 192 thumbnails ≈ 2 MB) |
| **Extended** | 8 photos per category (64), chosen by you as the best of each | One tap | ≈ 25 MB, stated exactly by the build |
| **Full** | The whole library: up to 24 per category (192) | One tap; moving up from Extended fetches only what is new | ≈ 75 MB, stated exactly by the build |

**There are no video backgrounds** (decided 2026-12-15). The video export
(§8) is a photo or a generated background with a slow drift, plus the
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
- **A tier downloads photo by photo, so there is nothing big to resume.**
  - A tier is not an archive. It is its photos' crop files, each about
    150–250 KB, fetched by a small worker pool. This is the pattern the
    per-ayah audio already uses (`audioStore.ts`): `.part` then move, and
    **the files already on disk are the resume**.
  - A dropped connection, or the app being killed, costs at most the few
    files in flight. The next attempt skips everything already in place.
    No HTTP Range support is needed.
  - Every file is checked against the `sha256` in the **bundled**
    manifest before it is moved into place. The app itself pins what a
    tier may contain, so no signing key is needed. Adding photos therefore
    takes an app release, which is also when you review them.
  - The tier counts as installed only when all of its files are, and it
    stays usable offline afterwards. Photos already fetched are usable
    at once, so a half-downloaded tier still shows what it has.
  - A tier downloads on Wi-Fi only unless the reader says otherwise, as
    the hadith updates do.
- The jest gate checks the Standard budget and that every item belongs
  to exactly one tier.

### 2.5 Categories and pairing

| Background category | Recommended for these areas |
|---|---|
| Night sky & stars | Signs in creation, Remembrance |
| Dawn & sunrise | Hope, Trust |
| Sea & water | Mercy, Signs |
| Rain & green | Mercy, Gratitude |
| Mountains & desert | Patience, Trust, Justice |
| Fields & light | Gratitude, Character, Justice |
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
| ayah cards, always | Surah name and number, ayah or range: **Al-ʿAṣr · 103:1–3** |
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
| **HadeethEnc** | "Source: HadeethEnc.com" and the version read (the pack's retrieval date). The terms are in `docs/data-sources.md` (recorded 2026-12-15). |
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
    its insets. The device sweep exports with a bar present and with none,
    and compares them byte for byte (§12.12).

### 4.3 Text on the card

- **Arabic** always, and **exactly as the reader's chosen muṣḥaf shows
  it**: the same riwāyah (Ḥafṣ, Warsh, Qālūn, …), the same script (Uthmani
  or IndoPak), and the same face, with the reader's existing fallbacks
  (`drawableText`). The card takes it from the same source the reader
  renders from, never from a second copy of the text, **in the reader's
  own ayah numbering, mapped from the stored Ḥafṣ unit as §1.7 says**.
  Without that mapping a Warsh, Baṣrī or Makkī reader gets the wrong ayah
  (the bug #83 fixed in playback). The unit's ayat run
  on with their ayah-end markers. **The ḥizb-quarter mark ۞ (U+06DE) is
  left out**: the bundled text opens some ayat with it (39:53 does), and it
  marks a division of the muṣḥaf, not part of the ayah, so on a card it is
  only a puzzle. The sajdah mark ۩ (U+06E9) stays: a reader acts on it.
  Tajwīd colouring is off on cards, because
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
  Direction is set per block, as §4.7 says.
- **Fit is decided in two steps**, because real text measurement needs
  the real fonts and shaping, which Node does not have:
  - the build scripts filter by **word caps** (§12.2), a cheap proxy;
  - a dev-only **fit sweep** (§12.6 step 11) lays out every pick × language ×
    format × riwāyah × reference edition on a device and writes a report.
    A pick that fails the sweep goes back to you, and nothing is left to
    be discovered by a reader.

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

- "Make a card" on the ayah of the day's card (`QuranScreen`'s verse of
  the day) and on the hadith of the day's (`HadithOfDayCard`). The
  notification keeps opening the Quran screen as it does today, so the
  button is one tap from there.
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
  the words. **The text block is every text on the card, the credits
  included** (`textBlock` in `readability.ts`): shaped around the main
  text alone, the credits at the foot sat under a weaker veil, and the
  §5 matrix found bright and graded pictures where they then read at no
  tone even at the strongest dim. §5 measures the scrim at its real strength under each text
  cell, so the shape can never make text unreadable.
- **Dim still turns the text white**, as §5 says. A tinted scrim is dark
  in the same way a black one is.
- **Fine grain on still cards (2–3 %)**, procedural, so it costs no
  bytes. It removes the banding of 8-bit gradients on generated
  backgrounds and takes the flat digital edge off photos. It comes from
  a **fixed seed**, so the same card exports identically every time (the
  exports are compared byte for byte, §4.2). **In video** the grain is
  part of the baked background (§8.3), so it drifts with the picture
  like the photo's own texture. It is never a frozen layer over a moving
  picture, and never animated.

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
- **Ayah medallions:** the card draws **the medallion the reader's own
  page draws (D41)**: for a muṣḥaf set from its print's lines
  (`render: 'unicode-lines'`, IndoPak), the face's own medallion, U+06DD
  and the number through `printedMarkText`; for Ḥafṣ and every other
  muṣḥaf, Warsh and the other QPC faces included, `ayahMark()` (the
  one-glyph `MihrabMedallion` font on Android, AmiriQuran's shaped
  medallion elsewhere). First written as "the face's own medallion for
  every downloaded face": the card preview of 2026-12-15 showed the QPC
  faces draw U+06DD and a number as two half-medallions, cut at the
  bottom. Their own pages use `ayahMark()`, and step 0's baseline
  alignment keeps that second face on the line.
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
20 % at the foot and 15 % down each side (both sides, §4.7).

**The wordmark** (D5): the **existing** Mihrab mark, not a new design,
small, at about 55–60 % ink, beside the credits and inside the safe zone.
It is quiet enough that it reads as a signature, not an advert. The
credits next to it stay at full readable ink (§5).

### 4.7 Direction: LTR and RTL

Two directions are in play, and they are kept apart:

- **The editor's interface follows the app** (`useLayoutRtl()`, never
  `I18nManager.isRTL`, AGENTS.md). It mirrors for Arabic and Urdu.
- **The card follows its content.** Each block on it has the direction
  of its own text, whatever the app's language. The same ayah with the
  same translation is laid out the same in an English app and an Arabic
  one. Only the credits' wording (the app's language) differs.

The app sets `direction` on its root view, so everything inherits it
unless told otherwise. Every block on the card therefore **sets its own
direction explicitly** and never inherits.

**On the card**

| Block | Direction | Alignment |
|---|---|---|
| Surah name (calligraphic) | — | centred |
| Arabic (ayah or hadith) | always RTL, set on its own container (§12.6 step 4) | centred lines |
| Translation | the edition's `rtl` flag (`translations.ts`): RTL for Urdu, LTR for the rest | centred on one page; its own start side when it runs to a second page |
| Tafsir or explanation | the edition's `rtl` flag (`tafsir.ts`) | its own start side, because it is paragraphs |
| Credits | the app language's direction | start side; the wordmark on the end side |
| Reference at the top of pages 2+, and "1 / 3" | the app language's direction | centred |

- **Text whose direction differs from the layout's goes through the
  existing `foreignText()` / `ownSideAlign()`** (`src/i18n/foreignText.ts`).
  That module already handles the three things this needs:
  `writingDirection` (iOS), a directional isolate (Android), and the
  `textAlign` value that lands on the text's own side on both. An English
  tafsir under an Arabic app, or an Urdu translation under an English
  one, is exactly its case. No second helper is written.
- **Numbers never reorder.** A reference such as "103:1–3", a hadith
  number and "1 / 3" are each wrapped in a left-to-right isolate (`LRI …
  PDI`), so an RTL line cannot turn "103:1–3" into "3–103:1". Digits on
  the card are **Latin in every language**, as the app's clock times are
  (the Arabic text's own ayah medallions excepted, since they are part
  of the muṣḥaf's text).
- **Each credit line is isolated** as a whole, in the direction of the
  app's language. A Latin name inside an Arabic line ("QuranEnc.com",
  "Tanzil Project", "Mihrab") is isolated left-to-right, so its
  punctuation stays with it.
- **Two columns in landscape** (translation beside tafsir, §4.3): the
  translation is on the **start side of the translation's own
  direction** (left for English, right for Urdu) and the tafsir on the
  other. Each column keeps its own direction and alignment. Where the
  two differ in direction (an Arabic tafsir beside an English
  translation), nothing else changes.
- **Centred, so it cannot mirror wrongly:** the surah name, the hairline,
  and the text block as a whole.
- **The story-safe side band applies to both sides** (15 % each) in
  9:16. Platforms put their buttons on the right in LTR and may mirror
  them in RTL, and a card is shared to people in either. Clearing both
  sides makes the card right for both, and keeps the block centred.
- **Physical, never mirrored:** the photo (a mirrored coastline or star
  field would be a false picture), its `focus` and crop, the drift's
  pan, the shaped scrim, the grain, and every word rectangle handed to a
  video encoder. Rectangles are measured in the card's own pixel
  coordinates from its left edge, in every language.

**In the editor**

- All spacing uses `paddingStart/End` and `marginStart/End`. The only
  physical values are the Duo's bar (§4.2), marked `// rtl-safe`.
- **The side panel** in landscape is on the end side: right in LTR, left
  in RTL. The card preview takes the start side.
- **Sliders** run from the start side: the minimum is on the left in
  LTR and on the right in RTL. The `PanResponder` maths takes the
  direction as an argument (`value = rtl ? 1 − x/width : x/width`), and
  the shaded unreadable part of the tone track flips with it. Arrow
  keys: the key pointing toward the end side increases.
- **The tone slider's ends** are labelled (black at the start, white at
  the end), not left to position alone.
- **The picker strip, category tabs and the style control** start from
  the start side and scroll toward the end side. Recommended is first in
  reading order in both.
- **The video scrub bar** follows whatever the app's existing recitation
  progress bar does (`RecitationControls`), so the two never disagree on
  one screen.
- **Desktop and Web:** the page body carries the app's direction
  (`AppNavigationRoot` sets it), and the hidden export window (§12.9)
  must set the same before it captures. A card's blocks set their own
  direction, so a wrong body direction would only misplace the credits,
  and the test below catches that.

**Tests** (`__tests__/dailyCardDirection.test.tsx` for props, strings
and maths; the device sweep for rectangles, §12.12):
- The same subject and choices rendered under an English app and under an
  Arabic app: the Arabic words' order and rectangles, the translation's
  rectangles and the photo crop are **identical**. Only the credits
  block differs, and it is on the opposite side.
- An Urdu translation under an English app, and an English tafsir under
  an Arabic app, each align to their own start side, with the final
  full stop at the end of the last line and not at its start.
- "103:1–3" and "1 / 3" read the same, character for character, in an
  RTL credits line.
- Landscape columns: English translation on the left, Urdu on the right.
- Slider maths: the same touch at 25 % of the width gives 0.25 in LTR
  and 0.75 in RTL, and the arrow keys follow.
- No `Left`/`Right` style keys under `src/daily/` without an `rtl-safe`
  marker (`__tests__/rtlAudit.regression.test.ts` already checks this;
  confirm that it scans the new folder).
- Device check in Phase C: one card in an English app and one in an
  Arabic app on the phone, and the editor in both, including landscape.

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
- **Text:** the Arabic and the translation in the reader's hadith
  language, where HadeethEnc has that hadith in it. In place of tafsir,
  the toggle shows HadeethEnc's explanation.
- **Not every hadith exists in every language** (measured 2026-12-15 on
  the published packs). Of today's 104 picks, English and Arabic have
  all 104, but French has 69, Swedish 49 and German 45. Only 24 are in
  all 13 app languages. So "in every app language" cannot be the rule:
  length is judged **in each app language that has the hadith**. A
  reader whose language lacks the day's hadith gets what the hadith of
  the day card already shows them today for a missing entry (Phase F
  step 1 confirms what that is and keeps it).
- **Long hadith are not in the set.** The build filters every candidate
  by word caps in every app language that has it (§12.2), the fit sweep
  confirms it on a device, and a hadith is a candidate only if **both**
  fit one card in every format:
  - its translation, with the Arabic;
  - its explanation.

  Fit is judged at the format's smallest type size (§4.3). A hadith of the
  day never needs extra pages. The review document shows each excluded
  hadith with the language and format that excluded it, so a hadith
  dropped by one long translation is visible, not silent.
- **The pool and the caps (D43, decided with Hassan 2026-12-15).** At
  the first caps (70 / 110 words) and "Agreed upon" alone, only 55
  candidates survived the topic rule, too few. So:
  - **the pool is every HadeethEnc entry graded ṣaḥīḥ that al-Bukhārī or
    Muslim reports** (its Arabic attribution names either, with or
    without another book): 1,651 entries, 849 of them "Agreed upon";
  - **the caps are 90 words for the hadith and 140 for the explanation**.
    90 is the ayah card's own cap on its translation; HadeethEnc's
    English opens with the chain (~20 words), which may not be cut.
  - Result on the 2026-11-25 packs: 522 through the topic rule, of which
    6 are the same hadith under a second id and set aside (one id per
    hadith, so the cycle cannot show it twice); **199 fit one card with
    their explanation** (48 in all 13 languages), and **81 more without
    it** (D42). Of today's 104 picks, 50 fit with their
    explanation, 24 without, 30 do not fit.
  - Wider pools were measured and not taken: every ṣaḥīḥ entry (266 + 123)
    adds hadith reported only by Abū Dāwūd, at-Tirmidhī or Aḥmad; ṣaḥīḥ
    and ḥasan (296 + 129) adds a second grade to explain on a daily card.
  - **Not random:** each candidate still passes the topic rule and is
    picked by hand. A sample of 30 of the additions read as about 22
    suitable and 7 not (a punishment, a heavy scene of the Fire, a ruling,
    the merits of named Companions…), as with today's list: the topic
    tags cannot tell them apart, the review does.
- **Credits:** who reported it, as HadeethEnc's attribution says (not
  every pick is "Agreed upon" any more, D43), the grade, and "Source:
  HadeethEnc.com" with the version (§3).
- The cycle code is shared (§1.6).

---

## 7. Platforms and export

| Platform | Capture | Share | Save |
|---|---|---|---|
| iOS, iPadOS | view-shot | share sheet | Photos, add-only (`NSPhotoLibraryAddUsageDescription` exists already, but its text names only the monthly image, so it is reworded) |
| Mac (Catalyst) | view-shot | share sheet | share sheet → Save / Photos |
| Android | view-shot | share sheet | MediaStore `Pictures/Mihrab`; no permission needed on 10+ |
| Windows / Linux (Electron) | **new: render the card in a hidden offscreen window at export size**, then capture | a save dialog (the existing share shim) | same, plus copy the image to the clipboard |
| Mihrab Web | **new: no capture exists** (`bridge.js` throws). The route and its expected limits are in §12.9 step 3 | Web Share with files where the browser has it | a download |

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
  - **An opening breath of 0.8 s.** The background is already drifting
    and the first ayah is on screen from the first frame, so the cover a
    story or reel takes from that frame shows the ayah, not a bare
    picture. The recitation starts after the breath.
  - **A hold of 1.2 s at the end**, so the last ayah lingers instead of
    cutting off.
  - **A 300–400 ms cross-fade between screens.** It starts **as the next
    ayah's audio starts**, never before, so after the first screen no text
    is on screen ahead of its recitation. The outgoing screen fades over the same span.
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

- **Per-ayah recordings only**, in the first version. Checked in
  `reciters.ts` on 2026-12-15:

  | Riwāyah | Per-ayah recordings | Video |
  |---|---|---|
  | Ḥafṣ | 42 (9 with word timings) | yes |
  | Warsh | 2 | yes |
  | Qālūn, Shuʿbah | none; whole-surah files only | not in the first version |
  | al-Dūrī, al-Sūsī, al-Bazzī, Qunbul | no recordings in the app | no |

  A whole-surah file would mean downloading a surah of up to 100 MB or
  more to make a 20-second video, and cutting inside it. That waits.
  Where video is not offered, the Still card still is, and the editor
  says why in one line.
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
  - Word timings come from the existing quran-align data, which is Ḥafṣ
    only, so word highlighting exists only for Ḥafṣ reciters that have
    it.
- **The audio's terms.** EveryAyah's site **states no licence or terms
  at all** (its front page was read on 2026-12-15). So there is nothing
  that forbids this use, and nothing that grants it. The default taken
  (D34): video is offered on the same footing as the reader's audio
  today, with the reciter credited on screen; the video is made on the
  reader's device and shared by the reader, and the app distributes
  nothing. This is recorded in `docs/data-sources.md` with the date. **It
  is a judgement, not a clearance, and it is Hassan's to overrule** at
  the start of Phase G. If a source later states terms that forbid it,
  its reciters leave the video picker and stay in the reader.

### 8.3 Backgrounds in motion

- **Every background gets the same slow drift**: a subtle pan and zoom
  over the whole video, using the same crop and `focus`. Generated
  backgrounds drift like photos; they are not animated separately, so
  the encoders have one kind of background.
- **The background is baked once.** The card renderer captures the
  photo with its blur already applied, at 1.06× the video's size, so the
  zoom never upscales. The encoder only moves that one bitmap. The
  shaped scrim is captured once as its own static full-frame layer,
  because it belongs to the text block and must not drift. **No encoder
  blurs, dims or tints anything**, so the still card and the video
  cannot differ in their look.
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
  word**, which the card has from laying the Arabic out word by word
  (§12.6 step 4).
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
- The encoder composites the baked background (moving, §8.3), the static
  scrim layer, the timed text-block PNGs at their positions with their cross-fades, the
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
| Android | **Media3 Transformer + Effect** (`media3-transformer`, `media3-effect`, the same 1.11 version as the player; Apache-2.0, fine for F-Droid) | A Composition with **two sequences**, because every item in a sequence must have the same tracks: (1) the background as an image item, with the drift as its only effect, and the scrim, the text-block PNGs, credits and clipped highlight copy as timed overlays; (2) the ayah audio files in order. |
| iOS, iPadOS, Mac | **AVFoundation: `AVAssetWriter`**, drawing each frame with Core Graphics | Each frame: the baked background under the drift's transform, the scrim, the current screen's PNG at its fade and ink, the same PNG clipped to the current word, and the static PNGs. The ayah audio is joined in an `AVMutableComposition` and written to the same file. H.264/AAC. The Core Animation export tool is **not** used: it needs a real video track underneath, and works only in export. The spike (§12.10 step 1a) proves the speed. |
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
  tests stay where they are and stay green untouched.
- `scripts/quran/daily-candidates.ts`, `tafsir-units.ts`,
  `daily-list.ts`, `daily-picks.json`.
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
- `scripts/backgrounds/sources.json`, `build.ts` (crops, thumbnails,
  `lum`/`busy`, manifest, contact sheet);
- `assets/backgrounds/`;
- `src/daily/pairing.ts`;
- the generated backgrounds.

**Done when:**
- The licence gate and the Standard budget (≤ 6 MB) pass.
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
- Exports are checked on the emulator and the simulator for content;
  the blur's speed once on the Pixel 2, in the end-of-phase device pass
  (D40).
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
**Files:** the Extended and Full photos as mirror Release assets, the
download-manager entries, and the picker's "offer this tier" sheet.

**Done when:**
- Extended and Full each count as installed only when complete, show
  their size first, delete cleanly, and work offline afterwards.
- Moving from Extended to Full fetches only the photos not already there.
- **A download cut at 85 % continues from there**, including after the
  app is killed: files in place are skipped, and every file is checked
  against its `sha256`.
- Mihrab Web gets Extended from GitHub Pages and does not offer Full.
- No host outside GitHub Releases / GitHub Pages is contacted, so
  `networkHosts.test.ts` passes with no new host.

### F — Hadith
**Done when:**
- The length filter has run in each app language that has the hadith, and the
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
- Android: `MihrabCardVideoModule.kt` on Media3 Transformer/Effect;
- Apple: `MihrabCardVideo.swift` on AVFoundation
  (registration and keep rules as §12.10 step 5 says);
- desktop/Web: a WebCodecs encoder after its spike;
- the audio-source terms in `docs/data-sources.md`.

**Done when:**
- Hassan has confirmed D34, the audio terms are recorded (§8.2), and both
  encoder spikes met their targets.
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
| D15 | Who reviews the images | **decided:** you, every item, on the contact sheet. An agent never marks one reviewed |
| D16 | Download tiers | **decided:** Standard (in the app), Extended (~8 photos per category), Full (the whole library). Photos only: **no video backgrounds** |
| D17 | Library size | **decided:** 8 categories; Standard 8 photos, Extended 64, Full up to 192. Standard budget ≤ 6 MB |
| D18 | How a tier downloads | **decided:** photo by photo, as the per-ayah audio does. Files on disk are the resume, so no archives and no HTTP Range |
| D19 | Tier integrity | **decided:** each file's `sha256` is pinned in the app's bundled manifest. No signing key; new photos arrive with an app release |
| D20 | Photo format | **decided:** WebP (iOS 15.1 and Android 7 both decode it), built with `sharp` on the Mac only |
| D21 | Where fit is measured | **decided:** word caps in the build scripts, then a dev-only fit sweep on a device (§12.6 step 11). Node cannot measure shaped Arabic |
| D22 | Arabic layout on the card | **decided:** word by word in a wrapping row, which gives every word's rectangle on every platform |
| D23 | Sliders in Paper and Soft Glass | **decided:** Paper: tone picks parchment or obsidian, dim and blur off. Soft Glass: blur is the panel's frost, dim its veil |
| D24 | Where the editor's choices are kept | **decided:** `QuranPrefs.cardEditor`, one new optional field; the background is not remembered |
| D25 | The notification's tap | **decided:** unchanged; "Make a card" is on the card it opens |
| D26 | Shipping while unfinished | **decided:** Phase A ships as it lands; the editor sits behind `DAILY_CARDS` until each phase is done |
| D27 | Order | **decided:** A → B → C → E → F → D → G |
| D28 | First-pass draft size | **decided:** about 250 proposals for about 120 picks. As built: 173, with nothing padded in |
| D29 | Slider and gradients | **decided:** no new dependencies: `PanResponder` and `react-native-svg` |
| D30 | Direction of the card | **decided:** each block takes its own text's direction, independent of the app's; only the credits follow the app's language (§4.7) |
| D31 | Digits on the card | **decided:** Latin in every language, isolated so references never reorder; the muṣḥaf's own medallions excepted |
| D32 | Story-safe side band | **decided:** cleared on both sides, so one card is right for LTR and RTL viewers |
| D33 | Hadith length, given that packs differ by language | **decided:** judged in each app language that has the hadith; candidates redrawn from the whole "Agreed upon" pool under the caps (146 pass) |
| D34 | Recitation in shared videos, with EveryAyah stating no terms | **decided (Hassan, 2026-12-15):** offered, reciter credited, on the same footing as the reader's audio. EveryAyah re-read that day: still no terms (`docs/data-sources.md`) |
| D35 | Which recordings video uses | **decided:** per-ayah recordings only in the first version (Ḥafṣ, Warsh). Still cards for every riwāyah |
| D36 | How the video's look is made | **decided:** the card renderer bakes the blurred background and the scrim; encoders only move, layer and time them |
| D37 | Where layout is tested | **decided:** on a device, in the sweep. Jest tests logic only (§12.12) |
| D38 | Muṣḥaf marks on a card | **decided:** the ḥizb-quarter mark ۞ is left out; the sajdah mark ۩ stays |
| D39 | Backgrounds for the Justice area | **decided:** mountains, then fields (§2.5's table had no row for it); textures after both, as for every area |
| D40 | Where it is tested | **decided:** correctness on the Android emulator and iOS simulators, headless; real devices only for the speed checks, in one pass at the end of Phases C and G |
| D41 | The ayah mark on a card | **decided (revised 2026-12-15):** the medallion the reader's own page draws: the face's own for a muṣḥaf set from its print's lines (IndoPak), `ayahMark()` for every other, Warsh and the QPC faces included |
| D42 | A hadith whose explanation is too long for a card | **decided:** offered in its own section of the review; picked, its card has no explanation toggle (81 candidates under D43) |
| D43 | The hadith pool and caps | **decided with Hassan:** HadeethEnc entries graded ṣaḥīḥ that al-Bukhārī or Muslim report; hadith ≤ 90 words, explanation ≤ 140, in every app language that has it; one id per hadith. 199 + 81 candidates (was 55 + 36 from "Agreed upon" at 70 / 110) |

(D4, a light veil, was dropped: the dim is always a dark veil, tinted
from the picture (§4.6), and the text tone follows it, §5.)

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
- Hadith length filter: every listed hadith is within the caps in each
  app language that has it; the exclusions are listed.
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
- **Resume:** a fake server cut after some files, then a restart, fetches
  only the missing ones, and a file with a wrong hash is never moved
  into place.
- **Video text count:** a 10-ayah unit produces no more than one capture
  per screen plus the static ones (credits with wordmark, surah name).
  Highlighting adds none.
- No snapshot tests: every assertion is explicit, as everywhere in this repo.

---

## 12. Execution guide

How to carry the plan out, step by step. Read AGENTS.md first, as always.
Where this section and an earlier one differ, this one is the newer.

### 12.1 Ground rules for the run

- **Order:** A → B → C → E → F → D → G. A and B can run side by side,
  because B waits on photo review and A on ayah picking. D (desktop and
  Web export) comes after the mobile editor is settled, and G last.
- **Three stops for Hassan, and only three:**
  1. Phase A, after the first-pass draft: he picks the ayat.
  2. Phase B, after the contact sheet: he keeps or drops each photo.
  3. Phase F, after the hadith review document: he picks the hadith.

  At a stop, the run pushes what is finished, writes what it needs in one
  short message, and continues with any phase that is not blocked.
- **Main stays releasable.** Phase A ships as it lands. Everything from
  Phase C on sits behind one flag, `DAILY_CARDS` in
  `src/config/features.ts` (new; `false` in release builds until the
  phase's "done when" holds), so a release can be cut at any time. The
  flag only hides the entry points (§4.5). No code is left unbuilt or
  untested behind it.
- **Commits:** one per step below, pushed in batches so a push does not
  cut across a CI run in progress. No release, tag or store submission
  is part of this plan.
- **`unset NODE_ENV` before any `npm` command, not only jest and tsc.**
  The Mac's shell exports `NODE_ENV=production`, and `npm install` under
  it prunes every dev dependency (468 packages, Jest included, on
  2026-12-15). Recovery is `git checkout -- package.json package-lock.json`
  then `npm ci` with it unset.
- **Each step ends with** `unset NODE_ENV; npx tsc --noEmit -p .` and the
  step's own jest file green. Each phase ends with the full jest run,
  `node scripts/audit-locales.ts`, and the F-Droid debug build
  (`./android/gradlew -p android assembleFdroidDebug
  -PreactNativeArchitectures=arm64-v8a`).
- **Strings:** every new key goes into all 13 locales in the same commit
  (`node scripts/add-locale-key-translated.ts`, or `/locale-add`), using
  the religious-term table of the `locale-translator` agent. Keys live
  under `dailyCard.*`.
- **Where things are tested (D40, 2026-12-15).** Correctness is tested
  on the **Android emulators** `Mihrab_Shots_37` (API 37, Pixel 7) and
  `mihrab_api29` (API 29, the Pixel 2's era), run with `-no-window` and
  addressed by serial (`emulator-5554`, `-5556`) so nothing reaches the
  phone. (`Medium_Phone_API_36.1`, named in CLAUDE.md, no longer exists
  on this Mac.) and the **iOS simulators** (iPhone 17, and the iPhone Duo for
  §4.2), all headless: what loads, what a capture holds, whether the
  word-by-word Arabic matches the single run, layout, RTL, every
  language and format, and that an export plays. That is nearly all of
  it. **Speed is the one thing they cannot measure**: the emulator draws
  with the Mac's GPU and the simulator is the Mac, so a blur or an
  encode that is instant there says nothing about a 2017 phone. The
  timing checks (blur on the Pixel 2, the encoders' 3× target) are
  collected into **one real-device pass at the end of Phase C and of
  Phase G**, through the Play internal track for Hassan's phone, never
  `adb install` there. Until then the editor is built so that it stays
  correct if a device turns out slow (the blur is precomputed per crop,
  captures are sequential).

### 12.2 Constants (one file: `src/daily/constants.ts`)

Starting values. The fit sweep (§12.4) may tune the type sizes, but never
loosens a cap without Hassan seeing the change.

| Constant | Value |
|---|---|
| Longest unit (D1) | 5 ayat |
| Candidate word caps, reference unit | Arabic ≤ 60 words; reference translation ≤ 90 words |
| Hadith word caps, in each app language that has the hadith | hadith ≤ 90 words; explanation ≤ 140 words (Chinese: characters ÷ 2) (D43) |
| Pages per card | ≤ 6 |
| Formats (px) | 1080×1920, 1080×1350, 1080×1080, 1920×1080 |
| Text block | aims ≤ 60 % of the canvas, hard stop 72 % |
| Arabic : translation size | 2.0 (range 1.8–2.2); line height 2.0 |
| Type floors (px at export size) | Arabic 44, translation 26, tafsir 24, credits 20 |
| Ink | translation 0.88, surah name 0.70, wordmark 0.58, resting words in video 0.78 |
| Contrast | body ≥ 4.5 : 1, Arabic ≥ 3 : 1 |
| Dim | 0–0.85, default 0.35; blur 0–24 px at export size, default 0 |
| Grain | 2.5 %, a 128×128 tile from seed `0x4d696872` |
| Story-safe bands (9:16) | top 14 %, bottom 20 %, each side 15 % (checked in Phase G) |
| Library | 8 categories; Standard 1, Extended 8, Full ≤ 24 photos per category |
| Photo files | WebP quality 82; portrait 1080×1920, landscape 1920×1080; thumbnail 240 px, quality 70 |
| Tier downloads | 4 files at a time; mirror tag `data-backgrounds-v1` |
| Video | 30 fps, H.264 about 6 Mbit/s, AAC 128 kbit/s; opening 0.8 s, hold 1.2 s, cross-fade 350 ms |
| Drift | zoom 1.00 → 1.06 over the whole video, pan ≤ 2 % toward `focus` |
| Longest video from the reader (D14) | 10 ayat or 180 s |

### 12.3 Shapes

```ts
// src/quran/daily-list.json (generated; Ḥafṣ numbering throughout)
{ note, reviewed: boolean, areas: string[],           // area ids, e.g. "mercy"
  picks: [{ s: 39, a: 53,                            // the anchor
            unit?: [from, to],                       // only where ≠ [a, a]
            area: "mercy", scene?: "sea",
            groups?: { "<editionId>": [from, to] } }] }
// `unit` is ONE reviewed unit per pick, not one per edition: reviewing the
// same join thirteen times would be noise. An edition that groups gives the
// union of `unit` and its group (never less than either); `groups` carries
// only the groups that widen the unit, read from the mirror by
// tafsir-units.ts, so the app needs no tafsir file to know them. Over the
// cap, that edition is not offered that day (dailyAyahUnit). As built,
// 2026-12-15.

// src/daily/types.ts
type CardSubject =
  | { kind: 'ayah'; surah: number; from: number; to: number;   // reader's numbering
      daily?: { area: string; scene?: string } }
  | { kind: 'hadith'; id: string; daily?: { area: string; scene?: string } };

type CardChoices = {                 // remembered, additive in QuranPrefs.cardEditor
  format: '9:16' | '4:5' | '1:1' | '16:9' | 'auto';
  style: 'atmospheric' | 'paper' | 'glass';
  tone: number | 'auto';             // 0 = black … 1 = white
  dim: number; blur: number;
  translation: boolean; tafsir: boolean; tafsirEdition?: string;
  mode: 'still' | 'video'; reciter?: string };
```

- `CardChoices` is stored as one new optional field,
  `QuranPrefs.cardEditor` (`src/quran/quranTypes.ts`), so the settings
  schema only grows, as AGENTS.md requires. It syncs with the other Quran
  preferences. The chosen background is not stored.
- Navigation: one new native-stack screen, `CardEditor: { subject:
  CardSubject }`, beside `ShareMonth` in `src/navigation/types.ts`,
  presented full screen.

### 12.4 Phase A — the ayah list

1. **Extract the cycle.** Move `seeded`, `cycleSeed`, `shuffled`,
   `cycleOrder`, `dayNumber` and `dailyIndex` from `src/hadith/daily.ts`
   into `src/daily/cycle.ts`. They already take the list's length and
   areas as arguments, so nothing in them is about hadith.
   `hadith/daily.ts` keeps its exports and calls it. First write
   `__tests__/dailyCycleUnchanged.test.ts`: the hadith of the day for the
   next 400 days, recorded **before** the move, equal after.
   `__tests__/hadithDaily.test.ts` and `hadithOfDayOnToday.test.ts` stay
   green untouched.
2. **Candidates.** `scripts/quran/daily-candidates.ts` reads the bundled
   Arabic and `en.sahih`, and writes `scripts/quran/daily-candidates.json`:
   every ayah under the word caps, not a *muqaṭṭaʿāt* ayah, and not in the
   ruled-out list `scripts/quran/daily-excluded.json`. That list holds
   ranges with a reason each (rulings, fighting, named groups, specific
   events), is drafted by the run, and is in the review for Hassan to
   correct.
3. **Units.** `scripts/quran/tafsir-units.ts` downloads each tafsir
   edition's 114 surah files from the mirror (`data-tafsir-<id>`) into
   `scripts/quran/.cache/` (gitignored), finds each candidate's group
   (consecutive identical texts), and writes
   `scripts/quran/tafsir-units.json`. A group that is only a surah's
   naming note shared by its first ayat (Muyassar, §0) is detected by the
   note's heading and not treated as a group.
4. **First pass.** The run writes `scripts/quran/daily-draft.json`
   (from `daily-draft.src.ts`, through `daily-draft.ts`, which checks every
   reference against the text): **173** proposed picks as built, fewer
   than the 250 aimed for, because weak proposals were left out rather
   than padded, each with an area, a one-line reason against
   §1.2, the proposed unit for the ayah-by-ayah editions with the tafsir
   words that justify it, and an optional scene. It over-proposes on
   purpose, so that about 120 survive.
5. **Review document.** `scripts/quran/daily-list.ts --draft` writes
   `docs/quran/daily-review.md` from the draft (§1.4's shape; the
   translation shown is `en.sahih`, the tafsir is English Al-Mukhtasar,
   with the Arabic Al-Mukhtasar beside it).
6. **STOP 1.** Hassan moves entries from `daily-draft.json` into
   `scripts/quran/daily-picks.json`, or edits them. Nothing else decides.
   **Done 2026-12-16:** Hassan approved all 173 proposals as drafted. The
   picks file holds them (`reviewed: true`, with his sign-off noted), and
   `daily-list.ts` wrote the list; the verse of the day and its
   notification now come from it.
7. **Generate and wire.** `daily-list.ts` writes
   `src/quran/daily-list.json`. `src/quran/dailyAyah.ts` gets
   `verseOfTheDayRef` (moved from `search.ts`, which re-exports it, so
   `QuranScreen`, `useVerseOfTheDay` and `notifications/ayahOfDay.ts`
   change nothing), `dailyAyahPick`, `dailyAyahUnit(pick, editionId)`, and
   the old pick as `anyAyahOfTheDay`. `unitInRiwayah` (§1.7) is in its own
   module, `src/daily/riwayahUnit.ts`, so the three ayah-count tables load
   only where a card needs them, not on the notification path. **Done
   2026-12-15**; it ships safely before the picking, because an empty list
   gives the old pick exactly as it was.
8. **Tests:** `__tests__/dailyAyahList.test.ts` (integrity, §11) and
   `__tests__/dailyAyahRiwayah.test.ts` (§11's riwāyah cases, for every
   pick in every riwāyah).
9. **Check on a phone:** the Quran screen's verse of the day and the
   scheduled notification show the same pick for today and tomorrow
   (`rescheduleAyahOfDay` runs on launch, so notifications already
   scheduled by the old version are replaced the first time the new one
   opens).

Until `reviewed` is true, the list ships only if Hassan says so at
STOP 1. A fallback is not needed: an empty or missing list makes
`verseOfTheDayRef` fall back to the old function, and a test holds that.

### 12.5 Phase B — backgrounds

1. **Tools.** `sharp` as a devDependency (build only: it is never in the
   app, and the F-Droid build never runs it, because its outputs are
   committed or uploaded). Originals live outside the repo, in
   `~/Mihrab-backgrounds/originals/`.
2. **Gather.** `scripts/backgrounds/gather.ts [category…]` queries the
   sources of §2.6 for each category and appends candidates to
   `scripts/backgrounds/sources.json` with `keep: null`, saving each
   item's licence evidence. It enforces the licence filter and the size
   floor, and skips keyword matches for people and animals. Aim for about
   40 candidates per category, so that 24 survive review.
   **As built (2026-12-15):** the US-government photo libraries are read
   through Wikimedia Commons by licence template (`Cc-zero`,
   `PD-USGov-NPS`, `PD-USGov-NOAA`, `PD-USGov-USDA-FS`, `PD-USGov-BLM`,
   `PD-USGov-FWS`), plus NASA's own API, ambientCG and Poly Haven. The
   NPGallery and Flickr routes are not used: NPGallery has no search API,
   and Flickr needs an API key. Commons answers a busy moment with an
   error object, not a failed request; the gatherer retries those, since
   skipping them silently once left sea with one candidate. The same
   picture uploaded twice (a NARA scan as `.tif` and `.jpg`) counts once.
   Commons files that came from Unsplash are skipped even when tagged
   `{{Cc-zero}}` (§2.1): pre-June-2017 Unsplash photos were CC0, but
   whether one predates the change rests on the uploader's word.
   320 candidates, 40 in each category.
3. **Contact sheet.** `scripts/backgrounds/build.ts --sheet` writes
   `~/Mihrab-backgrounds/review.html` (outside the repo; it shows the
   previews from disk). Keep/drop, tier, category and a click-to-set focus
   are set on the sheet, which exports `background-decisions.json`;
   `build.ts --apply <file>` writes them into `sources.json`. The sheet
   shows both crops as they would be cut over the preview, the focus
   dot, the measured scrim colour as a swatch, and the licence evidence.
   No sample text: §5 keeps any card readable, so the sheet is for
   judging the picture.
4. **STOP 2.** Hassan sets `keep: true | false`, the category, and
   `tier` (`standard` for one per category, `extended` for 8) on each
   item in `sources.json`. Unmarked items are never built.
5. **Build.** `scripts/backgrounds/build.ts` writes (and also
   `src/daily/backgroundAssets.generated.ts`, the static `require` of
   every thumbnail and Standard photo, since Metro cannot `require` a
   computed path):
   - `assets/backgrounds/standard/*.webp` and
     `assets/backgrounds/thumbs/*.webp` (committed);
   - `assets/backgrounds/manifest.json` (committed), with `lum`, `busy`,
     `scrim`, sizes and hashes;
   - `~/Mihrab-backgrounds/out/{extended,full}/*.webp` (not committed).
6. **Upload.** `scripts/backgrounds/upload.sh` creates or updates the
   release `data-backgrounds-v1` and uploads each crop as an asset named
   `<id>-<p|l>.webp` (`gh release upload --clobber`), then verifies every
   asset's size against the manifest. An item's files never change once
   published: a changed photo gets a new id.
7. **Generated backgrounds.** `src/daily/generated.ts`: the six Sky moods
   (`skyMoods.ts`), four gradients and two quiet patterns, each drawn
   with `react-native-svg` (already a dependency) and each with a
   computed `lum` grid and `scrim`.
   **Done 2026-12-15**: the skies are the realistic track's moods
   (night → night, dawn and sunset → dawn, morning → fields, midday → sea,
   golden → mountains); indigo, sea, green and sand grounds; an eight-fold
   lattice at 14–16 % over ink and over paper (textures). Drawn by
   `card/GeneratedBackgroundView.tsx`. A pattern's measured cells
   alternate ground and line, so a text always meets both extremes.
   `__tests__/dailyGenerated.test.ts` holds every one readable undimmed
   and at the strongest dim, in every format.

8. **Pairing.** `src/daily/pairing.ts`, with
   `__tests__/dailyBackgrounds.test.ts` (licence gate, budget, hashes of
   the committed files, tiers, pairing coverage).
9. **About.** The photo credits go in
   `AttributionsSettingsScreen.tsx`, generated from the manifest.

### 12.6 Phase C — the editor (mobile and Mac)

Folder `src/daily/card/`. Steps, one commit each:

0. **Foundation spike (half a day), before anything is built on it.** A
   throwaway screen, on the Android emulator and the iPhone 17
   simulator (D40):
   - a bundled WebP through `require`, and one from a `file://` path;
   - `captureRef` of a view holding an `Image` with `blurRadius`, an
     SVG radial gradient, and the repeated grain tile, at exactly
     1080×1920;
   - the same ayah drawn as one text run and word by word, in Ḥafṣ
     Uthmani, IndoPak and Warsh, captured and compared. They must match
     except for line breaks.

   If any of the three fails on a platform, the run stops and reports
   before Phase C continues, because steps 4, 8 and 9 rest on them.

   **Done 2026-12-15: all three pass on API 37, API 29 and iOS 26.4
   (iPhone 17).** The screen is `src/dev/cardSpike/` (dev builds,
   `mihrab://dev/card-spike`); `node scripts/daily/spike-compare.ts
   <folder>` reads its captures and prints the numbers. Rerun both after
   any change to fonts, `react-native-view-shot`, `react-native-svg` or
   the Image pipeline.
   - Every capture is exactly 1080×1920. Blur cuts fine detail ~8×, the
     radial gradient darkens the corners 50 → 11, the grain shows, and a
     `file://` copy draws the bundled WebP pixel for pixel.
   - The `file://` copy could not be made with `RNBlobUtil` on the
     emulator (its NAT cuts streamed downloads, CLAUDE.md §7); RN's
     `fetch` was used. Phase E's downloads will meet the same thing on
     the emulator and must be tested through `fetchAyahFile`'s fallback
     pattern.
   - **Word by word matches the run only with `alignItems: 'baseline'`
     on the row.** Top-aligned, every word carrying an ayah mark in a
     second face sat 10–19 px off the others in IndoPak and Warsh, on both
     platforms (Ḥafṣ passes either way: the medallion face shares
     AmiriQuran's metrics). With baseline alignment every word matches
     its glyphs in the run (correlation ≥ 0.96) within 8 px.
   - **Each word carries its own trailing space.** Spacing words by the
     face's measured space ("ا ا" less "اا") fails: the IndoPak face
     measures it as 0 on both platforms, and the words collide.
   - The face's own medallion (D41) also matches word by word, where the
     face shapes it (IndoPak; see D41 for the QPC faces).
1. `readability.ts`: pure functions (contrast, the tone rule, the shaped
   scrim's strength per cell) with `__tests__/dailyReadability.test.ts`
   (§5's matrix over the committed manifest). No UI yet.
   **Done 2026-12-15**, with `src/daily/constants.ts`. The matrix runs
   over synthetic backgrounds (flat, split, graded, noisy, a single
   bright cloud; four scrim hues) until the manifest is committed, then
   over every manifest crop as well. Blends are done on gamma-encoded
   values, as the platforms composite; with blur on, the cells within its
   reach of a text count as behind it.
2. `credits.ts`: the credit lines for any combination, with
   `__tests__/dailyCredits.test.ts`.
   **Done 2026-12-15.** The reading line uses the app's own name for the
   riwāyah (`quran.riwayahWarsh`: "Warsh"), labelled "Reading tradition:",
   and IndoPak is "Script: IndoPak", since it is Ḥafṣ in another script.
   QuranEnc's versions moved to `src/quran/quranencVersions.ts`, which
   Settings → About now reads too, so the two cannot disagree; a test
   fails if a QuranEnc edition is added without one. Tafsir in another
   language than the app's is followed by that language's own name
   (`languageLabel`).
3. `cardText.ts`: loads the subject's Arabic with `riwayahAyahText` /
   the bundled text exactly as `AyahActionSheet` does, the translation
   and the tafsir over `meaningSpan`, and the hadith's text from
   `hadith/library.ts`.
   **Done 2026-12-15.** The sheet's two passage loaders moved to
   `src/quran/ayahPassages.ts`, which both now use. The card takes the
   basmalah off first āyahs (by its letters, as the scripts do) and ۞
   (D38); the shared text (§3) is `sharedText()`.
4. `CardView.tsx`: the card at a given pixel size. **The Arabic is laid
   out word by word**: each word is its own `Text` in a wrapping,
   right-to-left row **aligned on the baseline**, each word carrying its
   own trailing space (step 0), and the last word of an ayah shares an
   unbreakable group with its mark (§4.6, D41). Arabic shaping never crosses a space, so
   this draws the same glyphs as one run, and it gives every word's
   rectangle from `onLayout` on every platform. Phase G's highlighting
   and its preview both need exactly that.
   **Set `direction: 'rtl'` on the Arabic container itself**, and use
   plain `flexDirection: 'row'` inside it. The app puts `direction:
   'rtl'` on the whole tree for Arabic and Urdu (`AppNavigationRoot`), so
   a row that relies on the app's direction, or on `row-reverse`, comes
   out mirrored in one of the two. The translation's container sets its
   own direction from the edition's `rtl` flag in the same way. A test
   renders the card under an LTR app (English) and an RTL app (Arabic,
   Urdu) and checks that the word order and every word rectangle are
   identical.
   **Done 2026-12-15** (`CardView.tsx`, `__tests__/dailyCardView.test.tsx`;
   `src/dev/cardSpike/CardPreviewScreen.tsx` captures five cards, at
   `mihrab://dev/card-preview`, checked on API 37 and iOS 26.4). The
   credits sit in their own block at the foot, outside the text column,
   so a long text never pushes them off. The preview found two faults,
   both fixed: the grain tile drew once instead of repeating on Android
   (`resizeMode="repeat"`), so it is tiled by hand; and the QPC faces'
   medallions were cut at the bottom (D41, revised). A unit whose
   riwāyah text is not on the device comes back `missing` from
   `cardText.ts` and is never drawn empty.

5. `fit.ts` + `usePages.ts`: step the type down to the floors, then
   page (§4.3).
   **Done 2026-12-15** as `card/fit.ts` (the arithmetic, tested in
   `__tests__/dailyFit.test.ts`) and `card/useCardFit.tsx` (the measuring;
   `pagesOf` makes the pages). The type steps down a tenth at a time from
   72 / 36 / 30 / 24 px to the floors, about six steps. The room is the
   column, capped at 72 % of the card. The tafsir is paged from the lines
   the whole card's layout reported, so paging costs no extra layout.
   Checked in the card preview on API 37: a 9:16 card with a tafsir of
   ~200 words stepped down to fit one page; one three times as long made
   three pages, split at sentence ends; Āyat al-Kursī with its translation
   does not fit 1:1 at the floors and is reported `tooLong` (the fit sweep,
   step 11, will list every such pick and format).
6. `Slider.tsx` in `src/components/`: one small slider on `PanResponder`,
   as `ColorPickerModal` already does, with arrow-key support. No new
   dependency.
   **Done 2026-12-15** (`__tests__/slider.test.tsx`: the maths in both
   directions, the screen-reader steps, the arrow keys, Home and End).
   Shaded stretches are drawn as unavailable and `settle` says where the
   thumb rests when let go; the tone track can be drawn as a black-to-white
   gradient with labelled ends. The responder is made with `useConst`, as
   in `ColorPickerModal`, so the React Compiler takes the component.
7. `CardEditorScreen.tsx`: layout (§4.2), controls (§4.4), the picker
   strip (thumbnails only), and the Duo rules.
   **Done 2026-12-15, first version** (`src/daily/card/CardEditorScreen.tsx`,
   route `CardEditor`, dev link `mihrab://dev/card-editor/<subject JSON>`;
   `__tests__/dailyCardEditor.test.tsx`). Format, background (Recommended
   first, then the eight categories, over the generated backgrounds), the
   tone slider (black to white, its unreadable part shaded, letting go
   there settles on the nearest readable tone, "Auto" to follow the
   background), dim, blur (disabled until there are photos), translation
   and tafsir (the explanation for a hadith) with the tafsir edition. The
   choices are kept in `QuranPrefs.cardEditor` (`coerceCardChoices`).
   Narrow: card on top; wide or landscape: card on the start side, panel on
   the end side; the Duo bar cleared on its own side. Pages show as
   numbered chips. A muṣḥaf whose text is not on the device falls back to
   Ḥafṣ with a line saying so. 25 new strings, in all 13 languages.
   Checked by touch on API 37. Still to come in this step: the tafsir
   edition list limited to editions whose unit matches the card (today it
   offers the app language's and English; `hafsTafsir` joins a shared
   passage once), and the story-safe bands; the style control waits for
   step 8, export for step 9.
   **Both done 2026-12-16:** a daily card offers only the editions whose
   group, joined with the pick's unit, stays within five
   (`offeredTafsirEditions`), and with the tafsir on shows that group's
   ayat (`cardUnitFor`); the story-safe bands are in (§12.10 step 8).
8. Styles (§4.6):
   - **Atmospheric.**
   - **Paper:** the tone slider's side picks parchment or obsidian; dim
     and blur are disabled, with a line saying why.
   - **Soft Glass:** the blur slider sets the panel's frost and the dim
     slider its veil.

   The scrim and vignette are `react-native-svg` gradients, and the
   grain is the bundled tile, repeated.
   **Done 2026-12-15** (`CardView`'s `style`; `card/paper.ts`; the style
   control in the editor; tests in `dailyCardView.test.tsx`; looked at in
   the card preview on API 37):
   - **Paper:** parchment `#f3ecdd` under dark text, obsidian `#16181d`
     under light; a double hairline frame at 32 % ink; §5 measures the
     flat ground (`paperGround`), so "Auto" is black on parchment. Dim and
     blur are disabled with a line saying why.
   - **Soft Glass:** the picture sharp; a rounded panel round every text,
     credits included, holding the same picture blurred (the blur slider,
     at least 12 px) under a veil of its scrim hue (the dim slider). §5
     measures it as the dim at full strength over the text, which is what
     it is. The panel is kept inside the card (it ran off the foot of a
     16:9 card in the first preview).
   - The corner accent is drawn when `accent` is set. **Wired
     2026-12-16:** the editor reads `computeSeasonalTreatment` itself, on
     Eid and the odd nights of the last ten. It needs no prayer times:
     Eid is the Hijri date, and the nights use the Ramadan module's own
     evening and morning hours when no times are given. There is no
     "Seasonal touches" setting any more, so nothing else gates it. The
     still export and the video carry it too.
9. `export.ts`: a `CardView` laid out at **export pixels ÷ the device's
   pixel ratio** (so the capture is exactly 1080×1920 and the like; this
   is how `ShareMonthScreen` already gets its size, by layout and not by
   scaling) → `captureRef` → share or save, plus the shared text. Every
   size inside the card is a fraction of the card's width, so the
   preview and the export are the same layout at two sizes. Android saves through
   MediaStore, iOS with the add-only permission (strings reworded, §7).
   **Done 2026-12-15** (`card/CardExport.tsx`, `card/useCardTone.ts`):
   - **One layout, not two sizes.** "The same layout at two sizes" was
     wrong in practice. Android does not lay text out in proportion: the
     Arabic of 103:1–3 broke into four lines on the preview and three in
     the exported file. So the fit, the preview and the export now all lay
     the card out at the export's own size (`exportLayout`). The preview is
     that layout scaled down (`ScaledCard`), and it shows the file's line
     breaks exactly.
   - The pages are drawn one at a time behind the opaque editor, each
     toned by `useCardTone` as the preview is, and captured as PNG with no
     width or height passed. The editor has Share (every page, plus the
     shared text) and, on Android 10 and later, "Save to gallery" to
     Pictures › Mihrab through MediaStore, with no permission. On iOS,
     "Save Image" in the share sheet saves.
   - The Photos strings in Info.plist and the "Photos and files" section
     of the privacy policy (EN, SV) now cover cards.
   - The §4.7 isolates are in: the reference, the QuranEnc version and the
     HadeethEnc version are wrapped LRI … PDI (`ltr`). The first iOS
     export in Arabic printed "3–103:1".
   - Checked: Android API 37, 9:16 saved and 16:9 shared (1080×1920 and
     1920×1080); iOS 26.4 simulator, 9:16 shared. On the simulator this
     ran with no tap, through a development-only `?autoExport=share` on
     the editor's dev link.
   - Still open: the two landscape columns (§4.7).
10. Entry points (§4.5), behind `DAILY_CARDS`. `ShareAyahModal` and
    `ShareHadithModal` are removed only when the flag is turned on.
    **Done 2026-12-15** (`src/config/features.ts`, `src/daily/entry.ts`):
    - `DAILY_CARDS` is `__DEV__`: on in development builds, off in release.
    - **The ways in:**
      - "Make a card" under the open verse of the day. It gives the day's
        whole unit in the reader's riwāyah, with its area and scene. With
        no signed-off list yet, it is the old rule's ayah alone, with no
        area.
      - "Make a card" on the hadith of the day, with the hadith's area.
      - "Share as image" in the ayah menu and in the hadith reader opens
        the editor on **Paper**, the look of the old picture.
    - **Paper from a share button is not saved as a choice.** The editor's
      new `style` parameter only says which style the card opens in. The
      remembered style changes only when the reader picks one, so tapping
      Share does not change what "Make a card" opens in next time. In the
      hadith reader the old `fitsACard` gate is lifted while the flag is
      on: the editor never cuts a hadith either, it pages it or says it
      is too long.
    - **Cards from the reader have no Recommended row.** They open on the
      first category.
    - **Paper hides the Background picker,** since Paper has no picture.
    - **The editor sizes itself from its page (`onLayout`), not the
      window.** It had padded itself clear of the Duo's vertical bar a
      second time (the navigator already does, AGENTS.md §8), and it was
      too wide by the column beside the bar and by a half-open
      foldable's pane padding. It no longer reads the bar. Two older
      source-scan failures from steps 7 and 9 were fixed with this:
      `String(palette.…)` on the slider colours, and the file being on
      the vertical-bar list.
    - **Checked:** on API 37 the editor opens on Paper from the share
      path, with no Recommended row, sized to its page. Tests in
      `dailyEntry.test.ts`.
    - **Not looked at yet:** the two "Make a card" buttons in place. The
      emulator's UI dump never settles under the Today sky, and the Duo
      simulator's "What's new" sheet covers the screen; Metro refuses its
      debugger socket from a script. Both are for the device checks
      (step 12).
11. **The fit sweep:** `src/dev/CardFitSweep.tsx`, a dev-only screen that
    lays out every pick × app language × format × riwāyah × reference
    edition off-screen and writes `card-fit-report.json` (what paged,
    what could not fit). The run executes it on the iOS simulator and on
    the phone, commits the report's summary to
    `docs/quran/daily-fit.md`, and brings any failing pick to Hassan.
    **Decided 2026-12-16** (14 of 8,996 in the lang pass did not fit, all
    in tr (Diyanet İşleri), id or fr, and 10 of them square): a card is
    offered only in the shapes where it fits, the shape asked for first
    and then the others from the most room to the least; only when no
    shape holds it is it split over two cards between ayat. Ranges are
    not shortened, and text is never cut (`src/daily/card/shapes.ts`).
12. Device checks (§9 C), then `DAILY_CARDS` on.

### 12.7 Phase E — tiers

1. `src/daily/backgroundStore.ts`, modelled on the per-ayah audio store:
   `tierStatus`, `downloadTier` (worker pool of 4, `.part` → hash check →
   move, skip what is in place), `cancelTier`, `deleteTier`, `diskUsage`.
   Files live under `<Documents>/backgrounds/`, excluded from backups
   like the other managed stores.
   **Done 2026-12-16** as `createBackgroundStore` (logic, tested on a fake)
   and `backgroundStoreDevice.ts` (react-native-blob-util). Tiers are
   cumulative; deleting Full keeps Extended. Tiers themselves:
   `scripts/backgrounds/suggest-tiers.ts` writes a sheet with the calmest
   photo of each category suggested for Standard and the next seven for
   Extended; Hassan confirms, and its export goes through
   `build.ts --apply`.
2. URLs come from `mirrorUrl('data-backgrounds-v1', asset)`. On Mihrab
   Web the same files come from the site (`/backgrounds/…`), copied in by
   the web build for the Extended tier only.
3. The download manager (`QuranDownloadsScreen.tsx`) gets a "Card
   backgrounds" section with the two tiers, sizes from the manifest.
4. The picker's cloud icon opens the same offer.
5. `__tests__/dailyBackgroundStore.test.ts` (§11's resume and hash
   cases), and `networkHosts.test.ts` unchanged.
6. `PRIVACY_POLICY.md` EN + SV: the one line of §7.

### 12.8 Phase F — hadith

1. Record HadeethEnc's stated terms in `docs/data-sources.md`. Confirm
   what `HadithOfDayCard` shows when the day's hadith is missing in the
   reader's language, and keep that behaviour for the card.
   **Terms recorded 2026-12-15.** They ask for the version to be named
   when a translation is republished, which §3 had not provided for: the
   hadith credit line now carries the pack's retrieval date, the version
   the API offered ("Source: HadeethEnc.com · 2026-11-25", `hencVersion`).
2. Extend `scripts/hadith/daily-list.ts`: draw candidates from the whole
   "Agreed upon" list (`src/hadith/agreed.json`), apply the word caps in
   each app language that has the hadith (the 13 `henc.all.<lang>.json`
   packs from `data-hadith-v1`), then the existing topic rule. Write the
   review document in §1.4's shape, with each exclusion and its cause and
   the languages each candidate exists in.
   **Done 2026-12-15, as a separate script**,
   `scripts/hadith/daily-card-candidates.ts` → `docs/hadith/daily-card-review.md`
   and `scripts/hadith/daily-card-draft.json`. Changing `daily-list.ts`'s
   rule now would fail its build on today's picks (72 of them no longer
   fit), so the shipped list stays as it is until STOP 3; then
   `daily-list.ts` takes the caps as its rule. Measured on the
   2026-11-25 packs:
   - 1,243 "Agreed upon"; 234 through the topic rule;
   - **55** fit one card with their explanation in every language that has
     them (16 in all 13); of today's 104 picks, 32;
   - **36 more** fit without their explanation (D42), 20 of them picks;
   - 52 of today's picks fit no card in some language; the review lists
     each with every cause.
   55 was too few: **D43 widened the pool and raised the caps the same
   day** (§6): now 1,651 in the pool, 522 by topic, 6 duplicates set
   aside, **199 + 81**. The
   review shows each candidate's attribution and whether it is "Agreed
   upon". After STOP 3, `daily-list.ts` takes this pool and these caps as
   its rule; `src/hadith/daily.ts` already takes any HadeethEnc id.
3. **STOP 3.** Hassan edits `scripts/hadith/daily-picks.json`.
   **Done 2026-12-16:** Hassan read the 280 candidates as cards
   (`scripts/hadith/daily-card-sheet.ts`) and kept 267, 68 of them without
   their explanation (`noExplanation` in `src/hadith/daily-list.json`; their
   card has no explanation switch). `daily-list.ts` now takes the card
   rule's candidates. Today and the Hadith tab show each hadith's own
   attribution, and one that is not "Agreed upon" opens alone.
4. Hadith areas in `pairing.ts`; the hadith subject in `cardText.ts`;
   credits; "Make a card" on `HadithOfDayCard`.
   **Areas, subject and credits done 2026-12-15** (`HADITH_AREA_CATEGORIES`,
   `loadHadithCardText`, the hadith credit line); "Make a card" waits for
   the editor.
5. The fit sweep gains the hadith list.

### 12.9 Phase D — desktop and Web

1. Desktop: a new IPC, `capture:offscreen`, in
   `desktop/electron/services.js`. It opens a hidden `BrowserWindow` at
   the export size on the app's own card route, waits for fonts and two
   frames, and captures. `desktop/web/shims/view-shot.js` uses it when
   `options.width`/`height` are larger than the on-screen node.
2. Desktop share: the existing save dialog, plus "Copy image".
3. Web spike (one day at most): draw the card through the same
   `CardView` in the page and capture it with the browser (an off-screen
   DOM node rendered to a canvas through an SVG `foreignObject`), then
   compare it with the desktop capture on 20 test units. Two known traps:
   - a `foreignObject` does not see the page's `@font-face` rules, so the
     Quran face, `SurahNames` and the riwāyah faces silently fall back to
     system fonts unless each is **inlined as a `data:` URI** in the
     SVG's own `<style>`. The comparison must include a Warsh and an
     IndoPak unit, so a fallback cannot pass unnoticed;
   - **WebKit taints the canvas** when an SVG image containing a
     `foreignObject` is drawn into it, so nothing can be read back
     (WebKit bug 156176, still open when checked on 2026-12-15; Chrome
     and Firefox allow it). Expect this route to **fail in Safari and in
     every iOS browser**, and test them by name.
   - Safari has also been reported to ignore a `data:`-URI font inside a
     canvas even where the page shows it, so an inlined font is not proof
     on WebKit either.

   So the likely outcome is: image export in Chromium and Firefox, "Copy
   text" on Safari and iOS. That is acceptable, since iPhone and iPad
   users have the app. Offer the image only where a self-test at startup
   (draw one known word, read a pixel back) passes.

   A fallback font or a tainted canvas counts as "do not match".
   - If they match: `bridge.js`'s `capture.rect` gets that
     implementation, with Web Share or a download.
   - If they do not: Web offers "Copy text", and the plan records why.
4. `desktop/README.md` and `MAINTAINING.md` updated.

### 12.10 Phase G — video

1. **Terms first:** record in `docs/data-sources.md` that EveryAyah
   states none (§8.2), re-read its site that day, and ask Hassan to
   confirm D34 before any video code is written.
   **Done 2026-12-15:** re-read that day (no terms; only a "Contact Us"
   to the Quran.com help desk), recorded in `docs/data-sources.md`, and
   D34 confirmed by Hassan.
1a. **Encoder spikes, before the timeline** (one day each, at most):
   - *Android:* a Transformer `Composition` from one still image with a
     time-varying `MatrixTransformation`, one static overlay, one
     overlay whose bitmap changes with time (`getBitmap(presentationTimeUs)`
     returning a word-sized crop), and two MP3 files in sequence. Export
     10 s at 1080×1920 on the Pixel 2 and time it.
   - *Apple:* the same 10 s made with **`AVAssetWriter`**, drawing each
     frame with Core Graphics (the background under an affine transform,
     then the layers) and appending the audio through an
     `AVMutableComposition`. This avoids the Core Animation tool, which
     needs a real video track underneath and works only in export. Time
     it on the iPhone 13.
   - Each spike either meets §8.5's target or the phase reports what it
     found before going further.
   **Done for correctness 2026-12-15; the timings wait for the phones.**
   Both spikes are the real module's first version (`MihrabCardVideo`,
   `make(job)`, the job in `src/daily/video/job.ts`), driven by the
   dev-only `mihrab://dev/video-spike`: 10 s at 1080×1920, a generated
   background drifting 1.00 → 1.08, a text layer of two screens, a
   word-sized layer that changes three times, and 103:1–2 (Husary) one
   after another.
   - *Android* (API 37 emulator): 7.5 s. As planned, except that the
     overlay changes by layer (one `BitmapOverlay` per layer, returning
     whichever picture is due) rather than by cropping one sheet. Two
     fixes from the first file: Media3 stores portrait as 1920×1080 with
     a −90° flag unless `setPortraitEncodingEnabled(true)`, and the
     recordings are 22.05 kHz, so `SonicAudioProcessor` resamples to
     44.1 kHz.
   - *Apple* (iPhone 17 simulator, iOS 26.4): 12.6 s, `AVAssetWriter` +
     Core Graphics, the recordings joined in an `AVMutableComposition` and
     read back as PCM. Both files: 1080×1920 H.264, 30 fps, AAC 44.1 kHz
     stereo, the same loudness (mean −28 dB, peak −8.6 dB), every layer
     where and when the job put it (frames checked at 0.2, 1, 2.5, 6 and
     9.8 s).
   - The contract's method is `make`, not `export`: `export` is a C++
     keyword and the iOS side is Objective-C++.
   - **Lesson for `captureScreens.ts`:** give every captured view an
     explicit size. In a right-to-left app, a wrapper without one
     stretched to the stage's width and put the word box at its far end,
     off the frame (the first iOS run).
   - Progress is polled (`progress()`), not an event; simpler, and enough
     for a bar.
   - **Still to do for this step:** time both on the real phones (§8.5:
     the Pixel 2 and the iPhone 13, or whatever Hassan has).
2. `src/daily/video/timeline.ts` (pure): screens, their audio files from
   `filesOf`, durations, word times, fades. The durations come from a
   native `probeDurations(paths)` on the same module, because JavaScript
   cannot read an MP3's length. Tested with
   `__tests__/dailyVideoTimeline.test.ts` against recorded file lengths.
3. Preview in the editor (§8.5): the existing player, the `Animated`
   drift, per-word ink.
4. `captureScreens.ts`: one PNG per screen plus the statics, with word
   rectangles from step C4.
5. TurboModule spec `src/native/specs/NativeMihrabCardVideo.ts`:
   `export(job: string /* JSON */): Promise<string /* path */>`,
   `cancel()`, and a progress event. Then:
   - Android: `MihrabCardVideoModule.kt` on `media3-transformer` and
     `media3-effect` 1.11.1, registered in `MihrabPackage.kt` in **both**
     places (the name → module lookup and the name → class map), with keep
     rules in `proguard-rules.pro` and a row in ARCHITECTURE.md §5.
   - Apple: `MihrabCardVideo.swift` + `.mm` on AVFoundation.
   - Both are listed for `__tests__/turboModulesAreTyped.test.ts`.
6. Save and share the MP4 (MediaStore `Movies/Mihrab`; Photos add-only).
7. Desktop/Web spike (two days at most): WebCodecs in the hidden window.
   The outcome is one of §8.4's three, recorded in the plan.
8. Story-safe bands checked against the platforms' published guidance,
   and the constants corrected.
   **Done 2026-12-16** (`STORY_SAFE` in `src/daily/constants.ts`,
   `cardMargins` in `CardView`): checked against Meta's Stories-ad
   guidance (about 14 % clear at the top, 20 % at the foot), Instagram's
   organic rule of thumb (the top and bottom 250 of 1920 px) and TikTok's
   In-Feed files (240 px at the top; a button column down one side, on the
   left in right-to-left layouts). The working values stand: 14 % top,
   20 % foot, 15 % both sides, for 9:16 stills and videos alike. 2:255 with
   its translation still fits. The fit sweep's 9:16 cases are re-run under
   the new margins (report tag `-story`).
9. Device targets (§8.5) on the three phones, and the Duo check.

### 12.11 What the run reports at the end of each phase

One short message: what shipped, what is behind the flag, test counts,
what it decided where the plan was silent, and what it needs from
Hassan. Nothing else.

### 12.12 What jest can prove, and what only a device can

Jest runs no layout and no rendering: `onLayout` never fires, text is
never measured, and nothing is drawn. So every check in this plan belongs
to one of two places, and a check must not be written in the wrong one
and then pass by proving nothing.

| Jest (pure logic, every push) | The device sweep (`src/dev/CardFitSweep.tsx`, each phase) |
|---|---|
| Lists: integrity, cycle, riwāyah mapping, `filesOf` agreement | Fit: every pick × language × format × riwāyah × edition fits, pages, or is marked |
| Readability arithmetic over the manifest's numbers | Word rectangles: no ink of the active word outside its padded rectangle, none of a neighbour inside it |
| Credits per toggle and per source; number isolation as strings | Direction: the same card under an English and an Arabic app has identical Arabic and translation rectangles |
| Direction as **props**: each block's `direction`, alignment, column side | The export is the same bytes with and without the Duo's bar, and across two runs (the fixed-seed grain) |
| Slider maths in LTR and RTL | Blur, gradient and grain are in the captured image |
| Manifest, licence gate, tiers, budgets, hashes | Capture counts and export times for video |
| Download store: resume and hash refusal, with a fake server | |
| Video timeline against recorded durations | |

- The sweep writes one JSON report per run. The run commits a summary
  (`docs/quran/daily-fit.md`), and a failing row blocks the phase.
- It runs on the iOS simulator (headless) and on the phone, and on the
  Pixel 2 where a phase names it. It is dev-only and is not in release
  builds.
- Wherever an earlier section says "a test checks" about rectangles,
  pixels or bytes, it means the sweep.

### 12.13 What this plan rests on, and how sure each part is

Checked against the code or the real data on 2026-12-15:

| Assumption | Checked how | Result |
|---|---|---|
| Tafsir groups can be read from the mirror | Downloaded Ibn Kathir 93 and 103 from `data-tafsir-…` | Same shape as upstream; identical consecutive texts are groups |
| Al-Mukhtasar exists for ten app languages | `tafsir.ts` and the ten releases | All in the app, 114 surahs each |
| `meaningSpan`, `riwayahAyahOf`, `filesOf` exist | `riwayahAudio.ts` on `main` | Yes; the ayah sheet already uses `meaningSpan` |
| The cycle code is not hadith-specific | `hadith/daily.ts` | Its functions take length and areas as arguments |
| Hadith exist in every app language | The 13 published packs | **False.** Fixed in §6 |
| The hadith caps leave enough | Same packs | 32 of 104 picks; 146 of the whole pool. Fixed in §6 |
| Every riwāyah has a reciter for video | `reciters.ts` | **False.** Ḥafṣ and Warsh only. Fixed in §8.2 |
| The audio's terms allow sharing | EveryAyah's site | **None stated.** D34 |
| New Android modules register in `MihrabPackage.kt` | The file | Yes, in two places |
| The app's direction is on the root view | `AppNavigationRoot.tsx` | Yes; `foreignText.ts` already handles mixed direction |
| The Photos add-only permission exists | `Info.plist` | Yes; only its wording changes |
| Exact-size capture by layout | `ShareMonthScreen` | It already sizes its export by layout |
| Mihrab Web cannot read a release | `PRIVACY_POLICY.md` | Stated there; Pages is used instead |
| WebKit refuses the web capture route | WebKit's bug tracker | An open bug; expected to fail in Safari |

Not yet proven, each with the step that proves it **before** anything
is built on top:

| Unknown | Proven by |
|---|---|
| view-shot captures blur, SVG gradients and the grain tile at exact size on all three phones | §12.6 step 0 |
| Word-by-word Arabic draws the same glyphs as one run, in every face | §12.6 step 0 |
| WebP loads from the bundle and from a file on every platform | §12.6 step 0 |
| Media3 can make the video as described, fast enough on the Pixel 2 | §12.10 step 1a |
| `AVAssetWriter` can do the same on the iPhone 13 | §12.10 step 1a |
| Enough good CC0 photos exist with no people: 24 per category | Phase B's gather. If a category falls short, it ships with what passed review (at least 4), and the tiers shrink to fit |
| Enough ayat pass the bar: about 120 | STOP 1. The cycle works at any length, so fewer picks is a shorter cycle, not a failure |
| The story-safe bands are right | §12.10 step 8 |
| Desktop and Web can encode MP4 | §12.10 step 7, time-boxed |

If a spike fails, the run stops that phase and reports. It does not
build around the failure on its own.
