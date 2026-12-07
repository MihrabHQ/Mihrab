# Recite, with our own model: what it is for, and how it goes into the app

Asked for by the maintainer on 2026-12-07: "use the latest model we have
and add it to the app; plan how this can be utilized inside the app in
the best ways possible."

This document sits **on top of** `docs/quran-recite-plan.md` (the first
plan, 2026-12-05). That plan's §4 (capture, recognition, following, the
session), §5 (the three interfaces) and §6 (every edge case) stand as
written and are not repeated. This one changes four things and adds one:

1. the engine is **Mihrab's own model** now (§1), not a published one;
2. the follower is the one T0 arrived at — the expected words **scored
   against the model's probabilities** — so the engine's interface changes
   (§3);
3. the order of work puts **the Hifz review by ear** first among what a
   reader can use, because the review it plugs into was rebuilt on
   2026-12-06 and is where the feature pays most (§4, §6);
4. the feature stays **behind a switch and on a branch** until its device
   checks are done, so `main` can be released at any time (§5);
5. new: **everything else the model can be used for** (§4), each with a
   decision — build, measure first, or never.

Progress goes in `docs/quran-recite-progress.md`, as before.

---

## 1. The model

### 1.1 What it is

A Conformer-CTC (6 layers, width 320; 19 MB as int8 ONNX; letters only),
fine-tuned from `Abdou/quran-asr-tiny` (MIT, code and weights) on the
maintainer's server (`tools/recite-train`), on phone recordings as well as
studio recitation, with windows cut mid-word so that it behaves on the
5-second windows the follower feeds it. Training is still running
(170,490 steps, due about 10 December); snapshots are tested every ten
hours on three fair tests (studio; the maintainer's own four recordings,
never trained on; RetaSy's held-out learners).

### 1.2 Which file ships

**The newest snapshot that passes the rule below**, replaced when a later
one passes it. On 2026-12-07 that is decided by the table in the progress
file (step 15,000 passes; step 25,301 is being tested as this is written).

**The rule for a model to ship, and for one to replace another:**

| Test | Must be |
|---|---|
| Studio, words heard | ≥ 99.5 % and ≥ the model it replaces |
| Studio, an unsaid word heard | 0 of 32 |
| Studio, stops on clean audio | 0 |
| Maintainer's recordings, words heard | ≥ the model it replaces, each recording within 1 point |
| Maintainer's fast surah | ≥ 97 % |
| Delay, median, both | ≤ the model it replaces + 0.05 s |
| RetaSy held-out, correct clips | ≥ 99.0 % |
| RetaSy held-out, "not Qur'an" heard | ≤ 13 % |
| int8 against fp32 on the export's parity clips | identical letters |

A model that fails one line does not ship, however good the rest.

### 1.3 Identity, hosting, replacement

- **A manifest beside the weights**, `recite-model.json`: `id`
  (`mihrab-recite`), `version` (1, 2 …), `step`, `sha256` and size of
  `model.int8.onnx` and `tokens.txt`, `follower` (the version of the
  follower's constants it was measured with: window 5 s, hop 0.4 s,
  threshold 0.6, δ 1.0, skip −4, τ 0.1 / 0.5, edge 0.8 s), and the three
  test results. The app refuses a model whose `follower` it does not know.
- **Mirror**: release tag `data-recite-v1` on Mihrab's GitHub, created
  `--latest=false`; there is no "original" host for our own model, so the
  mirror is the only source and the pins are the protection. A second
  model is `data-recite-v2`: the app downloads the new one, verifies it,
  and only then deletes the old.
- **Not bundled.** 19 MB in every APK and IPA for a feature most readers
  will not use is the wrong trade; it downloads on first use (first plan
  §5.5), as word study does.
- **When a new version is out**, a reader who has the old one gets it
  silently on Wi-Fi the next time Recite is opened (the bar works with
  the old one meanwhile); never mid-session.

### 1.4 Credit and terms

- **Attributions** and a `NOTICE` on the mirror: "Mihrab's recitation
  model, fine-tuned from *quran-asr-tiny* by Abdou (MIT). Trained with
  recordings from Tarteel's *tlog* (CC-BY-4.0) and RetaSy's *Quranic
  audio dataset*, and recitations from EveryAyah." The training data is
  not distributed, by us or in the model.
- **The weights' own licence** is the maintainer's to choose (§7, D1).
  The app is AGPL-3.0 and F-Droid needs the weights to be free to
  redistribute: MIT (as the model it came from) is the default here.
- **Not verified:** RetaSy's licence text and EveryAyah's terms as read
  at the source for *training* use. The maintainer has said the training
  set is private and the model is ours; the credit above is given
  regardless. If the weights are ever published outside the app, read
  both first.

---

## 2. What it can and cannot do — the facts every use below rests on

From T0 and the fair tests (figures in the progress file):

| It can | How well |
|---|---|
| Follow a known text word by word | 96–100 % of words at an ordinary pace; a word lights 0.3–0.7 s after it is said |
| Tell a word that was skipped | 0 of 32 unsaid words heard on studio audio |
| Find the place again after a jump inside the portion | Within about 3 s |
| Ignore talk that is not the expected text | About 12 % of words in non-Qur'an clips still "heard" — so a single lit word proves little; a run of them does |
| Run on a phone | 0.06–0.08 s of work per 0.4 s hop on the Pixel 10 Pro's big cores; 150 MB of memory |

| It cannot | So |
|---|---|
| Hear vowels (ḥarakāt) or tajwīd | Never claimed, never shown as checked (first plan §1.1) |
| Tell مَلِكِ from مَالِكِ, or any two words with the same letters | A wrong word with the right letters is "heard" |
| Follow live on small cores | Per-pause mode there (first plan §6.1); decided per device by a 2-second benchmark at first use (§3.4) |
| Be trusted on whispering, a child under ten, heavy ḥadr | Not measured, or measured weak: said in "Not verified", and the first-time sheet says "at an ordinary pace and voice" |
| Recognise free speech | It writes letters; it is only useful against text we expect, or a text we search (§4.4) |

Two consequences are rules for everything in §4:

- **R1. The model proposes; the reader disposes.** Nothing it hears
  changes the record — a grade, a mark, a khatmah, the reading place —
  without a tap. It may *suggest* (the grade sheet already does).
- **R2. "Not heard" is the strongest thing it may say.** Never "wrong",
  never a score. An āyah with a word not heard is one to look at again.

---

## 3. What changes in how it works

First plan §4 stands, with these corrections from T0.

### 3.1 The engine gives probabilities, not letters

```ts
interface RecitationEngine {
  load(): Promise<{ frameSeconds: number; tokens: string[] }>;
  /** 16 kHz mono; any chunk size. */
  feed(pcm: Float32Array): void;
  /**
   * Every hop (0.4 s): the last 5 s as log-probabilities, frames × tokens,
   * as one Float32Array, with the time of its first frame.
   */
  onWindow(cb: (logp: Float32Array, frames: number, startSeconds: number) => void): void;
  reset(): void;
  unload(): void;
}
```

Feature extraction (Kaldi fbank, 80 bins), the ONNX session and the
5-second ring buffer are **native** (Kotlin / Swift, one small C++ file
shared for the fbank so both platforms compute the same numbers); the
window crosses to JS once per hop as a single buffer over JSI. A noise
tail of 1 s is appended natively, as T0 found necessary.

### 3.2 The follower is `forced.py`, in TypeScript

`src/quran/recite/follow.ts` is a port of `tools/recite-t0/forced.py` and
`stream_sim.py`'s state: Viterbi over expected words and fillers; the
two-hop rule; lost-and-found; the edge rule; the optional opening. **The
Python is the reference.** `tools/recite-t0/export_vectors.py` (new)
writes, for a dozen recordings' worth of windows, the log-probabilities
and the follower's state after each hop to a fixture; the TypeScript must
reproduce every state exactly. The fixtures hold probabilities, not
audio, and none from the maintainer's recordings.

Cost: a window is ~125 frames × ~15 words × ~6 letters — a few
thousand cells per hop. On the JS thread unless T4 measures more than
8 ms a hop on the slow phone; then it moves to a worklet, same code.

### 3.3 The letter table

One table, `src/quran/recite/letters.ts`, from the Uthmani text to the
model's 31 tokens (`tokens.txt`), **generated from the training code's
own normaliser** (the upstream `quran-asr` text module the labels were
made with, on the server in `~/recite-train/upstream`) and checked
against its output over all 6,236 āyahs in a test (the expected
spellings are exported once to a fixture): the app and the model must
agree on what every word is spelled as, or words go unheard for no
reason anyone can see.

### 3.4 Live, or per pause — decided by the phone

At the first session on a device: run the model on 2 s of silence, three
times. Under 0.25 s each → live. Under 1.0 s → per pause (the window is
scored when the voice stops for 0.5 s; words appear after each breath).
Slower → the button is not drawn on this device, and the first-time
sheet is never shown. The answer is kept on the device (a `STAYS` key).

### 3.5 Runtime

`onnxruntime-android` 1.32.0 (MIT, Maven Central) and `onnxruntime-objc`
on iOS: stock, for the first release (§7, D2). ~13 MB more to download
on Android for everyone. One session, two threads, big cores preferred.

---

## 4. Three places, one microphone

**Scope (the maintainer, 2026-12-07): the Qur'an only.** Listening exists
in three places — the muṣḥaf, the āyah-by-āyah view, and Hifz — and
nowhere else in the app. Not the adhkār, not the tasbīḥ, not the hadith,
not prayer.

| Place | What listening does there | Section |
|---|---|---|
| **The muṣḥaf** | Follows the recitation on the page: the line being recited is tinted, the page turns itself, the reading place and the khatmah follow the voice. From memory on the page, words appearing where they stand, if the spike of §4.5 shows the page can hide them | §4.5 |
| **Āyah by āyah** | Words light as they are said; with the text hidden they appear as they are said. Where a new portion is memorised | §4.2, §4.3 |
| **Hifz** | The day's revision checked by ear, a run at a time; "Test me"; the similar āyah named | §4.1, §4.4 |
| *(the Qur'an tab's search)* | Recite a few words, find the āyah — the one use outside the three, because it leads into them | §4.6 |

One microphone, one bar, one set of rules (§4.12) in all three: a reader
who has used it in one place has nothing to learn in the next.

The sections below keep their numbers; the order of building is §6's.

### 4.1 Hifz review by ear — **build first**

*The reader recites the day's portion with the phone face-up; the app
ticks what it heard, flags what it did not, and proposes the grade.*

This is the review of 2026-12-06 with one more way to check an āyah.

- **Where**: the review bar, while reciting ("Hide and recite" pressed).
  A microphone joins "Show the text". Not in the read-over.
- **Heard**: an āyah whose words were all heard is `revealed` and marked
  *knew*, exactly as a tap and "Knew it" do. An āyah with a word not
  heard, or one the cursor jumped over, is revealed with those words in
  the muted colour and marked *missed*. The reader can change either
  mark by hand at any time (R1).
- **Stuck**: after 4 s of speech with nothing aligning, "Hint" on the
  bar; a hint marks that āyah missed (first plan §5.2).
- **The end**: at the portion's last word the grade sheet opens by
  itself, with the suggestion the marks already produce
  (`suggestedGrade`), and the missed āyahs go to `reviewPortion`'s
  `missed` — the ↺ in the next read-over. One tap confirms.
- **A run across surahs** ("Al-Humazah – Quraysh") goes on to the next
  surah after the grade, microphone still on, without a tap: the
  follower is given the next surah's words while the screen changes.
  This is the one thing that makes a juz' a single sitting, and it needs
  the session to outlive the screen swap (`navigation.replace`): the
  session belongs to the run, not to the screen.
- **Practice** (before the day): the same, and at the end "Count it" is
  offered first when nothing was missed.
- **What it does not do**: it does not mark anything on a portion the
  reader did not open; it does not shorten an interval by itself.

### 4.2 Recite along, text shown — **build second** (first plan §5.1)

The simplest surface, and the one that teaches the reader what the
feature is. The microphone on the verse view's āyah card and in the āyah
sheet's Play section as a fifth choice, "Recite". Nothing recorded.

### 4.3 Memorise a new portion — **build third** (first plan §5.3)

Listen → read → from memory → join, per āyah. Ends in the existing
offer, `markRange(…, 'learning')`: the lesson enters the *new* strand
and is asked for first every day (2026-12-06's order). Its Listen step
uses the range player built on 2026-12-05 (`playRange`, the reader's own
reciter, speed and repeat choices).

### 4.4 "Test me" — **build fourth; new**

*The classic test: the teacher reads an āyah from anywhere in what you
hold, and you carry on.*

- **Where**: a "Test me" button on the Hifz page, under Revise today.
- **How**: the app picks a place in the stock — weighted to weak pages
  (`isWeak`), to pages due soonest, and never the first āyah of a surah
  (too easy) — shows the *preceding* āyah (or plays it, the reader's
  choice), hides what follows, and listens for the next three āyahs.
  Heard clean → "Next"; not → the āyahs are shown, with what was not
  heard muted.
- **Record**: nothing by default (it is practice). After five places the
  bar offers "These went badly: Al-Mulk 13–15 — bring the page back
  sooner?", which is `demotePortions(…, 'recent')` on a tap (R1).
- **Mutashābihāt**: when the reader carries on with the continuation of a
  *similar* āyah elsewhere in the stock, the wider search of §4.6 names
  it — "That is how Al-Aʿrāf 161 continues" — the single most useful
  thing a listener can tell a ḥāfiẓ. Needs §4.6's index; without it the
  test still works, and only says "not heard".

### 4.5 On the muṣḥaf — **build with the first release of it**

*Recite from the page; the page follows, turns itself, and keeps the
place. For a ḥāfiẓ: recite from memory with the page in front of you as
you learned it.*

A ḥāfiẓ remembers the page — where on it an āyah sits — so the page, not
a list of cards, is where revision is most natural. Two steps:

**(a) Following, text shown.** The microphone in the muṣḥaf's header and
in the āyah sheet's Play section ("Recite").

- The **line** being recited carries the tint the playing range already
  uses; the word itself is not washed (the word-study plan's choice for
  the page stands). At a page's last word the page turns, as playback
  turns it. On the tablet's two-page spread, the turn is at the second
  page's end.
- **The reading place follows the voice**, by the rule a page turn
  follows (`recordReading`, whoever owns the visit); in a khatmah visit
  the pages recited count as read. This is the one record that moves
  without a tap, and it is the record a swipe moves today.
- Start anywhere on the open page (E3): the search is over the page and
  the one after it. A swipe by hand while listening moves the search
  with it.

**(b) From memory, on the page — after a spike (S1).** The page drawn
with its words hidden *in place* — every line where it is, each word a
blank of its own width — and each word appearing where it stands as it
is said; skipped words in the muted colour. This is what makes Mihrab's
review a ḥāfiẓ's review. `QuranSurahScreen` sends a review to the card
list today because "a page cannot hide one āyah and show the next";
S1 finds out whether `MushafTextPageSurface` can draw a word as a blank
of the same advance (the page fonts give each word's width). If it can:
a Hifz review opens **on the page** when the reader's habit is the
muṣḥaf, with the same bar, marks and grade; the card list stays for the
reader whose habit it is, and for other riwāyāt' own text. If it
cannot, (b) is not built and the review stays in the cards.

Ḥafṣ, page-font muṣḥaf only; the image pages and the IndoPak muṣḥaf
have no words to hide or lines to tint.

### 4.6 Find by voice — **measure first (V0), then build**

*Recite a few words; the app finds the āyah.* In the Qur'an tab's
search field, a microphone.

- **How**: 4–6 s of speech → the model's letters (greedy) → a search of
  a letter-trigram index over the whole Qur'an (built on the device from
  the bundled text at first use, ~3 MB in memory, never stored) → the
  top candidates rescored by the forced scorer of §3.2 against the same
  audio → a list of up to five āyahs, best first, each opening the
  reader. More than one good match is the normal case (mutashābihāt) and
  is shown as a list, not guessed.
- **V0, before building**: on the three test sets, take 5-second cuts
  from random places; the right āyah must be first in ≥ 85 % and in the
  top five in ≥ 97 % of cuts on studio and the maintainer's voice, and
  the top match must be "no match" for ≥ 90 % of the non-Qur'an clips.
  If it fails, it is not built.
- The same index is what names the similar āyah in §4.4 and tells a
  reader in §4.1 "you went to another place" instead of only "stuck".

### 4.7 Talqīn: repeat after the reciter — **later, if asked for** (it is §4.3's first step made a mode)

For children and beginners who cannot read the script yet: the reciter
reads an āyah (or a phrase, cut at the waqf marks the timing files
have), the learner repeats, the app waits until it has heard it, then
reads the next. No text needed on screen at all — the Tilāwah screen's
large display. Uses `playRange` and the session, nothing new.

### 4.8 Hands-free, and for readers who cannot see the screen — **part of §4.1's task**

With VoiceOver or TalkBack on, or "hands-free" chosen on the bar: a
short haptic at each āyah heard, a double one at an āyah with words not
heard, and one spoken line at the end ("12 āyahs heard, 2 to look at:
āyah 5 and āyah 9"). No speech during recitation: the microphone would
hear it (first plan §6.3).

### 4.9 A teacher listening to a student, or a parent to a child — **no extra work; say so**

The session does not know whose voice it hears. A parent can hold the
phone while a child recites; the marks are the parent's to correct. Said
in the Hifz page's help, once. A separate "students" record is out of
scope (Hifz plan D7).

### 4.11 Decided against

| Idea | Why not |
|---|---|
| Anything outside the Qur'an: counting adhkār or tasbīḥ by voice, hadith, voice commands | Out of scope by the maintainer's decision (2026-12-07). The model is the Qur'an's, and so is the feature |
| Listening during ṣalāh, or anything that follows a prayer | A phone that listens in prayer is the wrong thing to build, and a wrong "not heard" there is worse than none |
| Tajwīd or pronunciation feedback | The model cannot hear it (§2). Never implied |
| Automatic grades, streaks or scores from recitation | R1. A wrong "not heard" must cost the reader nothing but a tap |
| Keeping recordings "to listen back" | Nothing is recorded (first plan §6.4). If ever wanted, it is its own feature with its own consent, not a side effect |
| Recitation by a voice assistant ("Hey Mihrab") or any always-on listening | The microphone is on only while the bar is up |
| Sending audio anywhere to do better | On the device only |
| Other riwāyāt | Ḥafṣ only until a model is trained and measured for each |

### 4.12 Making it easy: the rules of the interface (added 2026-12-07)

These override the first plan's §5.2 and §5.4 where they differ.

**E1. One unheard word is not a miss.** The model hears about 96 % of
the words of a clean recitation, so a rule that marked an āyah missed
for any unheard word would mark three or four āyahs of every clean page
and make the suggested grade wrong most days.

- An unheard word with heard words on both sides is *taken as said*:
  drawn a little fainter, counted nowhere.
- An āyah is **missed** only for: two or more unheard words in a row; a
  jump over it (lost and found); a hint used in it; or "stuck" inside it.
- **Gate (T6 does not ship without it):** on clean recordings — the
  studio set and the maintainer's — fewer than 2 % of āyahs marked
  missed; on the recording with real skips (page 585, 80:20–23 dropped),
  every skipped āyah marked. Measured by `tools/recite-t0` with the rule
  above before any interface is built.

**E2. No modes.** One microphone, drawn only where reciting happens; the
place decides what it does. Text hidden → words appear as they are said.
Inside a review → āyahs are ticked. Text shown → words light. The reader
never chooses a mode, and there is no Recite screen.

**E3. Start anywhere.** The session begins with the lost-and-found
search over the portion, not at a chosen āyah: the reader starts
reciting from wherever they like and is found within about three
seconds. What lies before the place they started is not marked.

**E4. Silence is recall, not stopping.** With the text hidden the
microphone stays on through silence for up to **two minutes** (the first
plan paused at 8 s). "Hint" appears on the bar after 6 s of silence or
4 s of speech that does not align. With the text shown, the first plan's
8 s pause stands. The 30-minute limit stands for both.

**E5. Hint is a peek.** Press and hold: the next word shows; held a
second longer, the rest of the āyah. Release: hidden again. Any peek
marks the āyah missed (E1).

**E6. Every error of the model costs one tap.** A faint or muted word,
tapped: "I said it" — it becomes heard, and the āyah's mark is worked
out again. A ticked āyah's mark is changed by hand as today. Three "I
said it" in a sitting lower the word threshold from 0.6 to 0.5 for that
sitting only.

**E7. When it is not working, it says so and steps aside.** Stuck three
times in a sitting, or more than a fifth of the āyahs corrected by
hand: the bar says "Listening isn't working well here" with "Check by
tapping instead", which closes the microphone and leaves the review as
it is without it. Checking by tap is always there; the voice is never
required for anything.

**E8. The download is offered before it is needed.** When something is
first marked by heart (and on the Hifz page until dismissed), one card:
"Recite aloud and Mihrab ticks what it hears — 19 MB, kept on this
phone", Download / Not now; on Wi-Fi by default. The first tap of the
microphone without the model still downloads, asks for the microphone
and then listens, with no second tap (first plan §5.5).

**E9. Eyes closed.** A moon on the bar: the screen goes almost black and
stays awake; one short vibration for each āyah heard, two for an āyah
to look at again, a long one at the end. A tap anywhere brings the
screen back. This is also the hands-free mode of §4.8.

**E10. Coming back.** A session ended by a call, the screen locking or
the app leaving the foreground keeps its marks for the sitting; on
return the bar offers "Continue from āyah 7" — one tap, never by itself.

**E11. More cases, each decided** (added to the first plan's §6.2):

| Case | Behaviour |
|---|---|
| "Āmīn" after al-Fātiḥah, a takbīr, "ṣadaqa Allāhu l-ʿaẓīm" | In the follower's list of things that may be said and are ignored; never "stuck" |
| Repeating an āyah several times on purpose | Followed back; never a miss, and earlier marks on it are cleared when it is said clean |
| A teacher or parent saying the word for the reciter | Heard as said. The marks are the reader's to correct (R1) |
| Someone else reciting or talking nearby | Their voice may be taken for the reader's. Said once, on the first-time sheet: "It hears whoever is nearest" |
| Going into sajdah, or putting the phone down | Silence (E4) |
| The phone is too slow, or the muṣḥaf is not Ḥafṣ | No microphone anywhere, and one line under the Hifz settings says which and why |
| No model, and no connection | The microphone shows "Needs a one-time download" and does nothing else |
| The reader recites faster than it can follow | It falls behind, then finds the place (lost and found); what it passed over while behind is *not* marked missed unless the reader was silent for it — a jump made by the follower is not a jump made by the reciter. Measured in E1's gate with the fast recording |
| The same portion open on two devices | Nothing is shared until the grade is confirmed; the grade syncs as any does |

---

## 5. Keeping `main` releasable

- **A branch**, `recite`, for everything native (the runtime, the
  microphone permission, the new modules). `main` gets only what is
  inert without them: this plan, the letter table and the follower with
  their tests, the mirror pins.
- **A switch**, `reciteEnabled` (a dev setting, off, not synced, not in
  any Settings screen): every button of §4 is drawn only when it is on,
  the model is on the device and the riwayah is Ḥafṣ. The first release
  that carries the code ships with it off; it is turned on by default in
  the release after the device checks of T10 are written down.
- **The manifest permission** (`RECORD_AUDIO`,
  `NSMicrophoneUsageDescription`) lands in the same release that turns
  the switch on, not before: a permission in a store listing with
  nothing behind it is a question nobody wants to answer.
- **F-Droid**: `scripts/fdroid-check.sh` green on the branch before it
  merges; the recipe's prebuild gains nothing (Maven Central is allowed)
  — to be confirmed by a real `fdroid build` of the branch (T2).

---

## 6. Tasks, in order

Each ends with tsc and the full jest run, a progress entry, and — from
T6 — a device check on the emulator, then the phone, then the iOS
simulator. One commit per task. Nothing is pushed or published without
being asked.

| # | Task | Where | Needs |
|---|---|---|---|
| **M0** | **Pick the model** by §1.2's rule from the newest snapshots; write `recite-model.json`; stage the three files and `NOTICE` in `release-maps/recite-v1/` (untracked) | main | — |
| **M1** | **Publish the mirror** `data-recite-v1` (`gh release create … --latest=false`) | GitHub | **the maintainer's go-ahead** (it is public) |
| T1 | Pins and the download job (`reciteSource.ts`, the `recite` job, Downloads row, delete, manifest check) | main | M0 (pins); M1 to test a real download |
| T4a | The letter table (§3.3) and its 6,236-āyah test | main | — |
| T4b | The follower, ported, against the Python's fixtures (§3.2) | main | `export_vectors.py` |
| T2 | `RecitationMic`, both platforms; permission; interruptions | recite | — |
| T3 | The engine (§3.1): fbank in C++, ONNX session, window over JSI; the benchmark of §3.4; parity with `sherpa-onnx` on the export's eight clips | recite | T1 |
| T5 | The session (first plan §4.4, §5.4), owned by the run, surviving a screen swap; fake engine and clock in tests | main | T4b |
| E1 | **Measure the missed-āyah rule** (§4.12 E1) on the Mac with the staged model; adjust the rule until the gate passes, or report that it does not | tools | — |
| **T6** | **Hifz review by ear** (§4.1, §4.8, §4.12), the bar, the first-time sheet, privacy text, attribution; English, Arabic, Swedish | recite | T2–T5, E1 |
| S1 | Spike: can the page draw a word as a blank of its own width (§4.5 b)? An afternoon; the answer decides T7b | recite | — |
| T7 | Āyah by āyah: recite along, text shown or hidden (§4.2) | recite | T6 |
| T7a | The muṣḥaf: following, the line tinted, the page turning, the place kept (§4.5 a) | recite | T6 |
| T7b | The muṣḥaf from memory, and the Hifz review on the page (§4.5 b) | recite | S1 says yes |
| T8 | Memorise a new portion (§4.3) | recite | T7 |
| T9 | Test me (§4.4), without the similar-āyah naming | recite | T6 |
| V0 | Measure find-by-voice (§4.6) on the Mac | tools | — |
| T10 | Find by voice, and the similar-āyah naming in T6 and T9 | recite | V0 passes |
| T12 | The other ten languages, the largest text size, VoiceOver and TalkBack | recite | — |
| T13 | Device checks: every row of the first plan's §6.1–§6.3, on the Pixel, the S21 (the slow-phone row), the emulator, an iPhone (the simulator's microphone is the Mac's) | recite | — |
| T14 | Merge, switch on by default, permission strings, PRIVACY_POLICY (en, sv), Play's Data safety form, the store paragraph | main | T13, **the maintainer** |
| M2 | The final model, when training ends, by §1.2's rule → `data-recite-v2` | — | the run |

What a reader can use, and when: T6 (review by ear) is the first, then
the two readers (T7, T7a) so that all three places have it in the first
release that turns it on; the app is whole after any task from T6 on.

---

## 7. For the maintainer to decide

Defaults are what is built if nothing is said.

| # | Question | Default |
|---|---|---|
| D1 | The licence of our weights | MIT, as the model they come from |
| D2 | Runtime: stock (≈ +13 MB download for everyone) or a build with only this model's operators (a few MB, built from source in every channel) | Stock for the first release; measure the small build after |
| D3 | Ship a mid-training snapshot now, or wait for the final model | Ship the newest that passes §1.2; replace by the same rule |
| D4 | First use a reader meets: review by ear (this plan) or recite along (the first plan) | Review by ear |
| D5 | On the muṣḥaf page: tint the line being recited, or page turns only | Tint the line |
| D10 | A Hifz review opens on the page when the habit is the muṣḥaf (if S1 allows) | Yes |
| D6 | Does the reading marker follow the voice on the page (§4.5)? | Yes: it is the same rule a page turn follows |
| D7 | "Test me" may propose bringing a weak page back sooner | Yes, on a tap |
| D8 | Publishing the mirror release (M1) | Not done until said |
| D9 | The first plan's open items: text shown by default outside a review (yes); Memorise's Listen step on (yes); per-pause mode on slow phones rather than no feature (yes) | As in brackets |

---

## 8. Not in this plan

- Other riwāyāt and the IndoPak muṣḥaf; the Mac, Windows, Linux and web
  apps (the web has no microphone path this plan trusts).
- A larger model. If the final one fails a reader this one serves, the
  answer is more of that reader's kind of audio in training, measured on
  a held-out set, before a bigger network.
- Anything that needs the model to be *right* about a single word.
