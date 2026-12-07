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

*Open the page and recite. The page follows you, turns itself and keeps
your place. Nothing to set up, nothing to learn, nothing it can get
wrong that you have to fix.*

A ḥāfiẓ remembers the page — where on it an āyah sits — so the page, not
a list of cards, is where reading and revision are most natural.

#### 4.5.1 The whole interface

- **One button**: a microphone in the muṣḥaf's header, beside the
  headphones. (Also "Recite from here" in the āyah sheet's Play section,
  which starts at that āyah.) Drawn only when listening can work here
  (§4.5.7); otherwise it is absent, not greyed.
- **One bar**: it takes the place of the page slider at the foot — it
  never lies over a line of the page — and holds a level dot that moves
  with the voice, one word of state, the eye (4.5.4) and Stop. The
  mini-player and the bar never show together.
- **Three states, each one word**: *Listening* · *Finding your place…* ·
  *Paused*. No error text ever appears over the page.
- **The bar is the microphone.** Bar up: on. Bar gone: off. There is no
  other state to wonder about.

#### 4.5.2 Starting

- Tap the microphone and recite **from anywhere on the page in front of
  you** — the top, the middle, the āyah you stopped at yesterday. The
  search is over the visible page (both pages of a spread) and the next;
  the reader is found within about three seconds and the tint appears
  there. Nothing has to be tapped first.
- The istiʿādhah and the basmalah may be said or not, at the start and
  at every surah head on the page.
- The first time: the sheet of the first plan's §5.5 (download if
  needed, the system's permission), then listening begins without a
  second tap. A one-line coach mark under the bar, once: "Recite from
  anywhere on the page."

#### 4.5.3 Following, text shown

- **The line being recited is tinted** with the tint the playing range
  uses (D5). The word is not washed; a line is what the eye holds on a
  page, and a tint that jumps word by word half a second late is worse
  than none.
- **Nothing is ever marked on a shown page.** No "not heard", no muted
  words, no count. Reading from the page is not a test; a word the model
  missed simply does not matter here. This removes every false alarm
  from the most common use.
- **The page turns when its last word is heard**, with the reader's own
  turn animation (none under Reduce Motion). On a spread, at the end of
  the second page.
- **The reader's hand always wins.**
  - Swipe ahead before the turn: the app does not turn again; it follows
    on the new page.
  - Swipe back, or go to another page by the slider, while reciting on:
    the page is **not** pulled back. A small chip, "Following on page
    587", returns there on a tap; it goes away when the reader recites
    from the page now open.
  - The app turns at most one page at a time, only forward, only from
    the page the cursor is on, and only when that page is the one on
    screen.
- **Where the phone's page scrolls** (large text, landscape): the tinted
  line is kept a third from the top; a scroll by hand holds the app's
  scrolling off for five seconds.
- **Across surahs and pages without end**: on the muṣḥaf the session does
  not stop at a surah's end. It stops on Stop, on silence (4.5.6) and at
  an-Nās.
- **Fullscreen**: the bar becomes a pill — the dot and Stop — in the
  corner the page number uses; a tap on a margin brings the header back
  as today. Entering or leaving fullscreen does not interrupt listening.
- **The screen stays awake** while the bar is up.

#### 4.5.4 From memory, on the page (after the spike S1)

- **The eye** on the bar hides the text **from the reciter's place
  onward**: every line stays where it is, each word a blank of its own
  width; āyah numbers, surah headers, the page number and juz' stay
  drawn — they are how a ḥāfiẓ finds a page in the mind, not prompts.
  Each word appears where it stands as it is said.
- **Not heard**, by the rule of §4.12 E1 only: one unheard word between
  heard ones appears like any other; two or more in a row, or a jump,
  appear in the muted colour once passed.
- **A peek**: press and hold anywhere on the page — the page shows while
  held and hides on release. In a Hifz review a peek marks the āyah
  under the reciter's place missed; outside one it marks nothing.
- **Stuck** (silence for 6 s, or speech that fits nothing for 4 s): the
  next blank pulses once. That is the whole prompt; the hold shows it.
- **The page turns hidden** and arrives hidden.
- **The eye again** shows everything; nothing recorded either way.
- **A Hifz review on the page** (D10): for a reader whose habit is the
  muṣḥaf, the review opens here — the run's first page, read over
  uncovered; "Hide and recite" is the eye with the microphone on; the
  āyahs of the portion are marked as the cards mark them; the grade
  sheet opens at the portion's last word. Words outside the portion on
  the same page stay shown and dimmed.
- If S1 says the page cannot draw blanks, none of 4.5.4 is built, the
  eye is not on the muṣḥaf's bar, and reviews stay in the cards.

#### 4.5.5 The record

- **The reading place follows the voice**, by the rule a page turn
  follows today (`recordReading`, whoever owns the visit: the marker, a
  following bookmark, the khatmah). In a khatmah visit the pages recited
  count as read, exactly as pages turned do.
- That is the only thing listening changes by itself, and it is what a
  swipe already changes. Everything else — a grade, a mark — is a tap.
- In a Hifz review the visit keeps no place (the rule of 2026-12-06).
- **Leaving and coming back**: Stop, or leaving the reader, and the
  place is where the voice last was — "Continue reading" opens there.

#### 4.5.6 Stopping, pausing, interruptions

- **Silence does not stop it.** A pause to breathe, to reflect, for a
  sajdah of recitation, to answer a child: the bar stays up and says
  *Listening*. After **two minutes** without speech the session ends
  quietly (a silent room costs almost nothing: an energy gate runs, the
  model does not). One rule for shown and hidden text; it replaces the
  first plan's 8-second pause.
- **The āyah sheet** (a tap on a word, as always): listening pauses
  while the sheet is open and goes on when it closes. A tap keeps its
  meaning; nothing new to learn.
- **Playing a recitation** (headphones, or Play in the sheet) ends the
  session; starting to listen stops playback. The app never listens to
  itself. Holding a word to hear it is off while listening.
- **A call, an alarm, Mihrab's own adhan, the screen locking, the app
  leaving the foreground**: the session ends. On return within the
  hour, the bar offers "Continue on page 587" — one tap, never by
  itself.
- **Thirty minutes without a touch**: it asks, "Still reciting?" on the
  bar, and ends after a minute without an answer or a voice. Speech
  alone answers it.

#### 4.5.7 What a reader can stumble on, each decided

| Case | What happens |
|---|---|
| The muṣḥaf is another riwāyah, the IndoPak muṣḥaf, or page images | No microphone. One line in Settings › Quran says listening is for the Ḥafṣ text muṣḥaf |
| The phone is too slow to follow live | The tint moves a breath at a time (per-pause mode); page turns still happen. Too slow even for that: no microphone |
| Reciting faster than it follows | The tint falls behind and catches up; it never jumps the page ahead of the voice. Nothing is marked (4.5.3) |
| Reciting something that is not on these pages (from memory, the muṣḥaf open elsewhere) | *Finding your place…* for ten seconds, then the bar offers "Find where I am": the search of §4.6 over the whole Qur'an, and the page opens there on a tap. Without §4.6 built, it stays *Finding your place…* and nothing moves |
| A similar āyah on the same or the next page | The search prefers the place nearest the last one heard; two hops must agree before the tint moves |
| Repeating an āyah, or going back a line | Followed back within the page. The page never turns backward by itself |
| Skipping ahead on the page | Found within about three seconds; the tint moves there |
| Stopping mid-āyah and resuming later | Start anywhere (4.5.2) |
| The disjoined letters, very short āyahs, sajdah āyahs, the basmalah of al-Fātiḥah, at-Tawbah's missing one | As the first plan's §6.2 |
| "Āmīn", a takbīr, "ṣadaqa Allāh", a duʿāʾ between surahs | Ignored; never *Finding your place…* for under four seconds of it |
| Someone else reciting or talking nearby; a recitation playing on another device | It may follow them. The first-time sheet says "It hears whoever is nearest". A second voice never changes a record except the reading place, which a tap on "Continue reading" elsewhere already overwrites |
| Reading with a child on the lap who taps the screen | A tap opens the sheet and pauses; closing it resumes. Nothing is lost |
| The reader turns two pages by mistake | The chip "Following on page …" returns; or they recite from the new page and are followed there |
| Rotating, unfolding a foldable, split-screen resize, changing text size | The session goes on; the bar re-lays out; the tint is redrawn on the new layout |
| Split-screen loses focus, picture-in-picture, another app takes the microphone | The session ends, as a call ends it |
| The page being recited is not downloaded (fonts for that page missing) | The reader's existing behaviour for a missing page; the session goes on and the tint appears when the page does |
| The last page (an-Nās) | The session ends at its last word; the bar goes after four seconds |
| A khatmah whose day's portion ends mid-page | Nothing special while reciting; the khatmah's own done-mark appears as it does when the page is turned |
| A following bookmark owns the visit | It moves with the voice as it moves with a turn; reciting far away from it (the chip case) does not drag it |
| Bluetooth headset, earbuds with a microphone | The system's route is used; if the first second is silent, the phone's own microphone |
| Microphone refused, or switched off system-wide (GrapheneOS) | The bar says "Mihrab needs the microphone to listen" with Open Settings; or, when only silence arrives, "No sound is reaching Mihrab" after ten seconds |
| VoiceOver / TalkBack | No speech while listening. A short vibration at each page turn; "Listening on page 587" announced once at the start |
| Night, dark theme, pure black | The tint and the blanks come from the palette; checked against each theme's page colour for contrast |
| Low battery or battery saver | Nothing special; the two-minute and thirty-minute rules bound it |

#### 4.5.8 What must be measured before it ships

- Page turns: on the studio set and the maintainer's recordings laid over
  real pages, the turn happens within 1 s of the page's last word in
  ≥ 95 % of turns, and never before it.
- Start anywhere: from 200 random starting words on random pages, found
  on the right line within 4 s in ≥ 95 %, and never on a wrong page.
- The chip rule and "the hand wins": tests with a fake engine.
- A device check of every row above, on the phone, the tablet spread
  and the iPhone.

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

**E4. Silence is recall, not stopping.** In every place, text shown or
hidden, the microphone stays on through silence for up to **two
minutes** (the first plan paused at 8 s; §4.5.6). "Hint" appears on the bar after 6 s of silence or
4 s of speech that does not align, with the text hidden only. The
30-minute limit stands.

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
| S1 | Spike: can the page draw a word as a blank of its own width (§4.5.4)? An afternoon; the answer decides T7b | recite | — |
| T7 | Āyah by āyah: recite along, text shown or hidden (§4.2) | recite | T6 |
| T7a | The muṣḥaf: following (§4.5.1–4.5.3, 4.5.5–4.5.7), with §4.5.8's measurements | recite | T6 |
| T7b | The muṣḥaf from memory, and the Hifz review on the page (§4.5.4) | recite | S1 says yes |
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
