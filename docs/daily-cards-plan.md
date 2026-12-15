# Daily cards — the ayah of the day, the hadith of the day, and a card to share

Status: **plan, nothing built.** Written 2026-12-15, revised the same day.

Written to be carried out phase by phase, including by an agent running
unattended: every decision has a default (§10), and every phase has its
files and its "done when" (§9). Where a run meets a choice this plan does
not settle, it does what fits the plan and earlier work, and reports it
at the end.

One feature in four parts. Each part ships on its own:

1. **A hand-picked ayah of the day.** An ayah, joined by the ayat that
   complete its meaning, with the joining taken from the tafsir the
   reader uses (§1).
2. **A background library**: licence-clean, with no people, sorted into
   categories paired with the ayat (§2).
3. **A card editor** for portrait and landscape, on every platform Mihrab
   runs on, with sliders that cannot make the text unreadable, and every
   source named on the card (§3–§5).
4. **The hadith of the day** on the same editor (§6).

A video mode like the reference screenshot is a separate, later phase (§8).

---

## 0. What exists today

| Piece | Where | State |
|---|---|---|
| Verse of the day | `src/quran/search.ts` `verseOfTheDayRef`, `useVerseOfTheDay.ts` | **Random over all 6,236 ayat** (date-seeded hash). It can open someone's day on a ruling or half a sentence. This is what gets replaced. |
| Hadith of the day | `src/hadith/daily.ts`, `daily-list.json`, `scripts/hadith/daily-list.js`, `daily-picks.json`, `docs/hadith/daily-review.md` | Rule-drawn candidates, then human picks; 104 picks in 9 areas; a date-seeded **cycle shuffle** that keeps two days running in different areas. `reviewed: false`. **The model to copy.** |
| Share cards | `src/quran/mushaf/ShareAyahModal.tsx`, `src/screens/hadith/ShareHadithModal.tsx` | A fixed dark card, `react-native-view-shot` → `react-native-share`. |
| Tafsir | `src/quran/tafsir.ts`, `textSources.ts` | ~25 editions from the Quran.com corpus and Tanzil, mirrored on Mihrab's GitHub. Short tafsir (Al-Mukhtasar) for ar, en, fr, es, id, bn, ru in the app. Upstream also has tr, zh and hi. **No short tafsir for de, sv or ur.** |
| Downloads | `src/config/mirrors.ts`, the download manager | GitHub Release assets first, the original host as backup. |
| Platforms | — | iOS, iPadOS, Android, Mac (Catalyst), Windows/Linux (Electron), Mihrab Web. Desktop and Web are developed together. |
| Libraries | `package.json` | view-shot, share, blob-util. No video, blur, Skia or slider library. |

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

---

## 2. Backgrounds — the library

### 2.1 What may be in a picture

- **Licence:** only **CC0 / public domain** (e.g. NASA, NOAA, US National
  Park Service, Wikimedia Commons files *individually* marked CC0 or PD),
  or **Mihrab's own** (photos you take yourself, or generated, §2.3).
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
1920×1080, cut at build time around its `focus` point, plus a **small
thumbnail** (~240 px) for the picker strip. The strip never decodes a
full-size image. Square and 4:5 cards take the centre of the nearer crop.
Sources must be big enough for both crops (the build rejects any that
are not).

### 2.3 The manifest

`scripts/backgrounds/sources.json` (hand-edited) → generated
`assets/backgrounds/manifest.json`:

```
{ id, category,
  crops: { portrait: {file, sha256, bytes}, landscape: {…}, thumb: {…} },
  source: { url, author, licence: "CC0-1.0" | "PD-USGov" | "Mihrab", backupUrl },
  lum: { portrait: number[8][8], landscape: number[8][8] },   // mean luminance per cell
  busy: { portrait: number[8][8], landscape: number[8][8] },  // local contrast per cell
  focus: [x, y],
  reviewed: bool }
```

`lum` and `busy` are what the readability rules in §5 work from, measured
at build time so the phone does no image analysis.

- **Contact sheet**: `docs/backgrounds/review.html` is generated, with
  every image, both crops, its source, its licence and its category on
  one page. `reviewed` is set from it.
- **A jest gate** fails on:
  - a licence outside the allowed set, or a missing source URL;
  - a hash mismatch, or a source too small for its crops;
  - a category with fewer than 4 images;
  - an area or `scene` that names a category that does not exist.
- Attribution for every image is listed in Settings → About, even where
  the licence does not require it.

### 2.4 Three kinds of background

1. **Generated** (0 bytes, offline everywhere): the Sky theme's moods
   (`skyMoods.ts`), soft gradients, quiet geometric patterns. These are
   always present and are the fallback.
2. **Bundled starter set**: 8 images, one per category. Budget: **≤ 3 MB**
   added to the app, checked by the jest gate.
3. **Category packs**, downloaded per category. They live on Mihrab's
   GitHub (Release assets, like the hadith packs), with the original
   host as backup where there is one. They are managed in the **existing
   download manager**: size shown before downloading, deletable, and
   counted in storage.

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

---

## 3. Every source named on the card

The card says where each part of it comes from, and **only the parts that
are showing**:

| Shown | Credit line (localised) |
|---|---|
| always | Surah name and number, ayah or range: **Al-ʿAṣr · 103:1–3** |
| Arabic (always) | the text's riwāyah and script where it is not Ḥafṣ Uthmani: "Warsh ʿan Nāfiʿ" (D9) |
| translation on | the translation's name and translator: "Translation: Saheeh International" |
| tafsir on | the edition and its author: "Tafsir: Al-Mukhtasar (Tafsir Center)". If its language is not the app's: "(English)" |
| hadith | collection and number, grade, translation source (§6) |
| always | a small Mihrab wordmark (D5) |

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

### 4.3 Text on the card

- **Arabic** always, in the app's Quran face, with the `drawableText`
  fallback. The unit's ayat run on with their ayah-end markers.
- **Translation** on/off, the reader's translation edition, for the unit.
- **Tafsir** on/off, the chosen edition (§1.3), for the **unit that
  edition gives** (§1.1).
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
  Undownloaded packs show the cloud icon, and downloading goes through the
  download manager.
- **Text tone:** a slider from white to black, through every grey (§5).
- **Dim:** a black veil, 0–85 %.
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
- The existing `ShareAyahModal` / `ShareHadithModal` become the editor's
  "Plain" background, so there is one share path.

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

Tests: for every manifest image × crop × format, and dim from 0 to 85 %
in steps, the chosen tone meets the thresholds, or rule 4 applies and
the shadow is on.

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
  **benefits** (the short points), which fit a card where the full
  explanation does not. The full explanation can be chosen, and goes onto
  extra pages under the same rules as §4.3.
- **Credits:** "Agreed upon: al-Bukhārī & Muslim", the grade, the
  number(s), and "Translation: HadeethEnc".
- The cycle code is shared (§1.6).

---

## 7. Platforms and export

| Platform | Capture | Share | Save |
|---|---|---|---|
| iOS, iPadOS | view-shot | share sheet | Photos, add-only (new `NSPhotoLibraryAddUsageDescription`) |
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
- **Privacy:** nothing leaves the device except through the reader's own
  share action. Opening the editor makes no network request unless a
  pack is downloaded.

---

## 8. Later: the video mode (the screenshot)

The screenshot is a recitation player: video backgrounds, the ayah synced
to the audio, and controls.

- The recitation part is largely there already (the Media3 player, the
  audio store and word timings), and §4.4 brings it into the editor.
- Moving backgrounds need a video player in the app, and video under
  §2.1's licence rules. CC0 video is far scarcer than CC0 photographs,
  and every clip is several MB.
- **Exporting** video is native encoding: AVFoundation on iOS and Mac,
  Media3 Transformer on Android (Apache-2.0, fine for F-Droid). **Not
  ffmpeg.** Desktop and Web would need their own path. This is the most
  expensive part of the whole feature.

Decide after Phase C is in people's hands (D8).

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
  (`verseOfTheDayRef`, `dailyAyahUnit`).
- `docs/quran/daily-review.md`.

**Done when:**
- The first pass is drafted and **you have picked** (the agent stops for
  this, D7).
- `verseOfTheDayRef` returns picks only.
- The units are right for every edition in the app.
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
- The licence gate and size budget pass.
- Every category has ≥ 4 images, reviewed from the contact sheet.
- Every area is paired.

### C — The editor (mobile and Mac)
**Files:** `src/daily/card/` (layout, fitting, readability, credits,
export), the editor screen, entry points (§4.5), settings memory,
locale keys.

**Done when:**
- §5's test matrix passes, and the credits test passes.
- Every pick × language × format fits, or pages, or is marked.
- Exports are checked on the Pixel 10 Pro, the Pixel 2 (blur speed) and
  the iPhone.

### D — Desktop and Web export
**Files:** an offscreen-window capture IPC in `desktop/electron/`, the
view-shot shim using it, and the web canvas renderer (after the spike).

**Done when:** desktop exports at full size; Web either matches the
desktop on the test units or offers text only.

### E — Category packs
**Files:** mirror Release assets, download-manager entries.

**Done when:** a pack downloads, shows its size, deletes, and works
offline afterwards.

### F — Hadith
**Done when:**
- The re-review is done (you decide).
- Pairing rows exist for the hadith areas.
- Benefits and explanation follow the fit and page rules.
- The hadith credits are tested.

### G — Video mode
Only if D8 says so.

---

## 10. Decisions — with the default a run takes

| # | Question | Default |
|---|---|---|
| D1 | Longest unit | 5 ayat |
| D2 | Tafsir for de / sv / ur | ur: its own Ibn Kathir as reference; de, sv: English Al-Mukhtasar, labelled; any downloaded edition selectable in every language |
| D3 | Animals in backgrounds | none |
| D5 | Mihrab wordmark on the card | always, small |
| D6 | Editor from the reader for any ayah | yes, without Recommended |
| D7 | Who signs off the lists | you; optionally a second reader with knowledge. Phase A **stops** for your picking |
| D8 | Video mode | after Phase C |
| D9 | Arabic text on the card | the reader's chosen muṣḥaf text and riwāyah, credited when not Ḥafṣ |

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
- No snapshot tests: every assertion is explicit, as everywhere in this repo.
