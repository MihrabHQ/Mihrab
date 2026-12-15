# Daily cards — the ayah of the day, the hadith of the day, and a card to share

Status: **plan, nothing built.** Written 2026-12-15.

One feature in three parts that each ship on their own:

1. **A hand-picked ayah of the day** to replace today's random one.
2. **A background library**: licence-clean, no people, sorted into categories
   that are paired with the ayah's categories.
3. **A card editor**: the ayah over a background, with text tone, dim and
   blur, translation and/or tafsir, exported as an image to share or save.

Then the same for **the hadith of the day**. A video mode like the
reference screenshot (recitation over moving backgrounds) is a later,
separate phase (§7), because it costs far more than the rest.

---

## 0. What exists today

| Piece | Where | State |
|---|---|---|
| Verse of the day | `src/quran/search.ts` `verseOfTheDayRef`, `useVerseOfTheDay.ts` | **Random over all 6,236 ayat** (date-seeded hash). This is the thing to replace: it can open someone's day on a ruling, a battle or half a sentence. |
| Hadith of the day | `src/hadith/daily.ts`, `daily-list.json`, `scripts/hadith/daily-list.js`, `daily-picks.json`, `docs/hadith/daily-review.md` | Rule-drawn candidates, then human picks; 104 picks in 9 areas; date-seeded **cycle shuffle** that keeps two days running in different areas. `reviewed: false`. **The model to copy for ayat.** |
| Ayah share card | `src/quran/mushaf/ShareAyahModal.tsx` | Fixed dark card, Arabic + translation, `react-native-view-shot` → `react-native-share`. |
| Hadith share card | `src/screens/hadith/ShareHadithModal.tsx` | Same pattern. |
| Short tafsir | `src/quran/tafsir.ts` | Al-Mukhtasar is wired for ar, en, fr, es, id, bn, ru. Upstream also has tr, zh, hi (and ~25 more). **None for de, sv, ur.** |
| Downloads host | `src/config/mirrors.ts` | GitHub Release assets of this repo; already used for tafsir and hadith packs. |
| Libraries | `package.json` | view-shot, share, blob-util. **No** video, blur, Skia or slider library. |

---

## 1. The ayah of the day — the list

### 1.1 What makes an ayah eligible

Judged **ayah by ayah, on the ayah itself** — not by topic. An ayah is in
only if all of these hold:

- **Complete on its own.** A reader with no tafsir gets the right meaning
  from the ayah alone. Out: ayat that continue a sentence, answer an
  earlier question, or say "they" without saying who.
- **Needs no other ayah to be understood correctly**, even where a full
  tafsir would explain it — a half-explained topic is how an ayah gets
  taken out of context.
- **Needs no occasion of revelation** (*sabab al-nuzūl*) to land right.
- **Wisdom or virtue to live by**: mercy, gratitude, patience, trust,
  honesty, justice, kindness to parents and neighbours, humility,
  remembrance, hope, reflection on creation.
- **Tasteful to someone who is not Muslim** reading it on a friend's story.
- **Out by kind, whatever the wording:** rulings (inheritance, divorce,
  punishments, fighting), polemic about named groups, threats addressed to
  specific people, ayat about the Prophet's household or specific events,
  the *muqaṭṭaʿāt*.
- **Fits a card**: a length cap (words in Arabic and in the longest
  translation), so nothing is ever cut mid-ayah.

**A unit can be 2–3 consecutive ayat** where they are one complete thought
and none stands alone (al-ʿAṣr, al-Ikhlāṣ, 2:286's closing duʿāʾ).
Decision D1.

### 1.2 How the list gets made (the hadith pipeline, again)

- `scripts/quran/daily-candidates.js`: the mechanical filter: length cap,
  ruled-out surah ranges, no *muqaṭṭaʿāt*. It narrows the 6,236 down to a few
  thousand candidates.
- **A first pass with reasons**: each candidate gets in/out plus a one-line
  reason against §1.1, and a proposed area (§1.3). I can draft this; it
  is a draft for a person, not a decision.
- `scripts/quran/daily-picks.json`: **the human decision**: the refs
  picked, each with its area. Only this file decides.
- `scripts/quran/daily-list.js` writes `src/quran/daily-list.json` and
  `docs/quran/daily-review.md` (every pick with Arabic, one translation,
  area, and the reason), like `docs/hadith/daily-review.md`.
- `reviewed: true` only after a sign-off. Suggest a second reader with
  knowledge (an imam or a student of knowledge) signs off the list before
  it ships; their review goes in the doc.

**Size:** ~365 picks, so a year passes without a repeat. Ship from ~200 if
the review takes time; the cycle works at any length.

### 1.3 Areas (the categories of ayat)

Draft. The final set comes out of the picking, not ahead of it.

| Area | e.g. |
|---|---|
| Mercy & forgiveness | 39:53, 7:156 |
| Gratitude | 14:7, 2:152 |
| Patience & hardship | 94:5–6, 2:153 |
| Trust in Allah | 65:3, 3:159 (end) |
| Character | 17:23–24, 49:11–12, 25:63 |
| Justice & honesty | 4:135, 16:90 |
| Signs in creation | 3:190, 55:19–20, 36:38–40 |
| Remembrance & prayer | 13:28, 2:186, 40:60 |
| Knowledge & reflection | 20:114, 96:1–5 |
| Hope & the hereafter (gentle) | 93:4–5, 2:201 |

### 1.4 Which day gets which

**Move the cycle machinery out of `hadith/daily.ts`** into
`src/daily/cycle.ts` (seeded Fisher–Yates per cycle, two days running in
different areas, last day of a cycle never the next one's first), and use it
for both. The same ayah for everyone on a given calendar day, with nothing stored, as now.
`verseOfTheDayRef` keeps its signature, so the Quran card, the notification and
`useVerseOfTheDay` change nothing.

**This part ships alone**, before any images.

---

## 2. Backgrounds — the library

### 2.1 What may be in a picture

- **Licence:** only **CC0 / public domain** (e.g. NASA, NOAA, US National
  Park Service, Wikimedia Commons files *individually* marked CC0 or PD),
  or **Mihrab's own** (photos you take yourself, or generated, §2.3).
  - **Not Unsplash**: its licence excludes compiling photos into a similar
    service, and an in-app gallery of backgrounds is close enough to that
    to be a risk.
  - **Not the Pexels Licence**: it forbids redistribution on other
    stock-photo or wallpaper platforms. Only Pexels files marked CC0 are
    allowed, each checked individually.
  - This also keeps the F-Droid build free of the NonFreeAssets
    anti-feature.
- **No people at all**: no faces, silhouettes, hands or crowds. No animals
  either (decision D3).
- **Nothing inappropriate**: no skin, no religious symbols of other faiths,
  no figurative statues, no alcohol, flags, logos or text, and no NASA
  insignia.
- **Calm and Mihrab-like** (design principles 1, 2 and 4): low detail
  where the text sits, and nothing that shouts.

### 2.2 Manifest, one entry per image

`assets/backgrounds/manifest.json` (generated) from
`scripts/backgrounds/sources.json` (hand-edited):

```
{ id, category, file, w, h, sha256, bytes,
  source: { url, author, licence: "CC0-1.0" | "PD-USGov" | "Mihrab" },
  luminance,          // measured: picks the default text tone
  focus: [x, y],      // where the crop keeps its centre
  reviewed: bool }
```

- A **jest gate** fails on any licence outside the allowed set, a missing
  source URL, a hash mismatch, a category with fewer than N images, or an
  ayah area with no paired category.
- Attribution is listed in Settings → About, even where the licence does
  not require it.

### 2.3 Three kinds of background

1. **Generated** (0 bytes, available offline everywhere): the Sky theme's
   moods (`skyMoods.ts`), soft gradients, quiet geometric patterns. These
   are the default and always present.
2. **Bundled starter set**: about 12 photos, one or two per category,
   ~1080×1920 WebP, ~2–3 MB in total.
3. **Category packs on the mirror** (GitHub Release assets, like the
   hadith packs), downloaded per category, with the cloud icon from the
   screenshot. ~8–15 photos each.

### 2.4 Categories and pairing

| Background category | Recommended for these areas |
|---|---|
| Night sky & stars | Signs in creation, Remembrance |
| Dawn & sunrise | Hope, Trust |
| Sea & water | Mercy, Signs |
| Rain & green | Mercy, Gratitude |
| Mountains & desert | Patience, Trust |
| Fields & light | Gratitude, Character |
| Space (NASA) | Signs, Knowledge |
| Calm textures | anything (the default fallback) |

The pairing lives in **one table** (`src/daily/pairing.ts`), with a test
that every area has at least one category. In the picker, the paired
categories come first, labelled **Recommended**. Every category is open to
choose; **custom photos are not allowed**.

---

## 3. The editor

A sheet in the spirit of the screenshot: the card fills the screen, with
the controls in a panel below it.

- **Background:** category tabs (Recommended first), then thumbnails.
  Undownloaded packs show the cloud icon.
- **Text tone:** one slider from white to black, through every grey. Its
  default comes from the image's `luminance`.
- **Dim:** the strength of a veil over the picture. Its colour is the
  opposite of the text tone, dark under light text and light under dark
  text, so either one stays readable (D4).
- **Blur:** 0 to max. Uses RN `Image` `blurRadius`, which works on both
  platforms and is captured by view-shot. If Android output is ugly at
  high radius, fall back to a pre-blurred copy for high values. Check on
  the Pixel first.
- **Text:** Arabic always. Translation on/off. Tafsir on/off
  (Al-Mukhtasar). Both may be on. Reference line always. Small Mihrab
  wordmark (D5).
- **Format:** story 9:16 and square 1:1.
- **Text fitting:** font sizes step down to fit. **Religious text is never
  cut.** If the tafsir cannot fit at the smallest size, the tafsir toggle
  is disabled for that ayah, with a line saying why. The build measures
  this per pick and per locale, so it is known in advance.
- **Export:** the same card component rendered at a fixed pixel size,
  captured by view-shot, then share sheet or save to Photos. iOS needs the
  add-only Photos permission string. Android 10+ needs no permission.
- Arabic uses the app's existing Quran face and the `drawableText` fallback.
  The layout is RTL-correct (`paddingStart/End`).
- The last choices (tone, dim, blur, toggles, format) are remembered. The
  background is chosen fresh each time, defaulting to Recommended.

**Tafsir by language:** ar, en, fr, es, id, bn, ru, tr, zh and hi have
Al-Mukhtasar. **de, sv and ur do not** (decision D2). Only the picks'
tafsir is shipped, built into a small per-locale JSON on the mirror, or
bundled (it is small), with attribution.

**Where it opens:** a "Make a card" button on the Today / Quran card's
ayah of the day, and from the ayah-of-the-day notification. From the
reader, for any ayah, is decision D6; there it would have no Recommended
row.

The existing `ShareAyahModal` stays as the quick text share, or becomes
the editor's "plain" background.

---

## 4. Hadith of the day

- **Re-review the 104 picks against §1.1's bar.** The list is
  `reviewed: false`, and several entries need context or would not read
  well to an outsider (e.g. the devil's three knots, the two cups of
  the Isrāʾ, the merits of named Companions). They come out.
- The hadith areas (HadeethEnc topic groups) get **a pairing row of their
  own** in `pairing.ts`.
- The editor gets a hadith mode: Arabic, the translation, and as the
  "tafsir" toggle, HadeethEnc's explanation, **only where it fits** (the
  same fit rule). The grade and source line are always shown
  ("Agreed upon — al-Bukhārī & Muslim").
- The cycle code is shared (§1.4).

---

## 5. Build order

| Phase | Ships | Depends on |
|---|---|---|
| **A** | Ayah list tooling, first-pass draft, your review, `cycle.ts` extracted, `verseOfTheDayRef` on the list | your picking time |
| **B** | Background manifest, licence gate, generated backgrounds, starter set | sourcing images |
| **C** | Editor (images), export, share/save, settings memory, all 13 locales | A, B |
| **D** | Mirror category packs + downloads UI | B, C |
| **E** | Hadith: re-review, pairing, editor mode | C |
| **F** | Video mode (§7), only if wanted | C |

A is the most valuable and the slowest part, because it is people's
judgement, not code. It can start now while B is sourced.

---

## 6. Tests

- List integrity: every ref is valid, no duplicates, every pick has an
  area, the length cap holds, `reviewed` is known.
- `cycle.ts`: the existing hadith tests move with it, and gain ayah cases.
- Pairing: every area is covered, and every category exists in the manifest.
- Licence gate (§2.2).
- Fit: every pick × locale × format either fits, or is marked "no tafsir".
- Editor: toggles, slider defaults from luminance, no custom-image path
  anywhere.

---

## 7. Later: the video mode (the screenshot)

The screenshot is a recitation player: video backgrounds, the ayah synced
to the audio, and controls. What it would take:

- A video player library, or native players on both platforms. The app has
  none today. `docs/media3-player-plan.md` covers Media3 on Android.
- Video sources under the same licence rules. Free CC0 video is much
  scarcer than CC0 photography, and every clip is several MB.
- **Exporting** video means native encoding: AVFoundation on iOS, and
  Media3 Transformer on Android (Apache-2.0, so fine for F-Droid). **Not
  ffmpeg.** This is the most expensive part of the whole plan.

Recommendation: decide after C is in people's hands.

---

## 8. Decisions needed

- **D1:** may a unit be 2–3 consecutive ayat? (Recommended: yes, capped
  at 3.)
- **D2:** with no short tafsir in de, sv and ur: hide the tafsir option
  there, or show the English Al-Mukhtasar with a label?
- **D3:** animals in backgrounds: none (recommended), or birds and
  wildlife allowed?
- **D4:** a veil whose colour follows the text tone (recommended), or a
  plain dim to black?
- **D5:** a small Mihrab wordmark on shared cards: yes, or optional?
- **D6:** the editor for any ayah from the reader, or only the ayah of the
  day?
- **D7:** who signs off the list besides you?
- **D8:** video mode: in scope now, or after C?
