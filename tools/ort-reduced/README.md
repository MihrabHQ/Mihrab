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

**What is built is what ships.** The libraries are made into a folder of the
home folder's cache, and a build of the app takes them from there. So
`build.sh` writes each one's SHA-256 into `built-android.sha256` and
`built-apple.sha256` as it makes it, and Gradle and the Podfile put no other
library in the app: after a build, commit those files with the `ops.config`
they were made from (`__tests__/smallEngine.test.ts` stops a release whose
record is of another list). The sources are ONNX Runtime at one commit (`REV`
in `build.sh`), not at a tag, and the Python tools that build them are
installed by their digests (`tools.txt`, made from `tools.in`). The parts the
build fetches for itself (Eigen, protobuf, abseil) are held to SHA-1 digests by ONNX
Runtime's own `cmake/deps.txt`. A second build is not known to give the same
bytes; the record is of the one that was made and tested.

**What it costs.** Every later model must stay inside `ops.config`: after a new
one, `build.sh --config`, then `build.sh` (`__tests__/smallEngine.test.ts` holds
the list to the model the app pins). The build takes four minutes for each processor on ten
cores, and fetches its own parts (Eigen, protobuf, abseil) while it runs, which
F-Droid's machines do not allow; its app keeps the engine from Maven. The JNI
library is built with it (`--build_java`): Maven's asks for NNAPI, which this
one leaves out. The Java classes stay Maven's.

## The iPhone, the iPad and the Mac

`build.sh --apple` makes the same for them, by Microsoft's own script
(`apple.json`: its settings without CoreML and XNNPACK, which the app does not
use). The App Store's build and the Mac's put it in the pod's place
(`MIHRAB_SMALL_ENGINE` in `ios/Podfile`) and stop without it; any other build,
and the simulator, keeps NuGet's. So does the Intel half of the Mac's app: there
the runtime turns Conv into an operation of its own that the list does not have,
and the model does not load. Linked as the app links it, 26 December 2026,
the Mac's figures on an M-series Mac:

| | From NuGet | With only our operations |
|---|---|---|
| In the iPhone's app | 22.2 MB | 15.2 MB |
| Compressed | 7.9 MB | 5.1 MB |
| In the Mac's, its Apple-silicon half | 21.6 MB | 15.2 MB |
| Five seconds of recitation, 60 runs, two threads | 33 ms | 34 ms |
| The answers | | the same to the last bit |

Less is saved than on Android, whose compiler makes smaller code of the same
sources. `-Oz` was tried: 13.3 MB, 0.4 less compressed, and a little slower.

`build.sh` makes them, `bench.c` compares two:

```sh
tools/ort-reduced/build.sh
aarch64-linux-android29-clang -O2 -I ~/.cache/mihrab-ort/src/include/onnxruntime/core/session bench.c libonnxruntime.so -o bench
adb shell 'LD_LIBRARY_PATH=<folder of one engine> ./bench model.int8.onnx feats.f32 500 2 answer.f32'
```
