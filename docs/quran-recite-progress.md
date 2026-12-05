# Recite — progress

One entry per task of `docs/quran-recite-plan.md`.

---

## T0 — Measure (2026-12-05, in progress)

**Status.** The model, the decoder and the follower are measured on studio
recitation by two reciters the model never saw. **Still to do:** speed on a
phone (the Pixel was not connected), and accuracy on the maintainer's own
recitation. The gate is decided only after those.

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

### Not verified

- Anything on a phone: speed, memory, battery, load time.
- Real voices: the maintainer's, a whisper, fast recitation, an ordinary
  phone microphone in an ordinary room. Studio reciters are the easy case;
  the model's own card gives ~6 % letter error on real phone recordings
  against ~0.5 % on studio.
- iOS: the runtime's size there (`onnxruntime-c` / `-objc`).

### Commands run and their result

- `eval_tiny.py`, `stream_sim.py`, `plain_ort.py`, `inspect_sim.py` as above.
- `onnxruntime-android-1.32.0.aar` read from Maven Central (metadata, sizes).
- `bench.c` built with NDK 27.1 against sherpa-onnx v2.0.3's arm64 C
  library; not yet run (no phone connected).
