# Recite: the app listens, and the words appear — implementation plan

Status (2026-12-10): done. Built as docs/quran-recite-build.md has it.

Recite an āyah aloud and the app follows: each word appears (or lights) as
it is said. For revising what is known and for memorising something new.
Asked for by the maintainer, 2026-12-05.

This plan is written for the agent that builds it. Read `AGENTS.md` and
`CLAUDE.md` first; nothing here overrides them. Keep a progress file,
`docs/quran-recite-progress.md`, one entry per task, in the shape
`docs/quran-word-study-progress.md` uses.

**Nothing in §5 onward is built until T0 passes.** T0 is a measurement on a
real phone. If no model passes it, the feature is not built, and the
progress file says why.

---

## 1. What the reader gets

**One button.** A microphone on an āyah. Tap it and recite. That is the
whole feature; everything else in this plan exists so that nothing more
has to be learned.

1. **Recite** (§5.1): from any āyah of the verse view. Words light as they
   are said; the page follows; it stops by itself.
2. **Recite from memory** (§5.2): the same button with the text hidden —
   in a Hifz review, or with one tap on the eye. Words appear as they are
   said.
3. **Memorise** (§5.3): for a new surah. The same listening, in a loop the
   app drives: hear it, say it reading, say it hidden, join it to the one
   before.

### 1.1 The rules that keep it simple

These decide every question in §5. When a later choice conflicts with one
of them, the rule wins.

- **No modes to choose, no settings to visit first.** Where the button is
  pressed decides what happens: on a plain āyah it follows along; in a
  Hifz review the text is already hidden; in Memorise the app leads.
- **One tap starts, and it stops by itself.** It starts at the āyah
  tapped. It ends on a second tap, at the end of the portion, or after a
  silence (§5.4). Nobody has to remember to turn a microphone off.
- **The first time asks once, in one sheet:** what it is, how big, that
  the voice never leaves the phone. One button downloads and then asks
  for the microphone. Never asked again.
- **Lenient by default.** A word the app is unsure of counts as said. A
  listener that wrongly stops a correct recitation is used once and never
  again; one that lets a slip through is still useful. (T0 measures both.)
- **Never blocks.** A word not heard never traps the reader: say it again,
  tap it, or keep going — the app catches up (§5.5).
- **Says what it heard, never that it is right.** The words are "heard" and
  "not heard". No score, no percentage, no red crosses, no sound. It does
  not judge tajwīd or vowels and says so once, in the first sheet.
- **Silent and private while it works.** No audio is written to disk, kept
  in memory beyond a few seconds, logged, or put in a crash report. The
  microphone is on only while the bar says so (§5.4).

## 2. What is known (2026-12-05), and what is not

### 2.1 Candidate engines

| Engine | Size | Terms | Notes |
|---|---|---|---|
| `Abdou/quran-asr-tiny` | 19 MB int8 ONNX | MIT, code and weights | Offline CTC, letters only; its own card gives ~18% word error, ~6% letter error, on phone recordings. **T0's engine** |
| NVIDIA `stt_ar_fastconformer_hybrid_large_pcd_v1.0` | ~115M params | CC-BY-4.0, commercial use allowed | General Arabic with vowels, EveryAyah in training; needs a NeMo → ONNX export. Fallback |
| `tarteel-ai/whisper-base-ar-quran` | ~74M params | Apache-2.0 | Whisper: costlier to run live. Second fallback |
| FastConformer (Tilawa's second engine, from `Cyberistic/offline-quran-validation`) | 88 MB | Tilawa says "MIT / NVIDIA CC-BY-4.0"; its source states **no licence** and no training data | **Out** until its author states a licence (T0) |
| Tilawa's Zipformer; Quran-Lab's models | — | NPL: non-commercial / no-profit | **Not usable** under AGPL-3.0 and F-Droid. Do not ship it, do not test with it |

Tilawa's package code (MIT) already matches a transcript to the Qur'an and
reports word-level progress and likely mistakes. Read it before writing
§4.3; reuse what fits, with credit.

T0's measurements are in `docs/quran-recite-progress.md`. **Not verified
by this plan, and T0's job:** every figure above is the projects' own. The exact licence text of each
weight file and of its training data must be read at the file, as §2.5 of
the word-study plan did for the corpus.

### 2.2 What the app already has (checked 2026-12-05)

- **Hifz** (`src/quran/hifz.ts`): portions marked `learning` or `known`,
  reviewed with a grade `again | fine | fluent`, scheduled over
  `HIFZ_INTERVALS`. `markRange(…, 'learning')` is how a new portion enters.
- **A review in the verse view** (`TranslationSurahScreen`, route param
  `hifzReview { id, from, to, practice? }`): āyahs are masked, a tap
  reveals one (`revealed`), each revealed āyah can be marked missed, and
  the review ends in a grade (`recite(id, grade)`). `hideMode` masks
  outside a review.
- **A finished drill is offered to Hifz** (`hifzDrill.ts`): a range played
  with repeats ends in "mark as memorised". Memorise (§5.3) ends the same
  way, through the same offer.
- **Word positions**: a word is `(surah, ayah, position)` with
  `MushafWord.position`, the number word audio, word timing and word study
  share (`audio/countedWords.ts`, `wordStudy/textWords.ts`). The aligner
  speaks in these positions.
- **The recited word can already be lit**: `activeWordStore` and the
  verse view's `litIndex`; `AyahWordBlocks` washes a word. Reuse the
  drawing; do not add a second highlight.
- **Pinned downloads and mirrors**: `pinnedDownload.ts`, `MIRROR_TAGS`,
  `QuranDownloadJob`, the Downloads screen. The model is one more job.
- **No microphone today.** No `RECORD_AUDIO` in any manifest, no
  `NSMicrophoneUsageDescription`, no audio-capture code, no ONNX runtime.
  All four are new, and each is a store and F-Droid question (§3).
- **Playback** is `react-native-track-player`; the app's own native code
  is called directly (ARCHITECTURE.md §5). Audio capture follows that
  rule: a small module of the app's own, not a library.

## 3. Constraints

- **On the device only.** No audio, transcript or result leaves the phone.
  No new network host: the model comes from the mirror, then its original.
- **F-Droid must keep building.** The runtime has to build from source or
  come from a repository F-Droid accepts. If it cannot, the feature ships
  in no flavor until it can — not in Play alone (T0 decides, and
  `scripts/fdroid-check.sh` must stay green).
- **Hosted on Mihrab's GitHub first**, the original second, through the
  download manager, pinned by size and SHA-256. A new mirror tag
  (`data-recite-v1`), created `--latest=false`.
- **Ḥafṣ, page-font muṣḥaf, to begin with.** The models are trained on
  Ḥafṣ (one also on Warsh). Under another riwayah the button is not drawn.
- **Phones and iPad first.** Not Mac Catalyst, Windows, Linux or the web
  in this plan (§8).
- **13 locales in parity; RTL by Start/End; palette colours only.**

## 4. How it works

### 4.1 Capture (new native module, both platforms)

`RecitationMic`: `start()` → 16 kHz mono PCM in ~100 ms chunks over JSI
(no base64 bridge), `stop()`, and a level meter for the bar. Android
`AudioRecord` with `VOICE_RECOGNITION` source; iOS `AVAudioEngine` with the
`.record` category (`.playAndRecord` only inside Memorise, §5.3).
Nothing is written to a file. Add it to ARCHITECTURE.md §5, `packageList`
and the proguard rules.

### 4.2 Recognition

No sherpa-onnx: the model card's Kaldi filterbank (80 bins; a few dozen
lines), `onnxruntime`, and greedy CTC. T0 checked that this gives
sherpa-onnx's letters (84 of 89 āyahs exactly, the rest within a letter or
two); T3 matches it exactly against test vectors.


The engine T0 picks, behind one interface so it can be replaced:

```ts
interface RecitationEngine {
  load(): Promise<void>;            // model from <Documents>/quran/recite/
  feed(pcm: Float32Array): void;    // any chunk size
  onHeard(cb: (letters: string, final: boolean) => void): void;
  reset(): void; unload(): void;
}
```

Loaded on the first tap of a session and unloaded when the session ends
or the app goes to the background: an 88 MB model is not held for a
reader who is only reading. Inference never runs on the JS or UI thread.

### 4.3 Following (pure TypeScript, `src/quran/recite/follow.ts`)

The app always knows what should be said next, so this is **alignment,
not open recognition**: the heard letters are matched against the letters
of the expected words. That is what makes a small model enough, and what
keeps other speech from being shown as Qur'an.

- **Expected text**: the bundled Uthmani text cut into counted words
  (`textWords`), each reduced to the letters a model writes: marks and
  small signs dropped, hamza forms folded, alif khanjariyya written as
  alif, and so on. The table is built against the chosen model's own
  output alphabet and **tested over all 6,236 āyahs**: every word reduces
  to something non-empty, and a perfect transcript aligns to every word.
- **Window**: the next ~12 expected words from the cursor, and 3 behind
  it (§6.2: going back to repair a word).
- **A word is heard** when its letters align within a tolerance scaled to
  its length. Two short words merged by the model (idghām, a breathless
  join) are accepted as both.
- **Rules found in T0** (`docs/quran-recite-progress.md`), each needed:
  the alignment is anchored at the cursor (words behind it may be absent
  for free, skipping words ahead of it costs); a word moves the cursor only
  when matched in two hops in a row (the model completes a word cut by the
  window's end with what usually follows); full letters are compared, not
  the skeleton (او would be a lone و); a jump over unheard words needs two
  heard words in a row after them; a repair needs 80 % of the word's letters
  and the word after it; the istiʿādhah and basmalah are optional words
  before the first, and saying them counts as having begun.
- **The expected words are scored, not a transcript compared** (T0, second
  round; `tools/recite-t0/forced.py`). The model's letter probabilities for
  the window are kept, and the expected words are laid along them by a
  Viterbi pass. Before each word sits a filler that takes audio which is
  not the expected words (a hesitation, another word, what came before the
  window) at a fixed cost per frame, and chains to the next filler: a word
  not said. A letter is present when the model gives it 10 % at one of its
  frames — its second choice counts — and 50 % in a word of one or two
  letters. A word is heard at 60 % of its letters, in two hops running, as
  before. This is what hears a fast or slurred word the model would have
  written wrongly, and it is also what stopped the false hears: an unsaid
  word goes to the filler instead of borrowing a neighbour's letters.
  When most of the recent speech went to fillers, the reciter is somewhere
  else and the search below starts at once.
- **A guessed ending is not a jump** (T0, learners' recordings). The model
  finishes a familiar phrase before it is said and writes it at the end of
  the window: "ولا الضالين" for five hops while a learner was still on "غير
  المغضوب", which took the cursor past two words never heard. What is real
  moves back from the window's end; what is guessed stays there. A run may
  carry the cursor over unheard words only when it began 0.8 s before the
  window's end. The last word's own time is not usable: the model often
  writes a recitation's final letters at the end of whatever it is given.
- **The optional opening gives way to the portion.** When the portion
  itself begins inside the basmalah or the istiʿādhah (al-Fātiḥah 1 and 3),
  those words are expected, not optional: as optional they were taken for
  free and the āyah was never heard.
- **Lost and found** (T0, the maintainer's own recitation): with nothing
  at the cursor for 2.4 s of speech, the window is searched over the whole
  portion, and the cursor moves to a run of three clearly heard words
  (80 % of their letters, ten letters between them) found in two hops
  running — ahead of the cursor, or more than eight words behind it. The
  words passed over are `skipped`. Without it a reciter who drops three
  āyahs is never followed again.
- **Output**: events `heard(position)`, `skipped(position)` (the cursor
  passed it), `stuck` (speech, but nothing aligning for a few seconds),
  `ayahDone`, `portionDone`.
- **Bounded**: the cursor never leaves the portion. A similar āyah
  elsewhere in the Qur'an cannot pull it away (§6.2).

### 4.4 The session (`src/quran/recite/session.ts`)

One state machine, one at a time app-wide:
`idle → preparing → listening ⇄ paused → done`. It owns the microphone,
the engine, the cursor and the timers of §5.4, and publishes a snapshot
the screens subscribe to (as `activeWordStore` does). Leaving the screen,
the app going to the background, a call, or playback starting ends it.

## 5. The interface

### 5.1 Recite (reading along)

- **Where**: the verse view's āyah card gets a small microphone beside
  its existing controls, and the āyah sheet a "Recite from here" row.
  Drawn only on Ḥafṣ (§3), never in the browser.
- **On tap**: the recite bar rises from the bottom (where the mini-player
  sits; they never show together). It holds: a level dot that moves with
  the voice, the words "Listening", the eye (hide/show the text), and
  Stop. Nothing else.
- **While reciting**: each heard word takes the accent wash the recited
  word already uses; the list scrolls to keep the current āyah a third
  from the top; at the end of an āyah it moves to the next without a tap.
- **It ends** at the surah's end, or as §5.4 says. The bar then shows one
  line for four seconds — "Heard 3 āyahs" — and goes.
- The screen stays awake while listening (the keep-awake the Library
  already uses).

### 5.2 Recite from memory

The same session with the Arabic masked.

- **In a Hifz review** the text is masked already. The review header gets
  the microphone; tapping it starts at the portion's first unrevealed
  āyah. A heard word is drawn in place; an āyah fully heard is `revealed`
  exactly as a tap reveals it today, so everything after — the count, the
  missed marks, the grade — is the code that exists.
- **Outside a review**, the eye on the bar masks the text from the cursor
  on (it sets nothing permanent: `hideMode` is not changed).
- **A skipped word** is drawn in the muted colour with a dotted underline
  once the cursor has passed it; an āyah with one is marked missed, as
  the hand-mark does today. Tapping the word shows it.
- **Stuck** (§5.4): after four seconds with nothing aligning, a "Hint"
  button appears on the bar. One tap shows the next word, muted, and
  counts that āyah as missed. A second tap shows the rest of the āyah.
- **At the end of a review** the grade sheet opens as it does today, with
  one grade already chosen from what was heard — every āyah clean and no
  hint: Fluent; hints or skipped words in under a fifth of the āyahs:
  Fine; otherwise Again. The reader confirms or changes it with one tap.
  **The app never records a grade by itself.**

### 5.3 Memorise (a new portion)

- **Where**: a "Memorise" button on the Hifz page beside the portions,
  and "Memorise from here" in the āyah sheet. It asks one thing — from
  which āyah to which (default: the surah, or the next ten āyahs of a
  long one) — and begins.
- **The loop, per āyah, driven by the app** — one line on the bar says
  the step, and the reader only recites:
  1. **Listen**: the chosen reciter reads it once (skippable; off with
     one switch on the bar, remembered).
  2. **Read it**: text shown; recite; words light.
  3. **From memory**: text hidden; recite; words appear.
  4. **Join**: from the second āyah on — hidden, from the start of the
     current group of up to five āyahs to here.
- **Moving on is automatic** when a step is heard clean. A step with a
  skipped word or a hint repeats once; after that the bar offers
  "Again" and "Move on" and waits. The reader may always tap either.
- **The microphone is closed while the reciter plays** (§6.3).
- **Stopping** keeps the place for the day (in memory, plus the route's
  params so it survives a reclaimed process). **Finishing** — or stopping
  with at least one āyah joined — raises the existing drill offer: "Mark
  1–10 as being memorised", which calls `markRange(…, 'learning')`.
  Nothing is marked without that tap.

### 5.4 When the microphone is on, and when it stops

- The bar is the microphone: bar up and "Listening" means on; anything
  else means off. Android shows its own indicator; the bar must never
  disagree with it.
- **Silence**: 8 s without speech → "Paused — tap to go on" (microphone
  off). 60 s paused → the session ends.
- **Always ends on**: Stop; leaving the screen; the app to the
  background or the screen locking; a call or another app taking the
  microphone; playback starting anywhere in the app; the portion's end.
- **A session is at most 30 minutes** without a tap; then it pauses.

### 5.5 The first time

One sheet in the app's own style, when the button is first tapped without
the model: what it does in one sentence; "About N MB, kept on this phone";
"Your voice never leaves this phone, and nothing is recorded"; "It hears
words — it does not check tajwīd or vowels, and is no substitute for a
teacher". Buttons: Download / Not now. After the download (progress in
the sheet, and in the download strip if dismissed) the system's
microphone prompt appears, then listening begins — the reader's first tap
is honoured without a second one.

Settings › Quran gets nothing new except what already appears by rule:
the model in Settings › Downloads (size, Delete), and the credit in
Attributions.

## 6. Edge cases

Each has a decided behaviour. A test or a device check covers each; the
progress file says which.

### 6.1 Permission, device and system

| Case | Behaviour |
|---|---|
| Microphone refused | The bar says "Mihrab needs the microphone to listen" with Open Settings. Not asked again by the app. The button stays |
| Refused permanently / restricted by a parent or MDM | The same line; no system prompt is attempted |
| GrapheneOS, microphone toggled off system-wide | Audio arrives as silence: treated as silence (§5.4), plus, after the first pause, "No sound is reaching Mihrab — check the microphone switch" |
| A call arrives, an alarm fires, Mihrab's own adhan plays | Session ends at once; nothing resumes by itself |
| Another app holds the microphone | "The microphone is in use" and no session |
| Bluetooth headset | Use it if the system routes to it; if the first second is silent, fall back to the phone's microphone. Never switch the user's music route to call quality in §5.1/§5.2 |
| App to background, screen locked, split-screen loses focus | Ends. There is no background listening, and no foreground service for it |
| Rotation, foldable unfolding, font-scale change | The session survives; the bar re-lays out |
| Low storage | The existing space check before the download |
| Download interrupted, wrong hash | As every pinned download: resumed, refused, offered again |
| Model fails to load (memory, corrupt file) | "Could not start listening" with Try again; a second failure offers to download it again. Never a crash: the load is wrapped and reported through `quiet()` |
| Slow phone | T0 sets a floor. Below it the engine runs per pause instead of live: words appear a moment after each breath. Below a second floor the feature is not offered on that device, and the button is not drawn |
| Heat / battery saver | No special case beyond the 30-minute limit; T0 records the drain |
| Process reclaimed mid-Memorise | The route's params restore the range and the āyah; the step restarts |

### 6.2 What people actually do when they recite

| Case | Behaviour |
|---|---|
| Istiʿādhah and basmalah before starting | Heard and ignored: both are in the aligner's "may precede" list. At-Tawbah has no basmalah and none is expected |
| A surah's own first-āyah basmalah (al-Fātiḥah 1) | It is the āyah: expected |
| Stopping mid-āyah for breath and going back a few words | The cursor may step back up to 3 words (§4.3); repeated words stay heard |
| Repeating an āyah to fix it | Going back to the āyah's first word within its own āyah is followed; the earlier skip marks on it are cleared if it is now clean |
| Jumping ahead (skipping an āyah or several) | Within the window (~12 words) it is followed at once. Further than that, the follower finds the place again within the portion after about 3 s (§4.3, lost and found) and marks everything passed over as skipped — the mistake a half-known surah most often has, shown rather than hidden. Only when nothing in the portion matches is it "stuck" → Hint |
| A similar āyah elsewhere (mutashābihāt) | The cursor cannot leave the portion; the wrong continuation simply does not align, and the reader gets a Hint. Never a jump to another surah |
| The disjoined letters (الٓمٓ, حمٓ, كٓهيعٓصٓ …) | Said as letter names. A fixed table of the 14 openings maps each to what the model writes; T4 tests all 29 surahs |
| One-word and very short āyahs (55:1, 55:64, 89:1 …) | Too little to align strictly: accepted on any speech of plausible length that does not align better to the next āyah |
| Very long āyahs (2:282, 128 words) | The window slides; nothing is held for the whole āyah |
| Words that differ only in vowels | Not detected, by design (§1.1). Never claimed |
| Waqf and ibtidāʾ choices, sakt, a pause on any word | Timing is never judged; only order |
| Sajdah āyahs | Nothing special |
| Talking, a child, a television, someone else reciting | Does not align → nothing lights. After 4 s: "stuck". Speech is never shown as text |
| Whispering, a quiet room at night | T0 measures a whisper. If the level is too low to try, the bar says "A little louder" once |
| Reciting quickly (ḥadr) or slowly (taḥqīq) | Both are in T0's recordings; the tolerance is on letters, not time |
| A woman's, a child's, an elderly voice; a non-Arab accent | In T0's recordings as far as the maintainer can arrange; what was not tested is written in "Not verified" and in the first sheet's wording if it matters |
| The reader recites another riwayah on a Ḥafṣ page | Words that differ will not be heard. Not handled; said in the plan, not on screen |

### 6.3 Inside the app

| Case | Behaviour |
|---|---|
| Recitation is playing | Starting a session stops playback; starting playback ends the session. They never overlap, so the app never listens to itself |
| Memorise's Listen step | Microphone closed during playback and for 300 ms after |
| The word reader (hold a word to hear it) | Disabled while a session is listening |
| Word-by-word blocks are on | The heard word is washed in the blocks; masked text shows blocks without captions (a meaning under a hidden word is a prompt — word-study plan §7) |
| Tajwīd colours on | Unchanged; the wash sits behind the coloured glyphs as it does for the recited word |
| A Hifz review of another riwayah's own text (`ownText`) | No microphone |
| "Pages in Arabic" on; Arabic or Urdu app | The bar mirrors; all its strings exist in 13 languages |
| VoiceOver / TalkBack | Screen-reader speech would be heard by the microphone: while listening, announcements are limited to one at the end of each āyah ("heard" / "N words not heard"), and haptics mark a heard āyah. The bar's controls are labelled |
| Reduce Motion | No scrolling animation; the list jumps |
| Largest text size | The bar wraps to two lines; device check |
| Khatmah, the reading marker, streaks, the Log | Untouched. Reciting is not logged anywhere except through the Hifz grade the reader confirms |
| Sync and backup | Nothing new is stored, so nothing new is synced |
| The reader deletes the model mid-session | The session ends; the button asks for the download again |
| A newer model later | A new mirror tag and a new pinned entry; the old files are deleted after the new ones verify |

### 6.4 Privacy, stores and wording

- **Stored**: nothing about a session. No audio, no transcript, no counts.
  The only lasting effects are the ones the reader taps (a grade, a mark).
- **Crash reports** (`crash/`): the "last things that happened" list may
  say "recite session started/ended", never what was heard.
- **PRIVACY_POLICY.md** (English and Swedish), the site and the store
  paragraph: the microphone, used only while the bar is up, processed on
  the device, nothing recorded or sent; the model's download and hosts.
- **Android**: `RECORD_AUDIO` in the main manifest, asked at first use.
  No foreground-service type, no `FOREGROUND_SERVICE_MICROPHONE`.
  Play's Data safety form: audio is *not collected* (it never leaves the
  device) — update the form with the first release that has it.
- **iOS**: `NSMicrophoneUsageDescription` in all 13 languages
  (`InfoPlist.strings`), and `PrivacyInfo.xcprivacy` reviewed.
- **F-Droid**: no anti-feature should apply; confirm in T0.
- **Words on screen**: "heard" / "not heard", "Hint", "Listening". Never
  "correct", "wrong", "mistake", "score", "accuracy", "AI". The feature is
  an aid to revision, described as that.
- **Attribution**: the model, its authors and licence in Attributions and
  under the first sheet; a `NOTICE` beside the files on the mirror.

## 7. Tasks, in order

Each ends with `npm run preflight` green, a `CHANGELOG.md` line when the
reader can see it, and a progress entry. Stop after any task from T6 on
and the app is whole.

- **T0 — Measure, on the maintainer's phone and one slower phone.** A
  test build with both usable engines of §2.1 and a bare screen. The
  maintainer recites: a surah he knows well, a page he half knows, a
  passage read from the page, one whispered, one fast, one with
  deliberate natural stops and restarts. (No deliberate mistakes are
  asked for; skipped words are simulated afterwards by aligning against a
  text with words removed.) Recordings stay on the phone and are deleted
  at the end. Record per engine: share of words heard on a clean
  recitation; share of removed words wrongly heard; delay from word to
  light; speed against real time; memory; battery over ten minutes; load
  time. Also: does the runtime build for F-Droid; the weights' and
  training data's terms, read at the file.
  **Gate** (the maintainer may move it): clean words heard ≥ 97%; removed
  words wrongly heard ≤ 25%; delay ≤ 1.5 s; faster than real time on the
  slower phone; F-Droid builds. No engine passing → stop here.
- **T1 — Mirror and download.** `data-recite-v1`, pins in
  `reciteSource.ts`, the `recite` job through the manager, Downloads row,
  delete. Tests as `wordStudyStore`'s.
- **T2 — `RecitationMic`.** Both platforms, the permission flow, the
  interruptions of §6.1. Tests for the JS wrapper; device checks for the
  rest.
- **T3 — The engine** behind §4.2's interface, off the JS thread, with
  the slow-phone fallback.
- **T4 — The follower** (§4.3): the letter table, the aligner, the
  openings table, the short-āyah rule. Tests over all 6,236 āyahs and
  over transcripts kept from T0 (text only, no audio).
- **T5 — The session** (§4.4, §5.4): the state machine, its timers and
  every way it ends, tested with a fake engine and clock.
- **T6 — Recite in the verse view** (§5.1), the bar, the first-time sheet
  (§5.5), privacy and attribution (§6.4), the strings in English and
  Arabic. *First task a reader can use.*
- **T7 — From memory, and the Hifz review** (§5.2).
- **T8 — Memorise** (§5.3).
- **T9 — The eleven other languages, accessibility, the largest text
  size.**
- **T10 — Device checks**: Android emulator and phone, iPhone simulator
  and a real iPhone (the simulator's microphone is the Mac's), in English,
  Arabic and Urdu: every row of §6.1–§6.3 that a test does not cover.

## 8. For the maintainer to decide

1. **T0's gate numbers**, once the first measurements exist.
2. **The runtime's size.** The stock `onnxruntime-android` adds ~13 MB to
   the download and ~35 MB installed per phone (arm64), for everyone; ~25 MB
   on the GitHub APK with both ABIs. A runtime with only this model's
   operators is a few MB but is built from source, in F-Droid's build too.
   Accept the size, build the small runtime (and its F-Droid cost), or wait.
3. **Whether the text is hidden by default outside a review.** The plan:
   shown; the eye hides it.
4. **Whether Memorise's Listen step is on by default.** The plan: on.
5. **Whether a slower, per-pause mode is acceptable** on old phones, or
   the feature should simply not be offered there.
6. **The muṣḥaf page** (as well as the verse view): later, once the verse
   view has been lived with. The page would need a word wash on the page
   itself, which the word-study plan chose not to add.
7. **Warsh and the other riwāyāt, the IndoPak muṣḥaf, the Mac and the
   desktop apps**: after the first release of it, each by its own
   measurement.
8. **Voice search** ("recite a phrase, find the āyah"): the same engine
   could do it. Not in this plan.
