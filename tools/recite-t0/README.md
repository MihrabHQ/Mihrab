# Recite, T0: the measurement before anything is built

`docs/quran-recite-plan.md` §7, T0. These scripts measure whether an on-device
model can follow a recitation well enough. Nothing here is part of the app.

Models, audio and results live in `~/recite-t0` (or `$RECITE_T0`), never in
the repository: the model weights are a download, and recitations are a
person's voice.

```sh
mkdir -p ~/recite-t0/{models,audio,wav,out}
python3 -m venv ~/recite-t0/venv
~/recite-t0/venv/bin/pip install sherpa-onnx soundfile numpy scipy huggingface_hub onnxruntime
~/recite-t0/venv/bin/hf download Abdou/quran-asr-tiny LICENSE README.md model.int8.onnx tokens.txt \
  --local-dir ~/recite-t0/models/quran-asr-tiny
python3 tools/recite-t0/fetch_audio.py          # EveryAyah clips of two reciters the model never saw
for f in ~/recite-t0/audio/*/*.mp3; do …ffmpeg -ac 1 -ar 16000… ~/recite-t0/wav/<reciter>/<name>.wav; done

~/recite-t0/venv/bin/python -I tools/recite-t0/eval_tiny.py    # whole āyahs: heard, cut words
~/recite-t0/venv/bin/python -I tools/recite-t0/stream_sim.py   # live following: heard, delay, unsaid words
~/recite-t0/venv/bin/python -I tools/recite-t0/plain_ort.py    # the app's decoder (fbank + onnxruntime) vs sherpa-onnx
```

| File | What it does |
|---|---|
| `eval_tiny.py` | Decodes each āyah, aligns the letters to the bundled text (`assets/quran/surahs`) with the model's own reduction, counts words heard; cuts words out and counts those still heard; phone-like degraded copies |
| `stream_sim.py` | The follower of plan §4.3, simulated: the last 5 s decoded every 0.4 s, aligned at the cursor; heard share, delay from a word's end, unsaid words wrongly heard, stops |
| `plain_ort.py` | The model without sherpa-onnx — the model card's Kaldi filterbank in numpy, onnxruntime, greedy CTC — against sherpa-onnx's letters |
| `forced.py` | The expected words laid along the model's letter probabilities (Viterbi, a filler before each word): which letters are present. `stream_sim.py` uses it unless `RECITE_FORCED=0` |
| `own_follow.py` | The same follower on a person's own recordings in `$RECITE_T0/own` (ranges named in the script); the audio is deleted after the run |
| `retasy_eval.py` | The follower on RetaSy's learners' recordings, by the annotators' label: what should be heard, and what should not. The dataset states no licence — measurement only |
| `cmp_runner.py` | Runs `own_follow`, `stream_sim` or `retasy_eval` with a new model's follower, word ends still from the published model, so both are timed against the same ends. `RECITE_MODEL=<dir>` points the other scripts at a model; `RETASY_ONLY=<retasy_test.jsonl>` keeps RetaSy to held-out speakers |
| `cmp_cached.py` | `cmp_runner.py` with the model's answers kept on disk (`$RECITE_T0/cache`), for sweeping the follower's numbers: a second run with other thresholds reads them back instead of running the model (a run of the three tests in 2½ minutes on one core). `RECITE_SET="TH=0.5;CONFIRM=3"` sets numbers that have no variable of their own. **`RETASY_ONLY` must be set for the held-out rows** — the table's were run without it from step 76,311 to 162,475 and had to be redone |
| `inspect_sim.py` | Where the follower stops, and which words it wrongly hears |
| `bench.c` | Speed on a phone: load time, real-time factor, the cost of one live hop. Built with the NDK against sherpa-onnx's Android C library, run over adb from `/data/local/tmp` |

`bench.c`:

```sh
NDK=~/Library/Android/sdk/ndk/27.1.12297006
$NDK/toolchains/llvm/prebuilt/darwin-x86_64/bin/aarch64-linux-android29-clang -O2 -I. bench.c \
  -L<sherpa-onnx android>/jniLibs/arm64-v8a -lsherpa-onnx-c-api -o bench
adb push bench <the .so files> model.int8.onnx tokens.txt <wavs> /data/local/tmp/recite/
adb shell 'cd /data/local/tmp/recite && LD_LIBRARY_PATH=. ./bench model.int8.onnx tokens.txt 2 *.wav'
# a slower phone: pin to the little cores — taskset <mask> ./bench …
```

`c-api.h` is sherpa-onnx's (`sherpa-onnx/c-api/c-api.h` at the release's tag).
