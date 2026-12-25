# A smaller speech engine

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

The 32-bit engine is 6.4 MB. The Play and GitHub apps carry these two, F-Droid's
the one from Maven (`smallEngine` in `android/app/build.gradle`). A release
builds them on the Mac that cuts it when `ops.config` has changed since
(`build.sh --if-older`), and stops without them.

**What it costs.** Every later model must stay inside `ops.config`: after a new
one, `build.sh --config`, then `build.sh` (`__tests__/smallEngine.test.ts` holds
the list to the model the app pins). The build takes four minutes for each processor on ten
cores, and fetches its own parts (Eigen, protobuf, abseil) while it runs, which
F-Droid's machines do not allow; its app keeps the engine from Maven. The JNI
library is built with it (`--build_java`): Maven's asks for NNAPI, which this
one leaves out. The Java classes stay Maven's.

`build.sh` makes it, `bench.c` compares two of them:

```sh
tools/ort-reduced/build.sh
aarch64-linux-android29-clang -O2 -I ~/.cache/mihrab-ort/src/include/onnxruntime/core/session bench.c libonnxruntime.so -o bench
adb shell 'LD_LIBRARY_PATH=<folder of one engine> ./bench model.int8.onnx feats.f32 500 2 answer.f32'
```
