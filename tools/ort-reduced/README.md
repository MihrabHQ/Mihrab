# A smaller speech engine: the trial

The engine under "listen while I recite" is the largest thing in the Android
app. It can run any model; ours uses 29 operations, and the runtime makes four
more of them as it loads. Built with those alone (25 December 2026, ONNX
Runtime 1.28.0, arm64):

| | From Maven | With only our operations |
|---|---|---|
| On the phone | 28.6 MB | 10.4 MB |
| Compressed | 10.6 MB | 3.7 MB |
| Five seconds of recitation, 60 runs, two threads | 37 ms | 38 ms |
| Loading the model | 80–94 ms | 89–95 ms |
| The answers | | the same to the last bit |

Measured with `bench.c` on an emulator on an M-series Mac, on the features of
the recorded wave in `__tests__/fixtures/recite`.

On a phone, a Pixel 2 (2017, Android 15), the same day:

| | From Maven | With only our operations |
|---|---|---|
| Five seconds of recitation, 60 runs, two threads | 300 ms | 298 ms |
| The same, on the four small cores | 696 ms | 695 ms |
| The answers | | the same to the last bit |

Not yet: the 32-bit build, the recorded recitations through the app itself.

**What it would cost.** Every later model must stay inside `ops.config`, or the
engine is built again. The build takes four minutes for each processor on ten
cores, and fetches its own parts (Eigen, protobuf, abseil) while it runs, which
F-Droid's machines do not allow: there, either those parts are listed as sources
of the recipe, or F-Droid's app keeps the engine from Maven. The Maven package
also carries the Java half, which `--build_java` makes.

`build.sh` makes it, `bench.c` compares two of them:

```sh
tools/ort-reduced/build.sh ~/ort
aarch64-linux-android29-clang -O2 -I ~/ort/src/include/onnxruntime/core/session bench.c libonnxruntime.so -o bench
adb shell 'LD_LIBRARY_PATH=<folder of one engine> ./bench model.int8.onnx feats.f32 500 2 answer.f32'
```
