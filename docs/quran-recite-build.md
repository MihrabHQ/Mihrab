# Recite — the build specification

The *what* and *why* are in `docs/quran-recite-uses-plan.md` (the uses,
the rules E1–E11, every edge case) and `docs/quran-recite-plan.md` (the
first plan). This document is the *how*: every file, type, constant,
state and test, in the order they are built. Where this and the plans
disagree, the plans' behaviour wins and this document is corrected.

Read `AGENTS.md` and `CLAUDE.md` first. Progress, one entry per task, in
`docs/quran-recite-progress.md`.

**Assumed until the maintainer says otherwise** (uses-plan §7):
the work is on a branch `recite`; the stock ONNX runtime; the feature is
behind a switch that is off; the model mirror (M1) is not published, so
T1's download is tested against a local file server.

---

A smaller engine, with only what our model uses, was tried in December 2026:
[tools/ort-reduced](../tools/ort-reduced/README.md).

## 0. Ground rules for this build

1. **The Python in `tools/recite-t0/` is the reference.** `forced.py`
   (scoring), `stream_sim.py::follow` (the follower's state),
   `plain_ort.py` (features). Every constant below comes from there; a
   TypeScript port that differs from the Python on a fixture is wrong,
   whatever it looks like on a phone.
2. **Pure first.** Everything that can be pure TypeScript is, and is
   finished and tested on `main` before any native code exists:
   letters, follower, marks, session (with a fake engine and clock).
3. **One owner of the microphone.** `src/quran/recite/session.ts`. No
   screen touches the native module.
4. **Nothing stored about a sitting** except the keys in §6, all on the
   device (`STAYS`), none synced.
5. **No new dependency in JS.** Native: `onnxruntime-android` (Maven
   Central) and `onnxruntime-objc` (CocoaPods). Nothing else.

---

## 1. File map

### 1.1 New

| Path | What | Task |
|---|---|---|
| `src/quran/recite/constants.ts` | Every number of §2, one place | T4a |
| `src/quran/recite/letters.ts` | Uthmani word → model letters; tokens | T4a |
| `src/quran/recite/expected.ts` | A span of the Qur'an → expected words with their `(surah, ayah, position)` | T4a |
| `src/quran/recite/forced.ts` | Port of `forced.py`: the Viterbi scorer | T4b |
| `src/quran/recite/follow.ts` | Port of `stream_sim.follow`: the follower's state and `step()` | T4b |
| `src/quran/recite/marks.ts` | Rule E1: heard/unheard words → per-āyah *knew/missed/unchecked* | T4c |
| `src/quran/recite/session.ts` | The one state machine; owns engine, follower, timers | T5 |
| `src/quran/recite/sessionStore.ts` | `useSyncExternalStore` snapshot for screens | T5 |
| `src/quran/recite/reciteSource.ts` | Pins: manifest, model, tokens, sizes, SHA-256 | T1 |
| `src/quran/recite/reciteStore.ts` | Download job, delete, "is it here", device capability | T1, T3 |
| `src/quran/recite/ReciteBar.tsx` | The bar (all three places) | T6 |
| `src/quran/recite/ReciteButton.tsx` | The header microphone | T6 |
| `src/quran/recite/ReciteFirstSheet.tsx` | First-time sheet (download, permission) | T6 |
| `src/quran/recite/useRecite.ts` | Hooks: snapshot, per-word state for a line/āyah | T5 |
| `src/quran/recite/mushafRecite.ts` | Page logic: line of a word, turn decision, chip state | T7a |
| `src/native/specs/NativeMihrabRecite.ts` | TurboModule contract | T2 |
| `src/native/MihrabRecite.ts` | Typed wrapper; the only importer of the spec | T2 |
| `android/app/src/main/java/com/prayer_times/recite/MihrabReciteModule.kt` | Mic + engine | T2, T3 |
| `android/app/src/main/java/com/prayer_times/recite/Fbank.kt` | Features (port of `plain_ort.fbank`) | T3 |
| `ios/PrayerApp/Recite/MihrabRecite.swift` (+ `.mm`) | Mic + engine | T2, T3 |
| `ios/PrayerApp/Recite/Fbank.swift` | Features | T3 |
| `tools/recite-t0/export_vectors.py` | Fixtures: windows' log-probs and the follower's state per hop | T4b |
| `tools/recite-t0/export_letters.py` | Fixture: every word of the Qur'an as the model spells it | T4a |
| `tools/recite-t0/marks_gate.py` | E1's gate on the recordings | E1 |
| `tools/recite-t0/page_gate.py` | §4.5.8: page turns and start-anywhere | T7a |
| `__tests__/fixtures/recite/letters.json` | every word of the Qur'an as the model spells it | T4a |
| `__tests__/fixtures/recite/hops/*.json` | Per recording: hops' log-probs (float16, base64) and expected states | T4b |
| `__tests__/fixtures/recite/fbank.json` | 3 s of a test tone and its features, for native parity | T3 |
| `__tests__/recite*.test.ts(x)` | §7 | each task |

### 1.2 Changed

| Path | Change | Task |
|---|---|---|
| `src/config/mirrors.ts` | `MIRROR_TAGS.recite = 'data-recite-v1'` | T1 |
| `src/screens/QuranDownloadsScreen.tsx` | One row: "Recitation listening · 19 MB", Delete | T1 |
| `src/quran/readingSession.ts` | Nothing new: owner `hifz` exists (2026-12-06) | — |
| `src/quran/readerMarks.ts` | `recordReading` called by the session on the muṣḥaf, as a turn calls it | T7a |
| `src/screens/quran/TranslationSurahScreen.tsx` | Mic on the review bar; words from the session; the eye; recite-along | T6, T7 |
| `src/screens/QuranSurahScreen.tsx` | Session survives `navigation.replace` within a run | T6 |
| `src/quran/MushafTextPageSurface.tsx` | `recitingLine`, `hiddenFrom` props | T7a, T7b |
| `src/quran/MushafPhoneReader.tsx`, `MushafSpreadReader.tsx` | Bar in the slider's place; turn on the session's request; chip | T7a |
| `src/quran/mushaf/AyahActionSheet.tsx` | "Recite from here" in Play; session pauses while open | T7 |
| `src/screens/quran/HifzEntry.tsx`, `HifzScreen.tsx` | "Recite today's revision", "Test me", the download card, the unconfirmed line | T6, T9 |
| `src/quran/hifz.ts` | Nothing: `reviewPortion(…, missed)`, `demotePortions` exist | — |
| `__tests__/syncCompleteness.test.ts` | The keys of §6 in `STAYS` | T1, T5 |
| `android/app/build.gradle` | `implementation 'com.microsoft.onnxruntime:onnxruntime-android:1.28.0'` (not newer: telemetry from 1.29.0) | T3 |
| `android/app/src/main/AndroidManifest.xml` | `RECORD_AUDIO` — **in T14 only** | T14 |
| `android/app/proguard-rules.pro` | keep `ai.onnxruntime.**`, `com.prayer_times.recite.**` | T3 |
| `android/…/MainApplication.kt` | `MihrabRecitePackage` in `packageList` | T2 |
| `ios/Podfile` | `ios/MihrabOnnxRuntime.podspec` (1.28.0 from NuGet; the pod's host is gone) | T3 |
| `ios/PrayerApp/Info.plist`, `*.lproj/InfoPlist.strings` | `NSMicrophoneUsageDescription` — **T14 only** | T14 |
| `ARCHITECTURE.md` §5 | `MihrabRecite` row | T2 |
| `src/i18n/locales/*.json` | §5's keys | each UI task |

---

## 2. Constants (`src/quran/recite/constants.ts`)

Every value is T0's, measured in `tools/recite-t0`; the name there is in
the last column. Change one only with a new measurement in the progress
file.

| Name | Value | Meaning | Python |
|---|---|---|---|
| `SAMPLE_RATE` | 16000 | Hz, mono | — |
| `HOP_S` | 0.4 | the model runs every hop | `HOP` |
| `WINDOW_S` | 5.0 | audio scored each hop | `WINDOW` |
| `FRAME_S` | 0.04 | one model frame | `FRAME` |
| `TAIL_S` | 1.0 | room noise appended after Stop | `TAIL` |
| `BEHIND` | 3 | expected words kept behind the cursor | `BEHIND` |
| `AHEAD` | 12 | expected words ahead of the cursor | `AHEAD` |
| `WORD_TH` | 0.6 | share of a word's letters for "heard" | `TH` |
| `REPAIR_TH` | 0.8 | to repair a word behind, and for a lost-and-found run | `REPAIR_TH` |
| `CONFIRM` | 2 | heard words in a row to jump over unheard ones | `CONFIRM` |
| `EDGE_JUMP_S` | 0.8 | a jump's first word must end this long before the window's end | `EDGE_JUMP` |
| `RELOCATE_AFTER_S` | 2.4 | speech without progress before searching the portion | `RELOCATE_AFTER` |
| `RUN`, `RUN_LETTERS`, `BACK_MIN` | 3, 10, 8 | a lost-and-found run; how far back counts as "back" | same |
| `ELSEWHERE` | 0.5 | share of recent speech in fillers that triggers the search | `ELSEWHERE` |
| `DELTA` | 1.0 | filler cost per frame below the best letter | `forced.DELTA` |
| `SKIP` | −4.0 | a word not said | `forced.SKIP` |
| `TAU`, `SHORT_TAU` | 0.1, 0.5 | a letter present; for words of ≤ 2 letters | `forced.TAU`, `SHORT_TAU` |
| `RECENT_FRAMES` | 60 | frames looked at for `ELSEWHERE` | `forced.RECENT` |
| `STUCK_SPEECH_S` | 4.0 | speech fitting nothing → stuck | `STUCK` |
| `STUCK_SILENCE_S` | 6.0 | silence with text hidden → stuck | plan E4 |
| `END_SILENCE_S` | 120 | silence that ends a session | plan E4 |
| `NO_TOUCH_S` | 1800 | then "Still reciting?" | plan |
| `RESUME_WITHIN_S` | 3600 | "Continue from…" offered | plan E10 |
| `SPEECH_FRAME_S`, `SPEECH_REL`, `SPEECH_SHARE` | 0.1, 0.1, 0.6 | `speaking()` | `speaking` |
| `LOOSEN_AFTER` | 3 | "I said it" taps before `WORD_TH` → 0.5 | plan E6 |
| `STEP_ASIDE_STUCK`, `STEP_ASIDE_SHARE` | 3, 0.2 | E7 | plan E7 |
| `LIVE_MAX_S`, `PAUSE_MAX_S` | 0.25, 1.0 | the device benchmark (§3.5) | plan §3.4 |

`OPTIONAL_OPENING = ['اعوذ','بالله','من','الشيطن','الرجيم','بسم','الله','الرحمن','الرحيم']`
and `IGNORED_PHRASES` (āmīn, the takbīr, ṣadaqa Allāh al-ʿaẓīm), each as
model letters, are in `letters.ts`.

---

## 3. Modules

### 3.1 `letters.ts` and `expected.ts` (T4a)

```ts
/** The model's 31 tokens, index = id. 0 '<blk>', 30 '▁'. From tokens.txt; checked against the manifest. */
export const TOKENS: readonly string[];
export const BLANK = 0, BREAK = 30;
/** One word of the bundled Uthmani text → the letters the model writes; '' when it has none. */
export function modelLetters(word: string): string;
export type ExpectedWord = { surah: number; ayah: number; position: number; letters: string };
/** Words of [from, to] (absolute āyah indices), the counted words of `textWords`, merged as the model writes them. */
export function expectedWords(from: number, to: number): ExpectedWord[];
```

- `modelLetters` is `eval_tiny.norm_word` exactly: drop marks
  (U+064B–065F, U+0670, U+06D6–06ED, U+0640, U+200F, U+06DE, digits),
  fold `أإآٱٲٳ→ا`, `ىئےی→ي`, `ؤ→و`, `ة→ه`, `ک→ك`, keep only the 29
  letters `ءابتثجحخدذرزسشصضطظعغفقكلمنهوي`.
- `expectedWords` merges a word that reduces to `ا` or `ي` into the word
  before (as `expected_words` does), keeping the **first** word's
  position for the merged one and recording the merged positions so both
  light together. Positions come from `wordStudy/textWords.ts`
  (`textWords(surah, ayah, text, count)`, `count` from
  `audio/countedWords.ts`), so they are the positions the word audio and the word wash use.
- A first āyah's basmalah (not al-Fātiḥah, not at-Tawbah) is *not*
  expected words: it is the optional opening.
- **Test**: `export_letters.py` writes every word of the 6,236 āyahs as
  the Python spells it; `modelLetters` must equal it on every word, and
  no word of the Qur'an may reduce to `''` except the marks the Python
  also drops.

### 3.2 `forced.ts` (T4b)

A line-by-line port of `forced.py`.

```ts
export type ForceResult = {
  /** word index (relative to `words`) → letters present */
  present: Map<number, number>;
  /** word index → the frame of its last letter on the best path */
  last: Map<number, number>;
  /** share of the last RECENT_FRAMES speaking frames taken by fillers */
  elsewhere: number;
};
/** logp: T × 31 log-probabilities, row-major. startMax: words a path may start at, relative. */
export function force(logp: Float32Array, T: number, words: readonly string[], startMax: number): ForceResult;
```

- States, predecessors and penalties exactly as `build()`; emission for a
  filler is `max(logp[t]) − DELTA`, for a letter or blank its token's
  log-prob, for the break token 30.
- The graph is built per call (≤ 15 words × ≤ ~12 letters → under 500
  states); `Float64Array` for scores, `Int32Array` back-pointers of
  `T × n`. Allocate once per session at the largest size and reuse.
- **Budget**: ≤ 8 ms per call on the Pixel's small core, measured in T4b
  with a JS benchmark in the release build. Over it: move `force` to a
  worklet thread (`react-native-worklets-core` is not a dependency;
  instead, run it in the native module after the model and return the
  `ForceResult` — the C++ port is the fallback, decided by the
  measurement, not in advance).

### 3.3 `follow.ts` (T4b)

```ts
export type FollowEvent =
  | { kind: 'heard'; index: number; at: number }          // index into the expected words
  | { kind: 'passed'; index: number; at: number }         // the cursor went past it unheard
  | { kind: 'found'; from: number; to: number; at: number }// lost and found moved the cursor
  | { kind: 'stuck'; index: number; at: number }
  | { kind: 'elsewhere'; at: number };                    // most recent speech is not these words
export type FollowState = {
  cursor: number;          // next expected word
  heardAt: (number | null)[];
  // + the private fields of stream_sim.follow: prevOk, lastProgress, bestPartial, relocPrev, pre
};
export function createFollower(words: ExpectedWord[], opts: { startAnywhere: boolean }): FollowState;
/** One hop. `speechRecent`: seconds of speech in the last RELOCATE_AFTER/STUCK seconds (from the engine). */
export function step(s: FollowState, window: { logp: Float32Array; T: number; end: number },
                     speech: { relocate: boolean; stuck: boolean }): FollowEvent[];
export function hint(s: FollowState): number;  // the word to show
export function saidIt(s: FollowState, index: number): FollowEvent[]; // "I said it"
```

- `step` is the body of the `while t <= total` loop of
  `stream_sim.follow` with `FORCED` on, line for line: window bounds
  `lo/hi`, `force`, `now_ok`, the two-hop rule with `prev_ok`, the
  advance and the `CONFIRM`-run jump gated by `EDGE_JUMP_S`, the repair
  behind, `partial`/`best_partial`, the relocation (with the greedy
  letters → `anchored_align` over the whole portion, `RUN`,
  `RUN_LETTERS`, `BACK_MIN`, two hops agreeing), `stuck`.
- `anchored_align` is ported too (it is the relocation's search).
- **`startAnywhere`** (E3): the follower is created with the cursor at
  `pre` and the relocation armed from the first hop (no 2.4 s wait);
  words before the first found run are neither heard nor passed.
- The greedy letters the relocation needs come from the same `logp`
  (argmax, collapse, drop blanks) — no second model call.
- **Fixtures**: `export_vectors.py` runs `stream_sim.follow` on the
  studio passages and RetaSy held-out clips (not the maintainer's
  recordings) and writes, per hop, the window's log-probs as float16
  (base64) and the state after the hop (`cursor`, `heardAt`, events).
  `__tests__/reciteFollow.test.ts` replays every hop and requires the
  same state after each. Float16 is enough: the test compares decisions,
  and T4b checks that float16 and float32 give the same decisions on
  every fixture before it is committed.

### 3.4 `marks.ts` (T4c) — rule E1, pure

```ts
export type AyahMark = 'knew' | 'missed' | 'unchecked';
export type WordState = 'heard' | 'taken' | 'muted' | 'hidden' | 'peeked';
/**
 * From the follower's words: each word's state, each āyah's mark.
 * 'taken' = one unheard word between heard ones (drawn fainter, counts nowhere).
 * 'muted' = two or more unheard in a row, or passed by a jump made while the reciter was speaking past it.
 * An āyah is 'missed' if it has a muted word, a peek, a hint or a stuck in it; 'knew' if all its words are heard or taken; else 'unchecked'.
 * Words before the first heard word of the sitting are 'hidden' and their āyahs 'unchecked' (start anywhere).
 */
export function marksOf(words: ExpectedWord[], heardAt: (number | null)[], cursor: number,
                        extra: { peeked: Set<number>; hinted: Set<number>; stuckIn: Set<number>; saidIt: Set<number>;
                                 silentWhilePassed: Set<number> }): { words: WordState[]; ayahs: Map<number, AyahMark> };
```

- "Passed while the reciter was speaking past it" is the follower's
  `passed` event whose word's time span had speech (E11): passed words
  over silence are `muted`, passed words the follower merely fell
  behind on are `taken`.
- **E1's gate** (task E1, before T6): `tools/recite-t0/marks_gate.py`
  applies the same rule in Python to the follower's output on the studio
  set and the maintainer's recordings; clean āyahs marked missed < 2 %,
  and on page 585 (80:20–23 dropped) all four āyahs missed. A test,
  `reciteMarks.test.ts`, checks the TS rule against the Python's output
  on those runs.

### 3.5 The native module `MihrabRecite` (T2, T3)

```ts
// src/native/specs/NativeMihrabRecite.ts
export interface Spec extends TurboModule {
  /** 'granted' | 'denied' | 'blocked' | 'undetermined' */
  permission(): Promise<string>;
  requestPermission(): Promise<string>;
  /** Loads model.int8.onnx from the given directory; resolves with tokens count. Rejects 'load-failed:<reason>'. */
  load(dir: string): Promise<number>;
  unload(): void;
  /** Seconds for one 2-second window, median of 3 (the device benchmark). */
  benchmark(): Promise<number>;
  /** Opens the microphone and starts hops. Rejects 'busy' | 'no-permission' | 'no-input'. */
  start(opts: { hopMs: number; windowMs: number; perPause: boolean }): Promise<void>;
  stop(): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}
```

Events (`NativeEventEmitter`, the module's own):

| Event | Payload | When |
|---|---|---|
| `reciteWindow` | `{ logp: string /* base64 float32 T×31 */, T: number, end: number, speech: number[] /* 0.1 s energies of the window */ }` | every hop (live) or after each 0.5 s pause (per pause) |
| `reciteLevel` | `{ level: number /* 0..1 */ }` | 10 per second, for the dot |
| `reciteInterrupted` | `{ reason: 'call' \| 'focus-lost' \| 'route' \| 'other-app' \| 'system' }` | the platform took the microphone |
| `reciteSilentInput` | `{}` | 10 s of exact digital silence (a mic switched off system-wide) |

- **Why base64 and not JSI**: one window is 125 × 31 floats = 15.5 kB
  every 0.4 s; base64 over the bridge is ~0.2 ms. JSI is a later
  optimisation only if T3 measures the bridge above 2 ms a hop.
- **Android** (`MihrabReciteModule.kt`): `AudioRecord`,
  `MediaRecorder.AudioSource.VOICE_RECOGNITION`, 16 kHz, mono,
  `ENCODING_PCM_FLOAT`, a 5 s ring buffer; a `HandlerThread` that every
  `hopMs` takes the window, appends nothing (the 1 s tail is only on
  `stop()`), computes `Fbank.compute()`, runs the ORT session
  (`x`, `x_lens`; two intra-op threads; `SessionOptions` with
  `addConfigEntry("session.intra_op.allow_spinning","0")`), log-softmax
  is already the model's output — check in T3 against `plain_ort` —
  and emits. Audio focus: `AUDIOFOCUS_GAIN_TRANSIENT` requested; a loss
  is `reciteInterrupted`. `AudioManager.MODE_NORMAL`; no Bluetooth SCO
  in the first release (the system route).
- **iOS** (`MihrabRecite.swift`): `AVAudioSession` `.record` (in a
  Memorise listen step, `.playAndRecord` with `.defaultToSpeaker`),
  `AVAudioEngine` input tap converted to 16 kHz mono float with
  `AVAudioConverter`; the same ring, hop and ORT (`ORTSession`);
  interruptions and route changes → `reciteInterrupted`.
- **Fbank** (both): `plain_ort.fbank` exactly — 25 ms Povey window
  (`(0.5−0.5cos)^0.85`), 10 ms shift, pre-emphasis 0.97, DC removed per
  frame, 512-point FFT, 80 mel bins 20 Hz – 7.6 kHz (Kaldi's mel), log
  with `FLT_EPSILON` floor, reflective padding at the edges. Parity test:
  `fbank.json` (a fixed signal and the Python's features) within 1e-4
  on both platforms (an instrumented test on Android, an XCTest on iOS;
  device check otherwise).
- **No file is ever written.** Nothing of the audio leaves the ring.

### 3.6 `reciteSource.ts`, `reciteStore.ts` (T1, T3)

```ts
export const RECITE_MODEL: { version: 1; step: 25301; files: PinnedFile[] /* manifest, model, tokens */; bytes: number };
export function reciteDir(): string;                 // <Documents>/quran/recite/v1/
export function useReciteModel(): 'absent' | 'downloading' | 'ready' | 'failed';
export function downloadReciteModel(): Promise<RiwayahInstallResult>; // through the download manager, `fetchPinned`
export function deleteReciteModel(): Promise<void>;
export function useReciteCapability(): 'unknown' | 'live' | 'per-pause' | 'no';
```

- Files: `recite-model.json`, `model.int8.onnx`, `tokens.txt` from
  `${MIRROR_BASE}/${MIRROR_TAGS.recite}/…`, each pinned by size and
  SHA-256 (the values in `release-maps/recite-v1/recite-model.json`).
- After download: the manifest's `follower.version` must equal
  `FOLLOWER_VERSION` (1) and its tokens equal `TOKENS`, else 'failed'
  with "This model is for a newer Mihrab".
- Capability: `benchmark()` once after the first load; kept under
  `mihrab.recite.capability.v1` (STAYS) with the app version, re-run on
  an app update.

### 3.7 `session.ts` (T5)

One instance app-wide. Pure apart from the module and the clock, both
injected (`createSession({ engine, clock, … })`) so the tests drive it.

```ts
export type ReciteWhere =
  | { kind: 'mushaf'; page: number; spread?: number }                     // the visible page(s)
  | { kind: 'ayahs'; surah: number; hidden: boolean }                     // āyah-by-āyah
  | { kind: 'review'; portionIds: string[]; from: number; to: number; practice: boolean } // Hifz
  | { kind: 'memorise'; from: number; to: number; step: MemoriseStep }
  | { kind: 'test'; place: number };
export type SessionPhase = 'idle' | 'preparing' | 'finding' | 'listening' | 'paused' | 'ended';
export type SessionSnapshot = {
  phase: SessionPhase;
  where: ReciteWhere | null;
  level: number;
  words: { index: number; surah: number; ayah: number; position: number; state: WordState }[]; // only of the span
  ayahs: Map<string /* 'surah:ayah' */, AyahMark>;
  cursor: { surah: number; ayah: number; position: number } | null;
  stuck: boolean;
  stepAside: boolean;            // E7
  resumable: { where: ReciteWhere; label: string } | null; // E10
  reason?: 'no-model' | 'no-permission' | 'blocked' | 'busy' | 'no-input' | 'load-failed' | 'unsupported';
};
export function startRecite(where: ReciteWhere): Promise<void>;
export function stopRecite(why: 'stop' | 'leave' | 'background' | 'interrupted' | 'silence' | 'end'): void;
export function pauseRecite(): void;   // the āyah sheet opened
export function resumeRecite(): void;  // it closed
export function moveSpan(where: ReciteWhere): void;  // page turned by hand, next surah of a run, the eye
export function peek(index: number): void;
export function saidIt(index: number): void;
export function stepAside(): void;     // "check by tapping instead"
```

**Transitions** (every other event in a phase is ignored):

| From | Event | To | Side effects |
|---|---|---|---|
| idle | `startRecite` | preparing | model present? permission? `load()` (if not loaded) |
| preparing | loaded + permitted | finding (start anywhere) or listening | `start()`; keep-awake on; playback stopped |
| preparing | no model | idle | `reason: 'no-model'` → the first sheet |
| preparing | denied/blocked | idle | `reason` → the bar's line |
| finding | follower `found` | listening | |
| listening | `stuck` event | listening | `stuck: true`; next word pulses (hidden text only) |
| listening / finding | no speech `END_SILENCE_S` | ended | `stopRecite('silence')` |
| any active | `pauseRecite` | paused | `stop()` mic, keep model |
| paused | `resumeRecite` | listening | `start()` |
| any active | AppState ≠ active, `reciteInterrupted`, playback started, screen left | ended | `resumable` set for `RESUME_WITHIN_S` |
| any active | span's last word heard | ended (review: grade sheet; mushaf at an-Nās; ayahs at an-Nās) | |
| any active | `NO_TOUCH_S` | listening + "Still reciting?" | speech or tap clears it; a minute more → ended |
| ended | 4 s | idle | the one-line summary goes |

- **Unload** the model on `ended` after 60 s idle, and on AppState
  background at once.
- **Owned by the run, not the screen**: `QuranSurahScreen` calls
  `moveSpan` on `navigation.replace` to the run's next surah instead of
  ending the session; every other unmount ends it.
- **The record**: the session never writes. It calls back:
  `onAyahMark` (the review screen keeps `marks` as today),
  `onPagePassed(page)` (the muṣḥaf records reading as a turn does),
  `onSpanDone`.

### 3.8 `mushafRecite.ts` (T7a)

```ts
/** The page and line of a word, in the riwayah's page layout (Ḥafṣ text muṣḥaf). */
export function lineOfWord(surah: number, ayah: number, position: number): { page: number; line: number } | null;
/** Words on these pages, as the session's span. */
export function wordsOfPages(pages: number[]): ExpectedWord[];
/** Turn when the last word of the visible page (the second of a spread) was heard, the page shown is the cursor's, and the hand has not moved it in the last 2 s. */
export function shouldTurn(s: { visible: number[]; cursorPage: number; lastWordHeardOn: number | null; handMovedAt: number | null; now: number }): boolean;
/** The chip: shown when the cursor's page is not visible. */
export function followingChip(visible: number[], cursorPage: number | null): number | null;
```

- `lineOfWord` reads the muṣḥaf layout the page already draws from
  (`mushafLayout.ts` / the v4 layout data); **read it first** and use
  its word index, not a second table.
- The session's span on the muṣḥaf is the visible page(s) **plus the
  next page**; `moveSpan` when a page turns either way.

---

## 4. Screens, exactly

### 4.1 The bar (`ReciteBar.tsx`) — one component, three hosts

- Props: `host: 'mushaf' | 'ayahs' | 'review'`, `eye?: boolean`
  (offered), `onEye`, `onStop`, `extraLeading?: ReactNode` (the review
  passes "Show the text" and "Count it").
- Layout, start to end: level dot (8 dp, palette `accent`, scale with
  `level`), state word (*Listening* / *Finding your place…* /
  *Paused*), spring, eye (if offered), moon (E9), Stop. Height 56 dp;
  wraps to two lines at the largest text size.
- Lines over the state word, one at a time, from the snapshot:
  `reason` (with "Open Settings"), `stepAside` ("Listening isn't working
  well here" + "Check by tapping instead"), "Still reciting?",
  `resumable` ("Continue from āyah 7" / "Continue on page 587").
- Accessibility: the bar is one region, "Recitation listening";
  announcements only at start and end.

### 4.2 Āyah by āyah (`TranslationSurahScreen.tsx`)

- Header: `ReciteButton` beside the headphones when
  `reciteAvailable()` (§4.6). Press → `startRecite({ kind: 'ayahs', … })`.
- `useReciteWords(surah)` gives `WordState` per `(ayah, position)`;
  the existing wash (`litIndex` / `AyahWordBlocks`) draws `heard` as the
  recited word is drawn today. Text shown: only `heard` is drawn;
  nothing muted (uses-plan §4.2).
- The eye: a screen-local `hiddenFrom: { ayah, position } | null`
  (not `hideMode`); hidden words render as the masked card renders now,
  revealed word by word: each `heard`/`taken` word drawn, `muted` in
  `palette.muted` with a dotted underline, the rest blank.
- Scroll: keep the cursor's āyah card at 1/3 of the viewport
  (`scrollToIndex` with `viewPosition: 0.33`); `onScrollBeginDrag`
  sets `handAt = now`; suppressed for 5 s; the chip ("Following āyah
  12") when the cursor's card is off screen.
- The āyah sheet opening → `pauseRecite()`; closing → `resumeRecite()`.

### 4.3 Hifz review (same screen, `hifzReview` set)

- The bar's "Hide and recite" also starts the session when
  `mihrab.recite.reviewMic.v1` is on (E-"it remembers"); the mic button
  joins "Show the text" on the reciting bar.
- `onAyahMark(ayah, mark)` → `setMarks` and `setRevealed` exactly as a
  tap and "Knew it / Missed it" do today. The hand's marks always win:
  a manual mark on an āyah is kept, the session's later marks on it are
  ignored.
- Hold on a hidden card → `peek(index)` while held (shows the āyah;
  release hides); a tap still reveals for good.
- `onSpanDone` → `setReviewGrading(true)` (the sheet with
  `suggestedGrade`), except inside a run whose `rest` is non-empty:
  then `afterSitting()` without the sheet, keeping the marks of every
  surah in a run-level map passed in the route (`hifzRunMarks`), and
  the sheet opens once at the run's end with one grade per page
  (`reciteAll` already grades pages separately from `missed`).
- "Show the text" → `stopRecite('stop')` with the read-over, as now.
- Unanswered sheet: on `ended` with marks and no grade, write
  `mihrab.hifz.unconfirmed.v1` `{ day, rows: [{ ids, grade, missed }] }`;
  the Hifz card shows "Confirm this morning's recitation" for that day.

### 4.4 The muṣḥaf (`MushafPhoneReader`, `MushafSpreadReader`)

- `ReciteButton` in the header beside the headphones; "Recite from
  here" in the sheet's Play section (starts with the cursor at that
  āyah, `startAnywhere: false`).
- While active, the page slider is replaced by `ReciteBar host="mushaf"`
  (fullscreen: the pill, dot + Stop, in the page-number corner).
- `MushafTextPageSurface` gets `recitingLine?: number | null` (draw the
  playing-range tint on that line only; the same layer and colour as
  `playingRange`) and, for T7b, `hiddenFrom?: { line: number; word: number } | null`.
- Turn: the reader subscribes to the snapshot; when `shouldTurn(…)`, it
  calls its own next-page function (the one playback uses), then
  `moveSpan`. Hand turns: `onPageChange` from a swipe sets `handMovedAt`
  and calls `moveSpan` with the new visible pages; the chip shows
  `followingChip(…)`; a tap on it goes to that page.
- Reading place: `onPagePassed(page)` → `recordReading(firstAyahOf(page+1))`
  exactly as a forward turn records; the khatmah's `recordKhatmahPageTurn`
  likewise. In a `hifz` visit the owner ignores both (2026-12-06).

### 4.5 The muṣḥaf from memory (T7b, after S1)

- S1 (an afternoon, a throwaway branch): in `MushafTextPageSurface`,
  draw the words of one line after index k as rectangles of their glyph
  advance (from the font's run the page already shapes), in
  `palette.border`, keep āyah markers and headers. Pass: same line
  breaks and positions as the drawn page on 10 pages including a
  surah head and a page with a sajdah sign; a word drawn back in place
  without a reflow. Fail → T7b is dropped and the review stays in cards.
- Then: `hiddenFrom` drives it; hold anywhere → show while held;
  the review on the page (D10) reuses §4.3's wiring with
  `where.kind = 'review'` and the page as the surface.

### 4.6 Availability (`reciteAvailable()`)

True only when all of: the switch `mihrab.recite.enabled.v1` is on
(dev setting until T14); platform android or ios (not web, Catalyst,
desktop); riwayah Ḥafṣ and the text muṣḥaf (not images, not IndoPak);
capability ≠ 'no'. Model absent is still *available* — the button
leads to the first sheet.

---

## 5. Strings (new keys, all 13 locales; `recite.*`)

`listening`, `finding`, `paused`, `stop`, `eye`, `eyeHide`, `eyeShow`,
`moon`, `stillReciting`, `continueFromAyah` ({{ayah}}), `continueOnPage`
({{page}}), `followingAyah` ({{ayah}}), `followingPage` ({{page}}),
`findWhereIAm`, `needsMic`, `openSettings`, `noSound`, `micBusy`,
`couldNotStart`, `tryAgain`, `notWorkingHere`, `checkByTapping`,
`saidIt`, `firstTitle`, `firstBody` ("Recite aloud and Mihrab follows
you."), `firstSize` ({{mb}}), `firstPrivate` ("Your voice never leaves
this phone, and nothing is recorded."), `firstLimits` ("It hears words,
not vowels or tajwīd, and it hears whoever is nearest."), `download`,
`notNow`, `coachAnywhere` ("Recite from anywhere on the page."),
`coachReview` ("Turn on the microphone and Mihrab ticks what it
hears."), `reciteFromHere`, `reciteToday`, `testMe`, `testCarriedOn`
({{n}}, {{of}}), `bringBackSooner` ({{name}}), `confirmRecitation`,
`unavailableRiwayah`, `unavailableDevice`, `needsDownloadOffline`,
`downloadsRow`, `credit`.

Wording rules (uses-plan R2): never "correct", "wrong", "mistake",
"score", "accuracy", "AI".

---

## 6. Storage (all `STAYS` in `syncCompleteness.test.ts`, with reasons)

| Key | Holds | Why it stays |
|---|---|---|
| `mihrab.recite.enabled.v1` | the switch (until T14) | a test switch of this device |
| `mihrab.recite.capability.v1` | `{ app, result }` | describes this phone's speed |
| `mihrab.recite.reviewMic.v1` | boolean | how this reader last checked, on this phone |
| `mihrab.recite.coach.v1` | coach marks shown | about this screen having asked |
| `mihrab.recite.memorise.v1` | `{ from, to, ayah, step }` | where a hand was, today |
| `mihrab.hifz.unconfirmed.v1` | `{ day, rows }` | a sitting not yet confirmed; confirming writes the record, which travels |

The model files are under `<Documents>/quran/recite/`, listed in
Settings › Downloads.

---

## 7. Tests

| File | Covers |
|---|---|
| `reciteLetters.test.ts` | §3.1 against `letters.json` (every word); merged words; basmalah handling; the 14 openings of the disjoined letters spelled as the model writes them |
| `reciteForced.test.ts` | `force` against `forced.py`'s output on 40 windows from the fixtures (present, last, elsewhere identical) |
| `reciteFollow.test.ts` | Every hop of every fixture: same cursor, heardAt, events; start-anywhere; `saidIt` |
| `reciteMarks.test.ts` | E1 on hand-made cases (one gap, two gaps, a jump over silence, a jump while speaking, a peek, start anywhere) and against `marks_gate.py`'s output |
| `reciteSession.test.ts` | Every row of §3.7's table with a fake engine and clock; owned-by-run `moveSpan`; unload timing; `resumable` |
| `reciteMushaf.test.ts` | `shouldTurn` (never early, never backward, never when the hand moved, spread), `followingChip`, `wordsOfPages` |
| `reciteReview.test.tsx` | The review: the mic joins, marks land as taps land, the hand wins, the run's single sheet, the unconfirmed line |
| `reciteAyahs.test.tsx` | The āyah view: nothing marked with text shown, the eye, pause on the sheet |
| `reciteStore.test.ts` | Pins, manifest check, delete, capability kept and re-run on update |
| `syncCompleteness.test.ts` | §6's keys |

Native parity (T3): `fbank.json` on Android (instrumented) and iOS
(XCTest); the logp of `fixtures/hops/<first>.json`'s first window from
its audio within 1e-3 — this one needs audio, so it uses a studio clip
from EveryAyah (redistributable test audio is checked before it is
committed; otherwise a device check against the Mac's numbers).

---

## 8. Tasks, each with its definition of done

| # | Task | Done when |
|---|---|---|
| E1 | `marks_gate.py`; E1's numbers in the progress file | Clean āyahs missed < 2 %; page 585's four āyahs missed. Fail → stop and report; nothing below T6 depends on passing, T6 does |
| T4a | `constants.ts`, `letters.ts`, `expected.ts`, `export_letters.py`, fixture | `reciteLetters.test.ts` green |
| T4b | `forced.ts`, `follow.ts`, `export_vectors.py`, fixtures; the 8 ms benchmark | `reciteForced`, `reciteFollow` green; the benchmark's number written down |
| T4c | `marks.ts` | `reciteMarks` green |
| T5 | `session.ts`, `sessionStore.ts`, `useRecite.ts` | `reciteSession` green |
| T1 | `reciteSource.ts`, `reciteStore.ts`, mirror tag, Downloads row | `reciteStore` green; a download from a local server on the emulator |
| T2 | `MihrabRecite` mic half, both platforms; permission | Emulator: level dot moves with the Mac's mic; a call ends it; denial shows the line |
| T3 | Engine half; fbank; ORT; benchmark | Parity tests; the emulator prints windows; the Pixel's hop time written down |
| T6 | Hifz review by ear; bar; first sheet; privacy text; en/ar/sv | `reciteReview` green; on the Pixel: a real portion recited, marks right, grade sheet; on the S21: per-pause or live as measured |
| T7 | Āyah view | `reciteAyahs` green; device check |
| T7a | Muṣḥaf following; `page_gate.py` (§4.5.8) | `reciteMushaf` green; turns ≥ 95 % within 1 s, none early; start-anywhere ≥ 95 % in 4 s, none on a wrong page; device check on phone and tablet spread |
| S1 | The page draws blanks | Pass/fail written down with screenshots |
| T7b | Muṣḥaf from memory; review on the page | device check |
| T8 | Memorise | device check of the four steps and the offer |
| T9 | Test me; the whole day hands-free | tests for the place picker; device check |
| T12 | Ten other languages, a11y, largest text | locale parity; TalkBack and VoiceOver check |
| T13 | Every row of the uses-plan's §4.5.7, §4.1.6, §4.3.1 on devices | each row: pass, or a fix, in the progress file |
| T14 | Permission strings, manifest, switch on, privacy policy, Data safety | **the maintainer's go-ahead**; release |

Order: E1 → T4a → T4b → T4c → T5 (all on `main`, inert) → T1 → T2 →
T3 → T6 → T7 → T7a → S1 → T7b → T8 → T9 → T12 → T13 → T14.
