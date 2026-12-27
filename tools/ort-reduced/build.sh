#!/bin/bash
# ONNX Runtime with only the operations the recitation model uses (ops.config):
# what the Play and GitHub apps carry (android/app/build.gradle, `smallEngine`),
# and the App Store's and the Mac's (ios/Podfile, MIHRAB_SMALL_ENGINE). About
# four minutes for each processor on ten cores.
#
#   tools/ort-reduced/build.sh             Android's two processors, into the place Gradle reads
#   tools/ort-reduced/build.sh --apple     the iPhone's and the Apple-silicon Mac's, into the place the Podfile reads
#   … --if-older                           the same, and nothing when what is there is current
#   tools/ort-reduced/build.sh --config    write ops.config anew, after a new model
#
# MIHRAB_ORT_DIR: the work folder and the result's (~/.cache/mihrab-ort).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
W=${MIHRAB_ORT_DIR:-$HOME/.cache/mihrab-ort}; V=1.28.0; NDK=27.1.12297006
# The commit v$V is, by its own name: a tag can be moved, and the sources go
# into the app. With a new V: git ls-remote https://github.com/microsoft/onnxruntime "v$V^{}" "v$V"
REV=da9b5e364c465de65c49d91e696cd6485270757f
APPLE=; [ "${1:-}" = --apple ] && { APPLE=1; shift; }
# What the result was made from: Gradle and the Podfile work out the same and refuse another.
if [ "$APPLE" ]; then OUT="$W/out-apple"; MADE=$( (echo "$V"; cat "$HERE/apple.json" "$HERE/ops.config") | shasum -a 256 | cut -c1-16)
else OUT="$W/out"; MADE=$( (echo "$V $NDK"; cat "$HERE/ops.config") | shasum -a 256 | cut -c1-16); fi
if [ "${1:-}" = --if-older ] && [ "$(cat "$OUT/made-from" 2>/dev/null)" = "$MADE" ]; then echo "small engine: $MADE is here"; exit 0; fi
mkdir -p "$W/models"; cd "$W"
[ -d src ] || { git init -q src && git -C src fetch -q --depth 1 https://github.com/microsoft/onnxruntime "$REV" && git -C src checkout -q FETCH_HEAD; }
# The sources are that commit and nothing else, kept folder or new.
[ "$(git -C src rev-parse HEAD)" = "$REV" ] && git -C src diff --quiet HEAD \
  || { echo "small engine: $W/src is not onnxruntime at $REV as it was written: remove the folder and run this again"; exit 1; }
[ -d venv ] || uv venv -q --python 3.12 venv
. venv/bin/activate
# The tools it is built with, each by its digest (tools.in says how the list is made).
uv pip install -q --require-hashes -r "$HERE/tools.txt"

if [ "${1:-}" = --config ]; then
  URL=$(node "$HERE/model-url.mts"); SHA=$(node "$HERE/model-url.ts" sha)
  curl -fsSL -o models/model.int8.onnx "$URL"
  echo "$SHA  models/model.int8.onnx" | shasum -a 256 -c -
  # The runtime joins operations together as it loads a model, and what they are
  # joined into is not in the model: without this, "Kernel not found" on the phone.
  python - <<'E'
import onnxruntime as o
s = o.SessionOptions(); s.graph_optimization_level = o.GraphOptimizationLevel.ORT_ENABLE_ALL
s.optimized_model_filepath = 'models/as-loaded.onnx'
o.InferenceSession('models/model.int8.onnx', s, providers=['CPUExecutionProvider'])
E
  (cd src && python tools/python/create_reduced_build_config.py --format ONNX "$W/models" "$W/ops.new")
  { sed -n 1,2p "$HERE/ops.config"; echo "# model.int8.onnx $SHA"; grep -v '^#' "$W/ops.new"; } > "$W/ops.written"
  mv "$W/ops.written" "$HERE/ops.config"
  echo "written: $HERE/ops.config"; exit 0
fi

# What was built, for the repository: the Podfile and Gradle put these
# libraries in the app and no others (built-*.sha256). A build is a change to
# commit, with the ops.config it was made from.
built() {
  local list=$1; shift
  { echo "# The small engine's libraries as build.sh made them ($MADE). Written by it; the build refuses any other."
    (cd "$OUT" && shasum -a 256 "$@"); } > "$list"
  echo "written: $list (commit it)"
}

if [ "$APPLE" ]; then
  # Microsoft's own script and settings, without CoreML and XNNPACK: the app
  # computes on the processor (MihrabRecite.mm). A static library, as NuGet's
  # is. No simulator: nobody downloads one, and it keeps NuGet's. No Intel
  # Mac: there the runtime turns Conv into an operation of its own (nchwc)
  # that the list, made on arm64, does not have, and the model did not load.
  B="$W/apple"; rm -rf "$B" "$OUT.new"; mkdir -p "$B" "$OUT.new"
  # The Mac half looks for libraries beside whatever is on PATH, and took the
  # Android emulator's flatbuffers for its own.
  export PATH="$W/venv/bin:/usr/bin:/bin:/usr/sbin:/sbin"
  for T in "iphoneos arm64" "macabi arm64"; do
    # shellcheck disable=SC2086
    python src/tools/ci_build/github/apple/build_apple_framework.py --build_dir "$B" --config MinSizeRel \
      --include_ops_by_config "$HERE/ops.config" --only_build_single_sysroot_arch_framework $T "$HERE/apple.json" \
      > "$W/apple.log" 2>&1 || { tail -40 "$W/apple.log"; echo "no engine for $T: $W/apple.log"; exit 1; }
  done
  lib() { echo "$B/intermediates/$1/MinSizeRel/MinSizeRel-$2/static_framework/onnxruntime.framework/onnxruntime"; }
  cp "$(lib iphoneos_arm64 iphoneos)" "$OUT.new/iphone"; cp "$(lib macabi_arm64 macabi)" "$OUT.new/mac"
  echo "$MADE" > "$OUT.new/made-from"
  rm -rf "$OUT" "$B"; mv "$OUT.new" "$OUT"; ls -la "$OUT"
  built "$HERE/built-apple.sha256" iphone mac; exit 0
fi

: "${ANDROID_HOME:?}"
export JAVA_HOME=${JAVA_HOME:-$(/usr/libexec/java_home -v 21)}
STRIP=$(ls "$ANDROID_HOME/ndk/$NDK"/toolchains/llvm/prebuilt/*/bin/llvm-strip)
rm -rf "$W/out.new"
for ABI in arm64-v8a armeabi-v7a; do
  LIB="$W/$ABI/MinSizeRel/libonnxruntime.so"; JNI="$W/$ABI/MinSizeRel/java/android/$ABI/libonnxruntime4j_jni.so"
  rm -f "$LIB" "$JNI"
  # The Java half is built for its JNI library alone; the archive the script
  # packs last needs an older JDK than this Mac's and is not used, so its
  # failure is not one: the two libraries below are what counts.
  python src/tools/ci_build/build.py --build_dir "$W/$ABI" --config MinSizeRel --parallel --update --build --skip_tests \
    --cmake_generator Ninja --android --android_abi "$ABI" --android_api 24 --android_sdk_path "$ANDROID_HOME" \
    --android_ndk_path "$ANDROID_HOME/ndk/$NDK" --build_shared_lib --build_java \
    --include_ops_by_config "$HERE/ops.config" --enable_reduced_operator_type_support --disable_ml_ops \
    --cmake_extra_defines onnxruntime_BUILD_UNIT_TESTS=OFF > "$W/$ABI.log" 2>&1 || true
  [ -f "$LIB" ] && [ -f "$JNI" ] || { tail -40 "$W/$ABI.log"; echo "no engine for $ABI: $W/$ABI.log"; exit 1; }
  mkdir -p "$W/out.new/$ABI"
  for f in "$LIB" "$JNI"; do "$STRIP" --strip-unneeded -o "$W/out.new/$ABI/$(basename "$f")" "$f"; done
done
echo "$MADE" > "$W/out.new/made-from"
rm -rf "$W/out"; mv "$W/out.new" "$W/out"
ls -la "$W"/out/*/
built "$HERE/built-android.sha256" arm64-v8a/libonnxruntime.so arm64-v8a/libonnxruntime4j_jni.so armeabi-v7a/libonnxruntime.so armeabi-v7a/libonnxruntime4j_jni.so
