# Recite — progress

One entry per task of `docs/quran-recite-plan.md`.

---

## T0 — Measure (2026-12-05)

**Status.** Measured: studio recitation by two reciters the model never
saw, the maintainer's own recitation (four phone recordings, 5.5 minutes),
and speed on the Pixel 10 Pro. **Gate: passed at an ordinary pace on a
current phone; not passed for fast recitation or for a phone with only
small cores** — see "The gate" below. Not done: a quiet recording, a second
voice, a real slower phone, battery.

### The engines, read at the source

| Engine | Verdict | Why |
|---|---|---|
| `Abdou/quran-asr-tiny` | **Measured** | MIT, code and weights (`LICENSE`, "Copyright (c) 2026 Abdou"). 18.9 MB int8 ONNX, SHA-256 `58de6db034bb4f6516b3bc1c68e7a0ac4e77abffe603a550ee87b39dcd0c7ac6`. Output: 28 letters, hamza, a word break — no vowels. Training data per its card: EveryAyah (Ḥafṣ and Warsh; everyayah.com terms), `tarteel-ai/tlog` (CC-BY-4.0), IqraEval (no licence stated). |
| Tilawa's FastConformer, 88 MB | **Out** | Tilawa labels it "MIT / NVIDIA CC-BY-4.0", but the weights are a fine-tune from `Cyberistic/offline-quran-validation`, which states no licence for code or weights and names no training data. A fine-tune is its author's to license. Usable only if that author states a licence. |
| `Muno459/fastconformer-quran` | **Out** | NPL-1.1, no-profit; gated. |
| Tilawa's Zipformer, Quran-Lab models | **Out** | NPL (non-commercial). |
| NVIDIA `stt_ar_fastconformer_hybrid_large_pcd_v1.0` | Not measured | CC-BY-4.0, commercial use allowed; ~115M parameters, general Arabic with 390 h of EveryAyah in training. Needs an ONNX export through NeMo. A fallback if the small model fails on real voices. |
| `tarteel-ai/whisper-base-ar-quran` | Not measured | Apache-2.0. Autoregressive (Whisper): costlier to run live. A second fallback. |

### What was measured (Mac, studio audio)

Two Ḥafṣ reciters held out of the model's training (its own
`results/heldout_reciters.txt`): Hani ar-Rifai and al-Minshawi, EveryAyah,
89 āyahs — al-Fātiḥah, al-Mulk 1–10, 2:255, 2:282, Yā-Sīn 1–5, ar-Raḥmān
1–13, al-Ikhlāṣ, Maryam 1–3, Ṭā-Hā 1–5. Expected text: the app's bundled
`assets/quran/surahs`, reduced by the model's own rules.

**Whole āyahs** (`tools/recite-t0/eval_tiny.py`, a word heard at ≥ 60 % of
its letters):

| Audio | Words heard (825) | A cut word still heard (144) |
|---|---|---|
| Studio | 99.0 % | 2.1 % |
| Phone band (300–3400 Hz), 20 dB noise | 98.8 % | 2.1 % |
| Phone band, 10 dB noise | 98.5 % | 3.5 % |

**Following live** (`tools/recite-t0/stream_sim.py`): the passage's āyahs
joined with 0.6 s pauses; the last 5 s decoded every 0.4 s and aligned at the
cursor.

| | Result | Gate (plan §7) |
|---|---|---|
| Words heard (708) | **99.4 %** | ≥ 97 % |
| Unsaid word (put into the expected text) wrongly heard | **9.4 %** (3 of 32) | ≤ 25 % |
| Delay, word's end → lit | median **0.45 s**, 90 % within **1.2 s**, worst 4.3 s | ≤ 1.5 s |
| "Stuck" on clean recitation | 6 times in ~17 min | — |

**The app's decoder** (`plain_ort.py`: the model card's Kaldi filterbank,
onnxruntime, greedy CTC — no sherpa-onnx): the same letters as sherpa-onnx
on 84 of 89 āyahs; the 5 differ by a letter or two, mostly on clips both get
wrong. sherpa-onnx likely pads the end; T3 matches it exactly with vectors.

**Speed on the Mac:** 100× faster than real time per āyah; following live
costs 9 % of one core. The phone is the question.

### What the follower needed (now in the plan, §4.3)

Found by tracing the first runs, each a rule the app's follower keeps:

1. **Anchored, not free, alignment.** The first follower matched a scrap of
   noise to a word five ahead and jumped there; short repeated words (الذي،
   وهو) then pulled it further. Words behind the cursor may be absent for
   free, skipping words ahead costs, and a jump needs two heard words in a
   row (55.6 % heard → 99.4 %).
2. **Stable for two hops.** At the end of a window the model completes a cut
   word with what it knows comes next — al-Fātiḥah's "عليهم ولا الضالين"
   was "heard" before غير المغضوب was said. A word moves the cursor only
   when matched in two hops in a row (+ ≤ 0.4 s delay).
3. **Full letters, not the skeleton.** Comparing without alif and hamza made
   او a single و that any neighbour satisfied. The bundled text and the
   model share the Uthmani spelling, so the full letters are compared.
4. **A repair needs the word after it** and 80 % of its letters.
5. **The istiʿādhah and basmalah** are optional words before the first.
6. **Stuck is nothing aligning, not no word finished:** a six-count madd is
   a long word. The remaining stops are at an āyah's start after a madd and
   a pause; the Hint button they would show is passive (T5 tunes the time).

Known misses: the disjoined letters (كهيعص, طه) — the openings table of §6.2
is required, as planned; and words sharing letters with a neighbour (الذي
put beside الي اجله) — the remaining false hears.

### What the runtime costs

`onnxruntime-android` 1.32.0 (MIT, Maven Central — allowed by F-Droid's
inclusion policy for FLOSS prebuilt libraries): `minCompileSdk=1`,
`minSdkVersion 24`, so it does not break the F-Droid build at F-Droid's SDK
the way androidx.pdf did. Size:

| | arm64 | armeabi-v7a |
|---|---|---|
| Full `libonnxruntime.so` | 34.6 MB installed, ~13 MB in the download | 24.6 MB, ~12 MB |
| sherpa-onnx's build of it | 21.2 MB, ~7.6 MB | — |

For everyone, whether or not they use Recite; the GitHub APK carries both
ABIs (~+25 MB on 64 MB). A build with only this model's operators is
typically a few MB, but has to be built from source — and F-Droid builds
from source, close to its one-hour limit already. **For the maintainer**
(plan §8).

### The maintainer's own recitation (`tools/recite-t0/own_follow.py`)

Four recordings from the phone's recorder in a room, 48 kHz AAC → 16 kHz
mono; the page in each file's name gave the range. The expected text is the
canonical text of the range; what was actually said is known only from the
model's own whole-file transcript (nobody listened), so "not said" below is
an inference. The recordings were deleted after the run (Mac, phone temp
folder, workspace); only these numbers and the missed words are kept.

| Recording | Words | Pace | Heard | Not heard | Delay (median / 90 %) | Unsaid word heard |
|---|---|---|---|---|---|---|
| Known well — 103, 104, 105 | 70 | 63 /min | **100 %** | — | 1.0 s / 1.8 s | 0 of 3 |
| Read from the page — 7:1–11 | 109 | 60 /min | **98.2 %** | من (7:4); فلنسألن (7:6), said with a hesitation | 0.9 s / 4.4 s | 1 of 3 |
| Half known — 80:1–42 | 133 | 62 /min | **88.7 %** of the text; **95.9 %** of the 123 words said | 80:20–22 (10 words) **not recited**; then كلا لما يقض ما (80:23) and وحدائق (80:30) | 1.0 s / 2.5 s | 0 of 3 |
| Fast — 99:1–8 | 36 | 80 /min | **88.9 %** | زلزلت الأرض زلزالها (99:1), أثقالها (99:2) | 0.9 s / 1.7 s | 0 of 3 |
| **All** | 348 | | **94.0 %** of the text; **96.7 %** of the 338 said | | **1.0 s / 2.6 s** | **1 of 12** |

What the four showed:

- **A skipped stretch lost the follower for good.** In the half-known
  surah 80:20–22 were dropped. The first follower sat at 80:20 for the
  remaining 65 s (44.4 % heard, "stuck" fifteen times): the place said
  next was beyond its 12-word window. Rule 7 below fixes it — found again
  3 s later, at 80:23's last word. The four words of 80:23 it landed past
  are the cost.
- **Fast recitation is the model's limit, not the follower's.** زلزلت
  comes out as "ست" in a whole decode too, at any gain (×1–×8). 80 words
  a minute is not yet real ḥadr.
- **The delay on a real voice is about twice the studio's** (1.0 s against
  0.45 s). The 90 % figure is inflated by hesitations: a word's "end" is
  estimated from a whole decode, and is wrong where a word was restarted.
- **Silence is not empty to the model**: it writes a few letters on room
  noise ("المم"). None became a heard word here; the app must not decode
  a window with no speech in it (T3: an energy gate before the model).
- **The istiʿādhah and basmalah, said quickly, counted as "stuck"** before
  the first word (rule 5 amended: saying them is progress).

Rules added to the follower, and the studio set re-run after them
(unchanged: 99.4 % heard, 9.4 % unsaid heard, delay 0.45 s / 1.2 s; "stuck"
6 → 4):

7. **Lost and found.** Nothing at the cursor for 2.4 s of speech → the
   window is searched over the whole passage; a run of three clearly heard
   words, found in two hops running, moves the cursor there (ahead, or more
   than eight words back). Everything passed over is skipped.

These four recordings are also what rule 7 was written against: 348 words,
one voice, one phone, one room. The figures after it are a fit, not a test.

### Speed on a phone (`bench.c`, Pixel 10 Pro, over adb)

sherpa-onnx's arm64 library, the int8 model, 234 s of studio audio; one
"hop" is the last 5 s decoded, every 0.4 s.

| Cores | Threads | Load | Whole-file RTF | One hop (mean / max) | Busy |
|---|---|---|---|---|---|
| All | 1 | 0.32 s | 0.031 | 0.075 s / 0.19 s | 19 % |
| All | 4 | 0.51 s | 0.029 | 0.059 s / 0.07 s | 15 % |
| One middle core | 1 | 0.30 s | 0.058 | 0.13 s / 0.15 s | 33 % |
| The two small cores only | 2 | 1.09 s | 0.107 | 0.31 s / 0.45 s | 77 % |
| The two small cores only | 1 | 1.10 s | 0.156 | 0.42 s / 0.68 s | 104 % |

- **The Pixel: comfortable.** One thread is enough; more threads buy little.
- **Small cores only — the stand-in for a cheap phone — cannot keep the
  0.4 s hop** (a hop takes as long as the hop). With a 0.8 s hop the
  maintainer's recordings give 89.4 % heard and a 1.7 s median delay: the
  delay gate fails. So plan §5's "slow phone" row needs its per-pause mode
  or the feature is not offered there. The app should time one hop when
  Recite is first opened, not guess from the model name.
- **Memory:** peak 150 MB resident for clips of ≤ 16 s (the app decodes
  5 s). A 173 s clip decoded whole peaks at 1.4 GB — the app must never
  hand the model more than its window.
- **Battery: not measured.** 15–19 % of one core is the only evidence.

### The gate

| Gate (plan §7) | Studio | Own voice | |
|---|---|---|---|
| Words heard ≥ 97 % | 99.4 % | 100 % and 98.2 % at an ordinary pace; 95.9 % of the words said in the half-known surah; 88.9 % fast | **Pass at an ordinary pace. Fail fast.** |
| Unsaid word heard ≤ 25 % | 9.4 % | 1 of 12 | Pass |
| Delay ≤ 1.5 s | 0.45 s median | 1.0 s median; 90 % within 2.6 s | Pass on the median |
| Faster than real time on the slower phone | — | Small cores: yes whole-file (RTF 0.11–0.16), no for following live | **Fail for live following** |
| F-Droid builds | Not tried; the stock runtime is a Maven Central FLOSS prebuilt, minSdk 24 | | Open (T2) |

**Verdict for the maintainer to confirm:** go on to T1 with this model, for
phones that pass a one-hop timing, with fast recitation named as a known
limit and re-measured once there is a build that more people can try.

*(Superseded by the second round below for the first three rows.)*

### Second round: scoring the expected words (`forced.py`)

The same model, the same audio; only how its output is read changed. The
first follower let the model write letters and compared them with the
text. Now the model's probabilities for each letter at each 40 ms are
kept, and the expected words are laid along them (plan §4.3). Also fixed:
a heard word standing alone before a confirmed jump was dropped (الأرض in
99:1, between a missed زلزلت and a flickering زلزالها).

| | Studio (708 words, 32 unsaid) | Own voice (348 words, 12 unsaid) |
|---|---|---|
| First round | 99.4 % heard · 9.4 % unsaid heard · 0.45 s / 1.2 s | 96.7 % of the words said · 1 of 12 · 1.0 s / 2.6 s |
| **Scored (now the default)** | **99.6 %** · **0 %** · 0.41 s / 1.16 s | **98.2 %** of the words said · **0 of 12** · 1.0 s / 2.5 s |
| Scored, and a word 0.5 s inside the window taken at once | 99.3 % · 6.2 % · 0.40 s / 0.84 s | 97.9 % · 1 of 12 · **0.72 s** / 2.0 s |
| Scored, 3 s window (40 % cheaper) | not run | 95.6 % · 2 of 12 · 0.64 s / 1.8 s |

Own voice, scored, by recording: known well 100 %; read from the page
98.2 % (من 7:4, ومن 7:9); half known 97.6 % of the 123 words said (كلا لما
يقض of 80:23, at the jump); fast **97.2 %** (زلزلت only — the model gives
its letters under 3 %, so nothing reads it out of this model).

What it did not fix:

- **The delay on a real voice** stays at 1.0 s unless a word well inside
  the window is taken without waiting for the next hop, which brings back
  some false hears (third row). For the maintainer.
- **Slow phones.** The model run is the cost, and it is unchanged. A 3 s
  window is cheaper and loses too much.
- **"Stuck" while reading 7:1–11, three times**: after المص (the disjoined
  letters — the openings table, as planned), and at two real hesitations.

The letter threshold (10 %) was chosen on the four recordings; the studio
set, which it was not chosen on, improved with it.

**The gate after the second round:** words heard passes on all four
recordings and on studio; unsaid words pass; delay passes on the median;
the slower phone still fails for live following.

### Third round: more data, and what it found

**What exists, read at each source (2026-12-05):**

| Data | What it is | Terms | Status |
|---|---|---|---|
| `RetaSy/quranic_audio_dataset` (arXiv:2405.02675) | 6,828 single āyahs recited into a phone app by 1,289 learners in non-Arabic-speaking countries; half women, some under 14; 1,228 labelled by annotators (correct, vowel mistake, incomplete, another āyah, not Qur'an) | **No licence stated** on the card or the project page; public, not gated | **Used**, for measurement only: on the Mac outside the repository, nothing redistributed |
| `tarteel-ai/tlog` | 720k phone recordings by Tarteel's users, 336 GB | CC-BY-4.0; gated: a Hugging Face account that accepts its terms | Not used: needs the maintainer's account. The model trained on 73 of its 411 shards, so the rest is unseen. Labels come from file names and are unchecked (the model's author dropped 40 % as wrong) |
| `Quran-Lab/quranic-asr-benchmark` | 600 held-out clips, 200 of them tlog phone recordings | `quran-lab-npl-1.2`, research and evaluation only, manual approval | Not used: needs an account and approval. 13 of its phone clips were in this model's early training |
| `FaisaI/tadabur` | 1,400 h, 600+ reciters, per āyah with word times; 938 GB | CC BY-NC 4.0 | Not used. Published reciters, not ordinary people; a source of more voices and paces, measurement only |
| IqraEval `QuranMB` | 98 verses read with labelled mistakes | Registration with the organisers | Not used. `Iqra_train` is in the model's training |
| EveryAyah | The two reciters the model never saw | — | Already used (first round); every other reciter there is in its training |
| mp3quran.net | Whole surahs by 230+ reciters, ḥadr among them | No terms found stated | Not fetched. The only source of fast recitation found, and it is studio |

**RetaSy, measured** (`tools/recite-t0/retasy_eval.py`): each clip matched
to its āyah in the bundled text and followed as a live recitation of that
āyah. All 1,015 usable labelled clips and the first 800 unlabelled; 446
skipped (adhān, duʿāʾ, parts of an āyah, several āyahs).

| Annotators' label | Clips | Words | Heard, scored (default) | Heard, transcript (round 1) | Should be |
|---|---|---|---|---|---|
| **Correct** | 373 | 1,401 | **99.0 %** (97.1 % of clips whole) | 95.5 % | high |
| — women / men | 98 / 84 | 364 / 303 | 98.1 % / 98.7 % | 95.6 % / 94.4 % | |
| — expert-labelled | 10 | 46 | 100 % | 95.7 % | |
| Vowel mistake | 471 | 2,053 | 91.1 % | 82.5 % | high: the model has no vowels |
| Incomplete | 22 | 103 | 49.5 % | 35.9 % | partial |
| **Another āyah** | 52 | 219 | **16.0 %** | 14.2 % | low |
| **Not Qur'an, or noise** | 97 | 446 | **7.0 %** | 4.9 % | low |
| Unlabelled | 800 | 3,318 | 80.0 % | 74.3 % | unknown |

This is the first test the follower was not tuned on by anyone's voice
it had already heard: 99.0 % of the words of a correct recitation, from
hundreds of learners with accents, on phone microphones. The labels are a
crowd's (the paper gives them 0.77 accuracy), so the "should be low" rows
carry clips that are in fact the āyah. Scoring hears a little more of what
is not there than the transcript did (7.0 % against 4.9 %).

**What it found, each fixed before the numbers above** (the first run
gave 91.1 % with a tenth of correct clips not heard at all):

- **"الرحمن الرحيم" (1:3) was never heard**: the words are the end of the
  optional basmalah, and were taken as that. Plan §4.3, the optional
  opening.
- **The guessed ending**: "صراط الذين أنعمت عليهم" then a jump to "ولا
  الضالين", two words never heard. Plan §4.3, a guessed ending is not a
  jump.
- **The simulation ended with the audio**, so a clip's last word had one
  hop to be heard in. The microphone stays open: a second of the room's
  noise now follows every recording, for the studio set and the
  maintainer's as well.

Re-run after these: studio unchanged (99.6 % heard, no unsaid word heard,
0.41 s / 1.16 s); the maintainer's four recordings unchanged, word for
word (copied a third time for this, and deleted).

**Still nobody's data:** fast recitation by ordinary people; a long
recitation with restarts (RetaSy is one āyah at a time); a whisper. tlog
is where the first two are, behind an account.

### Can the maintainer's Mac train it? (`tools/recite-t0/mac_train_bench.py`)

The model's author published the whole training pipeline and `model.pt`
(MIT), written for an NVIDIA card. One training step of that code (forward,
CTC loss, backward, AdamW; random input shaped as 5 s windows) on the M2
Pro, torch 2.15:

| Device | Batch | Per step | Audio trained per hour |
|---|---|---|---|
| Apple GPU (MPS) | 16–32 × 5 s | 0.33–0.65 s | **~245 h** |
| Apple GPU (MPS) | 84 × 5 s, 14 × 30 s | fails: macOS stops a GPU job that holds the screen up ("Impacting Interactivity") | — |
| CPU | 84 × 5 s | 6.6 s | 63 h |

The author's run saw ~24,000 h of audio in ~1.5 days (~670 h per hour) on
an RTX 5070 Ti Laptop: the Mac is about a third of that. From scratch that
is four days; continuing from `model.pt` with a few thousand hours of
audio is a night or two. CTC runs on the Apple GPU. Not measured: real
batches with the loader's augmentation, long āyahs, heat over hours.
`train.py` picks CUDA or CPU only and needs a small change for MPS.

**And the home server** (Debian 13, i7-8750H, GTX 1060 Max-Q 6 GB, 31 GB
RAM, 763 GB free; torch 2.6.0+cu124 in `~/recite-bench`, the same step):

| Precision | 16 × 5 s | 32 × 5 s | 64 × 5 s | 14 × 30 s |
|---|---|---|---|---|
| fp32 | 320 h/h | 344 h/h | **358 h/h** | 264 h/h |
| fp16 autocast | 185 h/h | 210 h/h | 221 h/h | 90 h/h |

About 1.4 × the Mac, half the author's laptop; half precision is slower on
this card, so the config's `precision` goes to fp32. It runs the training
code unchanged (CUDA), is always on, and has the disk for tlog. The card
reached 76 °C in a hundred seconds: hours of it are unmeasured.

### Training set-up on the home server (2026-12-05, `tools/recite-train/`)

The maintainer's decision: train our own model from this one, on whatever
data serves Recite, the training set never published.

- The author's pipeline runs on the Dell unchanged but for three small
  patches (start from `model.pt`; no Warsh text needed without Warsh
  reciters). **Smoke test passed end to end**: download, prepare, train,
  export, and sherpa-onnx = PyTorch on 10 of 10 clips.
- `config/mihrab.yaml`: Ḥafṣ only, fp32, batches of 200 s, lr 1e-4, 3
  epochs, starting from the published weights.
- EveryAyah (38 reciters, 255,559 files) and Iqra'Eval are downloading;
  prepare and a three-minute trial follow by themselves.
- Progress goes to Telegram through the server's own update bot: each
  stage's start and end, and an hourly line during training.
- tlog: the maintainer logged in on the server and its terms are
  accepted. All 351 usable shards (~340k phone recordings, ~58 GB) are
  queued after the studio download; prepare checks every clip's label
  with the published model and drops those that do not match, as the
  author did. The 60 shards of `eval_tlog.py`'s test set are never
  trained on.
- **Training on what the app feeds the model** (`tools/recite-train/src`):
  - *Windows cut mid-word.* Every training clip's letters are placed in
    time by the published model (CTC forced alignment); a window of 2.5–6 s
    is cut between two letters and labelled with only the letters inside.
    Where to cut was measured on 134 windows: 0.16 s after a letter's
    mark agrees best with what the model hears in the window (the mark
    comes late in a letter's sound). The disagreements left are mostly the
    endings it invents — "ولا الضالين", "أحد", "تخسرون" — which is what
    the windows are there to teach away. 0.6 h of windows per hour of
    audio.
  - *Clips of only the room, labelled with nothing*: a phone recording's
    quiet before its first letter (0.4 s short of the model's mark), or
    synthetic noise and mains hum at −70 to −30 dB. 0.03 h per hour.
  - *RetaSy* split by speaker: a quarter of the known speakers and all
    unknown ones are a test set, never trained on; the rest train when
    the published model's transcript is near the āyah.
  - Ordinary people raised from 25 % to 40 % of each epoch's audio.
  - A smoke run of the changed training loop passed on the server
    (windows, noise clips with empty labels, CTC).
- **The data (prepare, 2026-12-05):** 447,962 training clips, 1,675 h —
  38 studio reciters, Iqra'Eval 15,422 clips, tlog 201,104 clips (472 h;
  122,739 dropped because the audio did not match the text around its
  label, 29,089 relabelled to a neighbouring āyah or with a basmala),
  RetaSy 2,513 clips (2.7 h; 848 dropped). RetaSy's test set: 1,904 clips
  of speakers never trained on. Validation 2,839 clips, 9.5 h.
- **Training started 2026-12-06 ~03:50** on the Dell, from the published
  weights. Per epoch ~3,100 h of audio: 1,678 h of clips (ordinary people
  40 %), 897,137 windows cut mid-word from 420,914 aligned clips, 62,498
  clips of only the room (49,918 of them a phone recording's real quiet).
  All 443,779 clips aligned; none failed. 3 epochs, 255,735 steps;
  **ETA ~58 h** (~165 h of audio per hour: the card holds 95 °C and runs
  at ~1.1 GHz of its 1.67). Loss per letter 0.8–1.0 in the first
  hundreds of steps.
- Two trials before it: the first ran out of memory on 2 batches at
  200 s batches; the second failed every batch after the first failure.
  Causes: tempo augmentation slowed 4-minute āyahs to 5 minutes, and the
  author's out-of-memory handler freed memory inside the except block,
  where the traceback still held the batch. Fixed (`apply_mihrab_oom.py`),
  batches 150 s; the third trial had 2 skipped batches in 500 steps and
  recovered from both. Crop windows now decode only the window. A few
  tlog files are unreadable and are skipped.
- **The first run stopped at step 13,600 (08:18)**: an item with almost
  no audio gave CTC an input length of −1 (`apply_mihrab_short.py`).
  **And it was making the model worse.** The published model and ours
  (best of 13 validations) on the same validation set, letter error:

  | | Published | After 13,600 steps at lr 1e-4 |
  |---|---|---|
  | All (2,839 clips) | 2.88 % | 3.25 % |
  | Studio (1,156) | 0.22 % | 0.42 % |
  | Iqra'Eval (658) | 2.89 % | 3.20 % |
  | tlog (1,025) | 7.29 % | 7.99 % |

  The published run ended at lr 8e-6 (cosine to 2 % of 4e-4); 1e-4 threw
  it out of its minimum. Restarted 11:50 from the published weights at
  **lr 2e-5, 2 epochs**. The first run is kept in
  `runs/mihrab-lr1e-4-stopped`. The validation is whole clips: it cannot
  show what the windows teach; the Mac's follower tests do.
- **The validation set is not a fair judge.** At lr 2e-5 it still read
  3.15–3.27 % against the published 2.88 %, so the errors were split
  (`diagnose.py`, a third of validation, on the CPU): ours has fewer
  *wrong* letters (tlog 1.55 % against 2.29 %) and is better on
  Iqra'Eval (2.59 % against 2.78 %), but *misses and adds* more on tlog
  (4.59 / 1.67 % against 3.54 / 1.13 %). Putting the published BatchNorm
  statistics back changes nothing. tlog's labels were chosen by matching
  the published model's own transcripts (which āyah, whether a basmala
  was said), so that set favours it.
- **The fair tests, step 3,514 (1.5 h into the restarted run) against
  the published model** (`cmp_runner.py`: word ends from the published
  model for both):

  | | Published | Step 3,514 | Step 15,000 | Step 25,301 | Step 35,310 | Step 45,641 | Step 56,306 | Step 66,292 | Step 76,311 | Step 87,000 | Step 98,328 | Step 110,507 | Step 114,000 | Step 130,502 | Step 146,484 | Step 157,000 (best) | Step 162,475 | Step 169,604 (last) |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
  | Studio, words heard (708) | 99.6 % | **100.0 %** | **100.0 %** | 99.9 % | **100.0 %** | **100.0 %** | **100.0 %** | 99.9 % | **100.0 %** | 99.9 % | **100.0 %** | **100.0 %** | **100.0 %** | **100.0 %** | **100.0 %** | **100.0 %** | **100.0 %** | **100.0 %** |
  | Studio, delay median / 90 % | 0.41 / 1.16 s | 0.32 / 0.84 s | 0.30 / 0.76 s | 0.30 / 0.73 s | **0.28** / 0.68 s | **0.28** / 0.72 s | **0.28 / 0.64 s** | 0.30 / 0.71 s | **0.28** / 0.66 s | **0.28** / 0.68 s | **0.28** / 0.68 s | **0.28** / 0.67 s | **0.28 / 0.64 s** | **0.28** / 0.68 s | **0.28** / 0.68 s | **0.28** / 0.67 s | **0.28** / 0.68 s | **0.28** / 0.68 s |
  | Studio, unsaid word heard / stops | 0 of 32 / 2 | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** | 0 of 32 / **0** |
  | Maintainer, words heard (348) | 95.4 % | 95.7 % | **96.0 %** | **96.0 %** | 95.7 % | **96.0 %** | **96.0 %** | **96.0 %** | **96.0 %** | **96.0 %** | **96.0 %** | **96.0 %** | **96.0 %** | 95.7 % | **96.0 %** | **96.0 %** | 95.7 % | **96.0 %** |
  | Maintainer, delay median / 90 % | 1.0 / 2.5 s | 0.64 / **2.1 s** | 0.68 / **2.1 s** | 0.64 / **2.1 s** | 0.64 / **2.1 s** | 0.66 / 2.2 s | **0.60 / 2.1 s** | 0.64 / 2.3 s | 0.62 / **2.1 s** | 0.68 / **2.1 s** | **0.60 / 2.1 s** | 0.64 / **2.1 s** | 0.64 / **2.1 s** | 0.64 / **2.1 s** | 0.68 / 2.2 s | 0.68 / **2.1 s** | 0.64 / **2.1 s** | 0.62 / **2.1 s** |
  | Maintainer fast (99) | **97.2 %** | 94.4 % (يره, 99:7) | **97.2 %** | **97.2 %** | 94.4 % (زلزلت, يره) | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** | **97.2 %** |
  | RetaSy held-out, *correct* (229 clips) | **99.4 %** | 99.0 % | 99.3 % | **99.4 %** | 99.1 % | 99.3 % | 99.1 % | 99.1 % | 99.1 % | **99.4 %** | 99.3 % | **99.4 %** | **99.4 %** | **99.4 %** | **99.4 %** | 99.3 % | **99.4 %** | **99.4 %** |
  | RetaSy held-out, *vowel mistakes* (252) | 91.3 % | 89.1 % | 91.0 % | 92.1 % | 91.4 % | 91.8 % | 91.9 % | 93.0 % | 92.2 % | **93.5 %** | 92.9 % | 93.0 % | 93.2 % | 93.0 % | 93.1 % | 93.2 % | 93.0 % | 93.1 % |
  | RetaSy held-out, *not Qur'an* (50) — should be low | 12.5 % | 10.3 % | 12.1 % | 11.6 % | 13.4 % | 12.9 % | **9.5 %** | 9.9 % | 10.8 % | 12.5 % | 11.2 % | **9.5 %** | 10.8 % | 10.3 % | 11.6 % | 10.8 % | 10.8 % | 10.3 % |
  | RetaSy held-out, *another āyah* (33) — should be low | 16.8 % | **14.5 %** | **14.5 %** | **14.5 %** | **14.5 %** | **14.5 %** | **14.5 %** | **14.5 %** | **14.5 %** | 16.0 % | **14.5 %** | 16.0 % | 16.0 % | 16.0 % | 16.0 % | 16.0 % | **14.5 %** | **14.5 %** |
  | RetaSy held-out, unlabelled (1,215) | 77.5 % | 74.2 % | 76.1 % | 76.1 % | 76.0 % | 77.0 % | 76.6 % | 76.4 % | 76.9 % | 77.7 % | 77.4 % | **77.9 %** | 77.5 % | 77.1 % | 77.7 % | 77.5 % | 77.2 % | 77.5 % |

  The windows did what they were for: words light up a third sooner, on
  studio and on the maintainer's voice. On learners it hears a little
  less of everything, of what was said and of what was not. Early: 2 %
  of the run, the learning rate just warmed up.
- **Step 15,000** (2026-12-07, 9 % of the run; exported on the server's
  CPU, int8 parity 8/8): what step 3,514 lost on learners and on fast
  recitation has come back — the fast surah is level with the published
  model, the correct and vowel-mistake clips within 0.3 points — and it
  keeps the speed: words light up 0.1 s sooner on studio audio and a
  third sooner on the maintainer's voice, with no stops on clean audio.
  Not yet better than the published model everywhere: learners' correct
  clips 99.3 % against 99.4 %, and "not Qur'an" heard at 12.1 % against
  12.5 % is level rather than lower. The run is at step 22,200 of
  170,490, ETA about 82 h: the trainer's own estimate implies 30 steps
  a minute, against 40 at the start. Why is not yet known; it logs a
  batch skipped for GPU memory now and then.
- **Step 25,301** (2026-12-07): the first snapshot at least as good as
  the published model on every line that matters for shipping — learners'
  correct clips level (99.4 %), their vowel-mistake clips better, less of
  "not Qur'an" heard, the maintainer's voice and the fast surah as at
  15,000, and the speed kept. Studio words 99.9 % against 100.0 % at
  15,000 (one word of 708). It passes the shipping rule of
  `docs/quran-recite-uses-plan.md` §1.2 and is staged as version 1
  (`release-maps/recite-v1/`, untracked: weights, tokens,
  `recite-model.json`, `NOTICE`). Not published.
- **Steps 130,502 and 146,484** (2026-12-09, the run at step 148,800 of
  170,490, about 11 h left): no further gain, and no loss beyond the
  noise between snapshots. 146,484 has the best vowel-mistake line so far
  (93.9 %) and 130,502 the least "not Qur'an" heard (5.4 %); learners'
  correct is 99.3 % and 99.4 % against 99.5 % at 110,507 and 114,000.
  Neither passes the shipping rule: "another āyah" is still 16.9 % against
  the published 16.8 %, and 130,502 is also under on learners' correct
  and on the maintainer's words (95.7 %). The learning rate is near zero
  now, so the final model should sit where these do.
- **The follower's numbers, swept for step 169,604; δ 1.0 → 0.5; model v2
  staged** (2026-12-10). With the model's answers kept on disk
  (`tools/recite-t0/cmp_cached.py`) each setting of the follower costs
  2½ minutes, so 90-odd were run: one number at a time, then the ones that
  mattered together. Tuned on all of RetaSy's clips (373 correct), judged
  on the 229 held out, the studio set, the maintainer's four recordings and
  the missed-āyah gate.
  - *Do nothing:* edge 0.4–1.2 s, "elsewhere" 0.4–0.6, skip −3 to −6,
    repair 0.7.
  - *δ (the filler's cost)* is the one that helps without a price. Held
    out, 0.4 s hop, against the shipped model (25,301 at δ 1.0):

    | | Shipped | 169,604, δ 1.0 | δ 0.6 | **δ 0.5** | δ 0.4 |
    |---|---|---|---|---|---|
    | Correct / vowel mistakes | 99.4 / 92.1 % | 99.4 / 93.1 % | 99.4 / 93.0 % | **99.4 / 92.8 %** | 99.4 / 92.4 % |
    | Not Qur'an / another āyah (low = good) | 11.6 / 14.5 % | 10.3 / 14.5 % | 9.5 / 13.0 % | **10.3 / 13.0 %** | 9.9 / 13.0 % |
    | Maintainer heard, fast surah | 96.0, 97.2 % | 96.0, 97.2 % | 96.3, 97.2 % | **96.0, 97.2 %** | 96.0, 97.2 % |

    At the 0.2 s hop fast phones use: shipped 99.7 / 92.4 %, 12.1 / 14.5 %,
    fast surah 94.4 %; δ 0.6 → 99.5 / 93.0 %, 11.2 / 16.0 %, 94.4 %;
    **δ 0.5 → 99.5 / 93.4 %, 9.9 / 14.5 %, 97.2 %.** 0.6 is a shade better
    at the slow hop and worse at the fast one; 0.5 is at least the shipped
    model on every false-hearing row at both, so 0.5. These are a few words
    each way (33 and 50 clips): the direction held on both sets, the size
    is not to be leaned on.
  - *A looser word threshold (0.5) with three words to jump* halves the
    studio delay (0.13 s from 0.28 s) and hears more of learners (correct
    99.4 → 99.8 % with short τ 0.4, vowel mistakes 95.2 %), but hears more
    of what is not Qur'an: 12.1 % held out against 10.3 %. **Not taken**:
    it is a different trade (quicker and more forgiving against stricter),
    for the maintainer to choose, and fast phones already have the delay
    from the 0.2 s hop. Requiring both letters of a two-letter word did
    not rescue it (correct fell to 99.2 %).
  - *τ, short τ, the threshold above 0.6, confirm 3 alone:* each trades
    heard words for false ones about one for one.
  - **§1.2's rule, v2 against v1** (169,604 at δ 0.5; 0.4 s hop): studio
    100.0 % heard (≥ 99.9), unsaid 0 of 32, stops 0; maintainer 96.0 % (=),
    each recording within a point (100 / 91.0 / 99.1 / 97.2; v1 100 /
    90.2 / 100 / 97.2);
    fast surah 97.2 %; delay 0.28 s and 0.64 s (0.30, 0.64); held-out
    correct 99.4 %, not Qur'an 10.3 %; the export's parity 8 of 8 with the
    int8 letter error equal to fp32's. Passes. The missed-āyah gate passes
    at both hops (0.2 s: one clean āyah of 130 marked, the shipped model
    two). **One thing is not better:** starting anywhere on a page, Minshawi
    67:3 is found after 4.4 s, not 3.6 s (7 of 10 within 4 s, the shipped
    model 8); none found wrongly, page turns the same (5 of 6).
  - Staged, not published: `release-maps/recite-v2/` (model, tokens,
    manifest with follower 2, NOTICE). The app pins it
    (`reciteSource.ts`, `data-recite-v2`), `DELTA` is 0.5 and
    `FOLLOWER_VERSION` 2, the follower's six fixtures are remade from the
    new model and the TypeScript port gives the Python's answers on them.
    **`data-recite-v2` must be published before this is pushed or
    released**: until then the pinned files do not exist.
- **Training finished; the learners' rows put right; step 169,604 chosen**
  (2026-12-10). The run ended at step 169,604 of 170,490 (final letter
  error 2.88 %; the lowest, 2.76 %, at step 157,000, `best.pt`).
  **A fault in this table, found and mended:** from step 76,311 on, the
  RetaSy rows had been run on all 373 "correct" clips, not on the 229 of
  the speakers held out of training (the check's script had lost
  `RETASY_ONLY`), so nine columns were scored on another set than the
  published model, part of it speakers the model had trained on. That
  flattered "not Qur'an" (5–7 % where the held-out figure is 10–12 %) and
  moved "another āyah". All of them are rerun held-out above; the earlier
  notes' figures for those steps are the old, wrong ones.
  On the held-out set **the last step, 169,604, is the model**: correct
  99.4 %, vowel mistakes 93.1 %, not Qur'an 10.3 %, another āyah 14.5 %,
  unlabelled 77.5 % — every row at least the published model's and at
  least the shipped model's (step 25,301: 99.4 / 92.1 / 11.6 / 14.5 /
  76.1 %), with words lighting up in 0.28 s on studio audio. Step 162,475
  is level but for not Qur'an (10.8 %). `best.pt` (157,000) and every
  snapshot from 87,000 to 157,000 hear another āyah more (16.0 %) than the
  shipped model. Averages of the last four and eight checkpoints, and of
  five spread over the last 23,000 steps, were tried: none better than the
  last step itself (10.8 / 14.5, 11.6 / 16.0, 11.6 / 16.0).
- **Steps 98,328, 110,507 and 114,000** (2026-12-09, the run at step
  118,000 of 170,490, about 29 h left; exported on the server's CPU, int8
  parity 8/8 each): the best learners' correct clips yet (99.5 % at
  110,507 and 114,000, published 99.4 %), the least "not Qur'an" heard
  (5.6 % at 110,507), studio 100 % with the quickest 90 % (0.64 s at
  114,000). None passes the shipping rule on every line: "another āyah"
  is 16.9 % against the published 16.8 % at 110,507 and 114,000, and at
  98,328, where it is 16.0 %, learners' correct clips are 99.3 %. Step
  25,301 stays the staged version 1. (Bold in the table marks the best of
  each row, recomputed with these columns.)
- Fixed on the way: the hourly progress line never ran (a quoting fault,
  and systemd calls a running oneshot service "activating", not
  "active"); the heat guard had the same blind spot.
- The GPU holds 95–96 °C under load and slows itself at 99 °C; the
  maintainer's call is to let it. One of the laptop's two fans reads
  0 RPM.
- The maintainer's four recordings are kept on his Mac as a private test
  set (`~/recite-t0/own`), never committed, never trained on.
- The real run has not been started.
- **Step 35,310** (2026-12-07, 21 % of the run; int8 parity 8/8): not
  better than 25,301, which stays the model to publish. Studio audio is
  faster still (median 0.28 s) with nothing lost, but the maintainer's fast
  recitation drops back to 94.4 % (99:1 زلزلت and 99:7 يره unheard), learners'
  correct clips to 99.1 %, and "not Qur'an" heard rises to 13.4 %. Run at
  step 39,500 of 170,490, ETA about 75 h; GPU at 95 °C and 100 %.
- **Steps 45,641 and 56,306** (2026-12-07, 27 % and 33 % of the run; int8
  parity 8/8 each): neither replaces 25,301. Both hear all of the studio
  set and the maintainer's fast surah again. 56,306 is the fastest yet —
  0.60 s median on the maintainer's voice, 0.64 s at the 90th percentile on
  studio — and hears "not Qur'an" least (9.5 %, the published model 12.5 %),
  but learners' correct clips fall to 99.1 % against 99.4 %, which is under
  the published model and so outside the shipping rule. 45,641 sits between.
  Validation letter error has drifted to 2.88–3.06 % (the published model
  2.88 % on a set that favours it). Run at step 57,400 of 170,490, ETA about
  65 h.
- **Step 66,292** (2026-12-08, 39 % of the run; int8 parity 8/8): does not
  replace 25,301. Level with it on the studio set (99.9 %, 0.30 / 0.71 s, no
  stops) and on the maintainer's voice (96.0 %, the same 14 words missed,
  fast surah 97.2 %), but slower at the 90th percentile there (2.31 s
  against 2.11 s). On learners: the best vowel-mistake score yet (93.0 %,
  25,301 92.1 %, the published model 91.3 %) and less "not Qur'an" heard
  (9.9 %), but correct clips stay at 99.1 % against 99.4 %, under the
  published model and so outside the shipping rule, and unlabelled clips
  are at 76.4 % (published 77.5 %). Validation 2.90 % at step 69,000;
  at step 74,900 it is 2.85 %, the first reading under the published
  model's 2.88 % (on a set that favours it), ETA about 55 h.
  Run at step 69,200 of 170,490, lr 1.31e-5, ETA about 58 h; GPU at 95 °C,
  100 %, 1.27 GHz; a batch skipped for GPU memory now and then.
- **Steps 76,311 and 87,000** (2026-12-08, 45 % and 51 % of the run):
  neither replaces 25,301. 87,000 is the first snapshot since 25,301 back at
  the published model's 99.4 % on learners' correct clips, and it is the best
  yet on their vowel mistakes (93.7 %) and on unlabelled clips (78.8 %,
  published 77.5 %), with "not Qur'an" heard about half as often (6.7 %
  against 12.5 %). But it hears another āyah more often (16.9 % against
  25,301's 14.5 % and the published 16.8 %), and the maintainer's voice is a
  little slower (median 0.68 s against 0.64 s), so it is not at least as
  good on every line. 76,311 has the fastest studio words (0.28 / 0.66 s)
  and the least "not Qur'an" (6.3 %), but learners' correct clips at 99.2 %.
  Validation letter error 2.84–2.94 % (published 2.88 %). Run at step 95,500
  of 170,490, lr 8.4e-6, ETA about 43 h; GPU at 95 °C, 100 %.

### In a browser: Mihrab Web, Windows and Linux (2026-12-08)

The same contract as `MihrabReciteModule.kt` in `desktop/web/shims/recite.js`
(microphone through an AudioWorklet, its processing off; a windowed-sinc
resampler to 16 kHz; the ring, hops, per-pause rule and loudness of the
Kotlin) and `reciteWorker.js` (`src/quran/recite/fbank.ts`, held to the
Python fixture to 1e-3 like the Kotlin; onnxruntime-web 1.31.1, one thread).
Mihrab Web carries the model beside the site; the desktop downloads it.

Measured on the Mac in Playwright's Chromium, Minshawi's al-Mulk 1–5 (60
words) played into a fake microphone:

| | 48 kHz (resampled) | 16 kHz |
|---|---|---|
| Words heard | 57 of 60 | 57 of 60 |
| Model load | 0.30 s | — |
| Benchmark (2 s window) | 0.084 s — live | — |
| Longest the page's thread was blocked | under 50 ms (no long task) | — |

- **Parity with the phones' reference**: three 5 s windows scored by the
  worker and by `plain_ort.py` — the same top letter in 372 of 372 frames;
  the largest difference, 1.35 log units, in letters far from the top
  (int8 kernels compiled for WebAssembly round differently).
- **The three missed words are the follower's, not the browser's**: the
  Python reference on the same file hears 60 of 60 with its hops at 0.2–0.35 s
  past the start, and misses the same three (67:3 من فطور, 67:4 ثم — across
  an āyah's end) with them at 0.05–0.15 s. Where the 0.4 s hops fall
  decides it. A weak spot for the follower, on phones too.
- The desktop app (`steps-recite.js`): the model through the download
  manager, then followed. Electron reads a fake microphone's file only with
  the audio service in-process (the switches in `desktop/MAINTAINING.md`).

### Twice as often (2026-12-08)

A word lights up when two hops in a row hold it, so most of the delay is
the hops. With the shipped model (25,301), the same follower, hops every
0.2 s against 0.4 s (`RECITE_HOP`):

| | 0.4 s | 0.2 s |
|---|---|---|
| Maintainer, delay median / 90 % | 0.64 / 2.11 s | **0.36 / 1.83 s** |
| Maintainer, words heard / fast surah | 96.0 % / 97.2 % | 96.0 % / 94.4 % |
| Studio, delay median / 90 % | 0.30 / 0.73 s | **0.0 / 0.40 s** |
| Studio, words heard / stops | 99.9 % / 0 | 99.2 % / 1 |
| RetaSy held-out: correct / vowel mistakes | 99.4 / 92.1 % | 99.7 / 92.4 % |
| RetaSy held-out: not Qur'an / another āyah (low = good) | 11.6 / 14.5 % | 12.1 / 14.5 % |
| RetaSy held-out: unlabelled | 76.1 % | 77.6 % |

The maintainer found it noticeably better on his phone. Shipped as
`FAST_HOP_S` for phones whose benchmark is under `FAST_MAX_S` (0.05 s per
2 s window); slower phones keep 0.4 s. Which rate a phone chose is in
`adb logcat -s MihrabRecite` ("a window every … ms") — not yet read on
the maintainer's phone.
Also tried, at 0.4 s: taking a word in one hop when its last letter is
0.3 s inside the window (`RECITE_SETTLE=0.3`): 0.52 / 1.80 s on the
maintainer's voice and 0.28 / 0.58 s on studio. Not combined with 0.2 s
yet, and not built.

### Not verified

- A quiet (night) recitation — not recorded. A second voice, a woman's or a
  child's voice, another phone's microphone, a noisy room.
- Real ḥadr. Deliberate restarts of an āyah (going back is in rule 7 but no
  recording exercised it).
- A real slower phone; battery; the app's own decoder (`plain_ort.py`) on
  the phone — the bench used sherpa-onnx's library.
- iOS: the runtime's size there (`onnxruntime-c` / `-objc`), and speed.
- In a browser: a real microphone (only a fake one, playing a file); Safari
  and Firefox; a phone's browser and its speed; Windows and Linux on their
  own machines (the desktop check ran on the Mac).

### Commands run and their result

- `eval_tiny.py`, `stream_sim.py`, `plain_ort.py`, `inspect_sim.py` as above.
- `onnxruntime-android-1.32.0.aar` read from Maven Central (metadata, sizes).
- `bench.c` built with NDK 27.1 against sherpa-onnx v2.0.3's arm64 C
  library; run on the Pixel 10 Pro from `/data/local/tmp/recite` (all
  cores at 1, 2, 4 threads; `taskset 3`; `taskset 4`), the folder removed
  afterwards. Nothing was installed.
- `own_follow.py` on the four recordings, before and after rule 7, and
  with a 0.8 s hop; `stream_sim.py` re-run on the studio set after rule 7.
- Second round: the four recordings copied again with the maintainer's
  leave, and deleted again. `own_follow.py` and `stream_sim.py` with
  `RECITE_FORCED=1` at `RECITE_TAU` 0.2, 0.15, 0.1; with `RECITE_SETTLE=0.5`;
  with `RECITE_WINDOW=3` (own voice only). `RECITE_FORCED=0` is the first
  round's follower.
- Third round: `hf download RetaSy/quranic_audio_dataset --repo-type
  dataset` (1.2 GB, in `~/recite-t0/data/retasy`); `retasy_eval.py 800`
  scored and with `RECITE_FORCED=0`, before and after the three fixes;
  `stream_sim.py` and `own_follow.py` after them.

## Build (docs/quran-recite-build.md)

### E1 — the missed-āyah rule — 2026-12-07 — pass

`tools/recite-t0/marks_gate.py` with the published model (step 25,301):
the follower of `stream_sim.py` on the studio passages (two reciters) and
the maintainer's four recordings, each word heard or not, then each āyah
marked by two rules.

| | Clean āyahs | Marked missed | |
|---|---|---|---|
| Old rule (any unheard word) | 130 | 2 | 1.5 % |
| E1 (a lone unheard word between heard ones is taken) | 130 | **0** | **0.0 %** |

p585 (80:20–23 skipped on purpose): all four marked missed under both
rules. Gate (< 2 % clean, every skip marked): **pass**. Two words were
"taken" in all of it.

### T4a — letters and expected words — 2026-12-07 — done

`src/quran/recite/{constants,letters,expected}.ts`. Every surah's expected
words hash-equal to `eval_tiny.expected_words`
(`tools/recite-t0/export_letters.py` → `__tests__/fixtures/recite/letters.json`);
each expected word carries its counted-word position (37:130's two-token
word is one position). `textWords.ts` exports its joins table for this.

### T4b — the scorer and the follower — 2026-12-07 — done

`src/quran/recite/{forced,follow}.ts`, ported from `forced.py` and
`stream_sim.follow`. The Python follower gained `start_anywhere` first
(uses-plan E3: until the first word is heard the portion is searched every
hop), so the port has a reference for it.

Fixtures (`tools/recite-t0/export_vectors.py`, published model, Hani
ar-Rifai from EveryAyah — a reciter the model never saw; nothing of the
maintainer's recordings): every hop's log-probabilities, one byte each
(steps of 1/16, floored at −15.94), 1.1 MB for all five.

| Case | Words | Hops | Heard | What it shows |
|---|---|---|---|---|
| ikhlas | 15 | 40 | 15 | clean |
| fatihah | 29 | 107 | 29 | clean, al-Fātiḥah 1 is the basmalah |
| mulk-skip | 60 | 126 | 42 | 67:3 left out: its 18 words passed, found at 67:4 at 24.4 s |
| ikhlas-again | 15 | 78 | 15 | recited twice: followed back to the start at 18.4 s |
| mulk-anywhere | 60 | 113 | 40 | page begun at 67:3: found at 2.8 s; 67:1–2 neither heard nor passed |

The one-byte rounding changes no decision against float32 on any case.
`__tests__/reciteFollow.test.ts`: the port hears the same words at the same
hops, passes, stops and relocates as the Python on all five — the scorer
is covered through it (a scorer that differed would change a decision).

Speed: 126 hops in 0.46 s under Node on the Mac (≈ 3.7 ms a hop with the
fixture decoding). The budget is 8 ms a hop on the phone under Hermes;
that is measured in T3, in the app's release build.

### T4c — the marks — 2026-12-07 — done

`src/quran/recite/marks.ts`: rule E1 as measured by `marks_gate.py` —
heard / taken / muted / hidden / peeked per word, knew / missed /
unchecked per āyah; a jump over silence is never taken; start anywhere
leaves the words before the first heard one unbegun. On the fixtures: clean
al-Fātiḥah has no muted word; with 67:3 left out exactly its 18 words are
muted. `__tests__/reciteMarks.test.ts`.

### T5 — the session — 2026-12-07 — done

`src/quran/recite/session.ts` (the state machine of build §3.7, engine and
clock injected) and `sessionStore.ts` (the installed session and
`useReciteSnapshot`; nothing is installed until the native engine exists,
so nothing can open a microphone). `__tests__/reciteSession.test.ts`, 16
cases with a fake engine and clock and the follower's fixture windows:
no model / permission denied, blocked / load failure / microphone busy;
a clean al-Ikhlāṣ (all four āyahs knew, span done, idle after 4 s,
unloaded after 60 s); 67:3 left out → missed, the rest knew; a page
begun at 67:3 (finding → listening, 67:1–2 unchecked); pause on the sheet;
a call (resumable from its word for an hour); background unloads at once;
6 s of silence with the text hidden is stuck, with it shown is not; two
minutes of silence ends it; half an hour untouched asks; "I said it"; a
peek misses its āyah; the place moved under the session keeps its word.

One addition to T0's numbers: `SPEECH_REF_FLOOR` (RMS 0.02). The Python
took its loudness reference from the whole clip; live, before the first
word, the reference would be the room and the room would count as speech.
To be checked on the phone in T3 against real microphone levels.

Full suite: 12,084 passed.

### T1 — the model's download — 2026-12-07 — done (mirror not published)

`src/quran/recite/reciteSource.ts` pins the four files (manifest, tokens,
NOTICE, model — 18.9 MB) at the mirror tag `data-recite-v1`;
`reciteStore.ts` is the download manager's job `kind: 'recite'` (each file
only if missing as pinned; the manifest must name this app's follower
version and tokens, else "for a newer Mihrab"), presence from a marker
written after every pin passed (no 19 MB hash per launch), delete, and the
capability rule (≤ 0.25 s → live, ≤ 1 s → per pause, else no; kept per app
version under `mihrab.recite.capability.v1`, STAYS). Three strings in all
13 locales (`downloads.recite`, `recite.downloadDone`, `recite.newerModel`).
`__tests__/reciteStore.test.ts`: the pins against the real files, the
manifest check, the capability rule.

Not yet done: nothing offers the download (that is T6's first sheet), and
the mirror release does not exist — the maintainer publishes it (M1). Until
then a download answers "could not reach".

Full suite: 12,093 passed.

### T2 + T3 (Android) and the first of T6 — 2026-12-07 — on branch `recite`

`MihrabReciteModule.kt` (microphone: `VOICE_RECOGNITION`, 16 kHz float,
a 6 s ring; a hop every 0.4 s: features, ONNX Runtime, the
log-probabilities and the window's loudness per 100 ms to JavaScript; per
pause on a slow phone; audio focus lost → interrupted; 10 s of exact
silence → said so). `recite/ReciteFbank.kt` matches `plain_ort.fbank` to
under 1e-3 on every value (contract-tests/kotlin, `ReciteFbankTest`).
`RECORD_AUDIO` in a debug-only manifest; release builds get it in T14.
`onnxruntime-android` 1.32.0.

Hifz review: a microphone beside "Show the text" (debug builds only,
`reciteAvailable()`); the āyahs the session decides are revealed and
marked as a tap would mark them, never one the reader marked by hand; the
portion's last word opens the grade sheet. Strings in all 13 locales.

On the emulator (arm64, Apple Silicon): the module loads the 18.9 MB model,
a window arrives every 0.4 s, **a 5 s window takes 30–40 ms** (features and
model). The emulator's microphone gives exact digital silence even with
host audio on, so no recitation reached it: **a real-voice test is still
to do, on the Pixel.** What the silent run did show, fixed:

- silence before the reciter has begun no longer counts as stuck (it had
  marked āyah 1 missed);
- ten seconds of exact silence shows "No sound is coming from the
  microphone."

**Telemetry.** ONNX Runtime's Android build carries Microsoft's 1DS
telemetry. Creating its environment logs "Android telemetry is unavailable
because the 1DS Java HttpClient was not initialized" — the app never
initialises that client, so nothing can be sent — and the module then
calls `setTelemetry(false)`. To be confirmed on the phone with a network
capture before T14.

Debug builds log each window's letters and loudness
(`adb logcat -s ReactNativeJS | grep recite`) — text only, never audio.

Full suite: 12,095 passed.

### T6 rest, T7, T7a — 2026-12-07 — built on `recite`, device test at the end

**Hifz review (T6).** One grade sheet for a run heard by ear: a surah heard
to its end goes straight on to the run's next, and the sheet at the run's
end grades every sitting (`recite/hifzSittings.ts`). Hold a hidden āyah to
see it while held; with listening on it counts as missed. The microphone is
remembered (`mihrab.recite.reviewMic.v1`, STAYS): "Hide and recite" starts
it by itself. A run left before its sheet keeps what was heard as today's
unconfirmed recitation (`mihrab.hifz.unconfirmed.v1`, STAYS); the Hifz page
shows "Confirm today's recitation" (`hifz-confirm`) and grades it.

**Āyah by āyah (T7).** The header's microphone (`recite-header-mic`) listens
from the āyah at the top of the screen; heard words are lit as the recited
word is lit in playback, the word to say next is marked, and nothing is
drawn wrong while the text is shown. The eye (`recite-eye`) hides what is
still to come — each word keeps its place on the line, blank, so nothing
reflows — and words passed unheard show faint. The list keeps the āyah being
recited a third of the way down, and gives way for five seconds to a hand.
The āyah sheet pauses the microphone. Bar `recite-bar`, Stop `recite-stop`.

**Muṣḥaf (T7a).** The header's microphone listens over the page on screen
and the next, from wherever the reciter begins. The reader's own follow
(mushafReaderCore) carries the word to be said next where a recitation
played aloud carries its āyah: the page turns when the page's last word is
heard, never backward on its own, a swipe steps it aside for 30 s as it
does playback, and the āyah being recited is washed in playback's tint.
*Differs from the plan:* the wash is the āyah, not the line — the existing
layer, no change to the page surface. Every page of this muṣḥaf ends at an
āyah's end (a test now says so), so a turn never splits an āyah. A page
turned by hand moves the listening to it (start anywhere there).

**The gate (`tools/recite-t0/page_gate.py`, step 25,301).** Six page turns
(67:12→13, 55:18→19, 36:12→13; Hani ar-Rifai and Menshawi) and ten
start-anywhere cases. Word ends are aligned āyah by āyah — aligned over a
whole passage they lost their place and made every delay meaningless.

| | First run | After the two follower changes |
|---|---|---|
| Turns within 1 s | 4 of 6 | **5 of 6** |
| Turns early | **1 (12.7 s, al-Raḥmān's refrain)** | **0** |
| Started anywhere: right and within 4 s | 7 of 10 | **8 of 10** (most in 2.4–2.8 s) |
| Started anywhere: wrong place | 0 | 0 |

Gate as written (95 %): **not met** — the one late turn is 3.3 s
(Menshawi's long final madd on مبين; late is harmless, early is not) and the
two slow finds are 67:7 for both reciters (4.8 and 6.4 s, both right). Six
turns and ten starts are too few to call 95 % either way; more page-crossing
audio is the next measurement.

**Two follower changes, in the Python first and then ported** (fixtures
regenerated; a sixth fixture, al-Raḥmān 55:13–20, three refrains on one
page — 34 of 34 heard, no wrong jump):
- *Nearest copy.* When the search finds words that occur more than once in
  the portion, the copy nearest the cursor is taken, measured to its nearer
  end — the refrain just recited, not the next one ahead. This was the
  12.7 s early turn.
- *No echo jump.* A run ahead whose words are the words just recited behind
  the cursor does not carry it over unheard words.
- *A shorter first find.* Starting anywhere, before the first word, a run of
  2 words / 8 letters is enough (two hops must still agree); after that,
  3 / 10 as before.
On the studio set and the maintainer's recordings nothing changed: 99.9 % /
0.30 s and 96.0 % / 0.64 s, the same stops, exactly as before.

### T9, T8, S1/T7b — 2026-12-07 — committed on `recite`

**Test me (T9)** — `HifzTest` screen: an āyah from the held stock is read
out, the next three are listened for; a weak result offers to bring the page
back sooner. **The whole day by ear (T8)** — "Recite today's revision" on the
Hifz page opens the day's stretch with listening already on, a buzz per āyah
(two for one to look at), announced to a screen reader at the end.
**Memorise (S1)** — "Memorise from here" in the āyah sheet: listen, read,
from memory, join in fives, one retry then Again / Move on; the place is
kept (`mihrab.recite.memorise.v1`, STAYS). **The muṣḥaf from memory (T7b)**
— the eye blanks the page from the next word on, each word in its place
(per-word ink through to both native line views). **The review on the page
(D10)** — for a reader whose habit is the muṣḥaf, in Ḥafṣ, with listening on
the phone, a review opens on its first page (`recite/mushafReview.tsx`): read
over uncovered; "Hide and recite" is the eye with the microphone on (the
portion blank from the next word, the rest of the page faint); āyahs marked
by ear; the grade sheet at the portion's last word; runs, practice, the day
by ear and an unconfirmed sitting as in the cards. The header control goes
to the cards (the sitting starts afresh there). *Differs from the plan:* the
look is "Hold to see" on the bar, not a hold anywhere on the page (a hold
on a word already shows its meaning), and there are no hand marks on the
page — no cards to tap.

### iOS — 2026-12-07 — building, with ONNX Runtime from NuGet

`ios/PrayerApp/MihrabRecite.swift` + `.mm` + `ReciteFbank.swift` (the same
fbank as Kotlin, checked against the same vectors). **The runtime is not the
`onnxruntime-objc` pod**: its archive host, `download.onnxruntime.ai`, has
served a certificate for `*.azureedge.net` and 404s behind it since about
2026-11-20, and github.com/microsoft/onnxruntime has answered 404 since
2026-11-17 — Microsoft's iOS pod archives are gone, not just badly served.
Microsoft still publishes the runtime on NuGet, and
`Microsoft.ML.OnnxRuntime` (1.28.0 — see "Rechecked against the plan" below) carries the iOS
xcframework (device, simulator, Mac Catalyst). `ios/MihrabOnnxRuntime.podspec`
takes it from api.nuget.org pinned by SHA-256; the package is signed by
Microsoft Corporation and countersigned by NuGet.org, and its SHA-512 matches
NuGet's catalog (checked by hand). The Objective-C wrapper the old pod
brought is ~60 lines of Objective-C++ over the C++ API (`ReciteOrt` in
`MihrabRecite.mm`), which the Swift module finds by name through the
`ReciteScorer` protocol — so `MIHRAB_NO_ORT=1` still builds, without
listening. 

Checked: the simulator build links and builds; the same C++ calls, run on
the iPhone 17 simulator over random features of 300 frames, give
log-probabilities **identical** (max difference 0.0, T = 74) to Python's ONNX
Runtime of the same version on the Mac (1.32.0, and again on 1.28.0). *Not verified:* the app listening on an iPhone,
and the Catalyst build. Microphone permission asked via `requestPermission`
(iOS only); `NSMicrophoneUsageDescription` in Info.plist.

### T14 — the switch — 2026-12-07 — done, nothing published

`RECORD_AUDIO` moved from the debug manifest to the main one (debug manifest
deleted); `reciteAvailable()` no longer needs `__DEV__`. A capability check
runs once per app version after the first load: too slow → listening is not
offered ("This device is too slow to follow a recitation"), borderline →
heard per pause. Settings › Downloads lists and deletes the model;
Attributions credits it; the privacy policy (en + sv) has a Microphone
section; CHANGELOG Unreleased; `docs/DISTRIBUTION.md` has what each store is
told. **Published 2026-12-07:** `data-recite-v1` (the four files,
downloaded back and matching their pins). F-Droid was not asked about the
prebuilt ONNX Runtime from Maven Central: CalibRAW (1.24.2) and SDAI FOSS
(1.15.1) ship the same artifact there, and their scanner's list does not
name it. *Corrected the same day:* both are versions from before the
runtime's telemetry; 1.32.0 would not have been the same thing (below).

### Rechecked against the plan — 2026-12-07

Every section of `quran-recite-build.md` and of the uses plan §4 read again
beside the code on `recite`.

**Found and fixed: the runtime's own telemetry.** `onnxruntime-android`
1.32.0, as the plan named it, merges into the app an auto-started
ContentProvider (`ai.onnxruntime.TelemetryInitializer`), the `INTERNET` and
`ACCESS_NETWORK_STATE` permissions and Microsoft's 1DS uploader to
`mobile.events.data.microsoft.com`; the package's `Privacy.md` says telemetry
is **on by default on Android and iOS** from this line of releases, with the
platform's device id, and that the API (`setTelemetry(false)`, what the
module called) stops only "non-essential" events. It was in the merged
manifest of the debug build made earlier today, and in the iOS framework from NuGet,
where nothing turned it off at all. Maven Central's AARs were read version by
version: the provider and "OneCollector" are in 1.29.0–1.32.0 and in nothing
up to **1.28.0**; NuGet's 1.28.0 iOS framework has neither. Both platforms
now take 1.28.0 (`android/app/build.gradle`, `ios/MihrabOnnxRuntime.podspec`,
pinned; `__tests__/reciteNoTelemetry.test.ts`). After: no provider in the
merged manifest, no "OneCollector" in the APK's `libonnxruntime.so` or in the
iOS app's binary.

Measured again on 1.28.0 (its int8 kernels differ from 1.32.0's by up to 0.09
in a log-probability; every argmax the same on the check input):

| | 1.32.0 | 1.28.0 |
|---|---|---|
| Studio words heard (708) / median delay | 99.9 % / 0.30 s | 99.9 % / 0.31 s |
| Unsaid words heard / stops on clean | 0 of 32 / 0 | 0 of 32 / 0 |
| E1: clean āyahs missed (130) / p585's four | 0 / all | 0 / all (3 words taken, was 2) |
| Page turns on time / early | 5 of 6 / 0 | 5 of 6 / 0 |
| Start anywhere right in 4 s / wrong | 8 of 10 / 0 | 8 of 10 / 0 |
| iOS simulator against Python, same input | identical | identical |

**Also fixed:** R8 keep rules for `ai.onnxruntime.**` (the AAR ships none; the
plan's §1.2 asked for them); the `MihrabRecite` row in ARCHITECTURE.md §5; a
Swift check of `ReciteFbank` against the Python's features
(`scripts/contract-test-native.sh swift`, largest difference 0.00013) — the
iOS entry above said it had been checked when only the Kotlin had.

**In the plan, not built** (nine of the rows first written here were built
the same day — the next entry):

| Plan | What is missing |
|---|---|
| E9 | The moon (eyes closed: dark screen); the vibrations exist for the day by ear and screen readers |
| §4.5.3 | The fullscreen pill; the bar over the slider's place (it is drawn above the page's foot) |
| §4.5.1, §4.2 | "Recite from here" in the āyah sheet |
| §4.5.2, §4.1.1 | The two coach marks |
| E4/E5 | The pulse on the next hidden word when stuck (a line of text on the bar instead); hint as a held word |
| E8 | The download card on the Hifz page; "Needs a one-time download" when offline |
| §4.1.3 | "2 pages to come back sooner" on a run's sheet; "Go on: … ›" |
| §4.1.4 | The day's one summary with "Confirm all" (today: one grade sheet at the run's end) |
| §4.1.5 | A tap on the shown āyah playing it |
| §4.3 | The "to which āyah" question (always ten, or the surah's end); a long āyah in phrases; "Memorise" on the Hifz card; going on into the next surah |
| §4.5.7 | One line in Settings saying listening is for the Ḥafṣ text muṣḥaf / why it is absent |
| §4.2 | The āyah view carrying on into the next surah |
| §4.6, V0, T10 | Find by voice and the similar āyah named — not measured, not built |

**Differs from the plan, on purpose or not:**
- The muṣḥaf washes the **āyah** being recited, not the line (D5) — written
  down at T7a.
- The review on the page: "Hold to see" on the bar, no hand marks — written
  down above.
- Route changes are not reported on either platform (`reciteInterrupted`
  comes for a lost audio focus on Android and an interruption on iOS).
- No dev switch `mihrab.recite.enabled.v1` ever existed (it was `__DEV__`,
  then on); no `mihrab.recite.coach.v1`.
- One bar component for three hosts became three bars (`ReciteAyahsBar`, the
  review's bars, `MemoriseBar`); `ReciteButton`/`ReciteFirstSheet`/`useRecite`
  live in `ayahsRecite.tsx` and `useReviewRecite.tsx`.
- Tests the plan names that do not exist: `reciteForced.test.ts` (the scorer
  is only tested through the follower's fixtures), `reciteReview.test.tsx`
  and `reciteAyahs.test.tsx` as rendered tests (there are pure-logic tests).
  The 8 ms-a-hop budget of §3.2 was never measured on a phone.
- T12 (TalkBack/VoiceOver, largest text) and T13 (the device rows) are not
  done; they are device work.

### Nine of the plan's missing pieces — 2026-12-07 — built, not on a device

1. **The app never listens to itself** (`recite/sessionGuards.ts`): starting
   to listen stops a recitation that is playing; a recitation started while
   listening (or paused under the sheet) ends the session. Memorise, which
   does both in turns, is left alone.
2. **Not the Mac**: `mihrabRecite.ts` is null under Catalyst.
3. **iOS records only**: `.record`, `.measurement`, no options (no Bluetooth
   call mode); the audio session as it was is put back on stop.
4. **The screen stays awake** while a session is up, whatever the reader's
   own setting (the same guard).
5. **"I said it"** (E6): with the eye on in the āyah view, a tap on a word
   shown faint as not heard makes it heard (`saidItAt`). *Not on the page*
   (a tap there opens the āyah) and not in the review's cards, which do not
   draw single words — there the āyah's mark is changed by hand, as before.
6. **"Continue from āyah 7 / on page 587"** (E10): a sitting ended by a call,
   the app leaving the foreground or the screen being left is kept for an
   hour — its words heard, its place, its marks — and offered on the bar (the
   āyah view, the muṣḥaf on that page or the one before) or beside "Hide and
   recite" (a review, cards or page). One tap, never by itself; "Not now"
   turns it down; a new sitting forgets it. A review continued is no longer
   waiting on the Hifz page as unconfirmed.
7. **"Listening isn't working well here"** (E7) on every bar; in the cards'
   review, "Check by tapping instead" closes the microphone and remembers it
   off.
8. **"Still reciting?"** after thirty minutes, with Yes; a voice answers it
   too (it used to end a minute later whatever was said).
9. **"Following on page … / āyah …"**: on the muṣḥaf a page turned by hand
   keeps the reciter's page listened to beside the new one, the page is
   turned for the reciter only from the page on screen (never pulled back
   after the reader's own 30 s), and the chip goes there on a tap; in the
   āyah view the chip shows while the hand holds the list.

Tests: `reciteSession` (continue, the offer's three ends, a voice answering,
a word by its place), `reciteSessionGuards` (playback apart both ways,
Memorise exempt, the screen's hold, the Mac, iOS's category).
*Not verified:* any of it on a device; the chip's place over the bar at the
largest text size; `.record` beside the reciter's playback on a real iPhone.
