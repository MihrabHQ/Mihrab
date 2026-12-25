#!/bin/bash
# ONNX Runtime for Android with only the operations the recitation model uses
# (ops.config): what the Play and GitHub apps carry (android/app/build.gradle,
# `smallEngine`). About four minutes for each processor on ten cores.
#
#   tools/ort-reduced/build.sh             both processors, into the place Gradle reads
#   tools/ort-reduced/build.sh --if-older  the same, and nothing when what is there is current
#   tools/ort-reduced/build.sh --config    write ops.config anew, after a new model
#
# MIHRAB_ORT_DIR: the work folder and the result's (~/.cache/mihrab-ort).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
W=${MIHRAB_ORT_DIR:-$HOME/.cache/mihrab-ort}; V=1.28.0; NDK=27.1.12297006
# What the result was made from: Gradle works out the same and refuses another.
MADE=$( (echo "$V $NDK"; cat "$HERE/ops.config") | shasum -a 256 | cut -c1-16)
if [ "${1:-}" = --if-older ] && [ "$(cat "$W/out/made-from" 2>/dev/null)" = "$MADE" ]; then echo "small engine: $MADE is here"; exit 0; fi
: "${ANDROID_HOME:?}"
export JAVA_HOME=${JAVA_HOME:-$(/usr/libexec/java_home -v 21)}
mkdir -p "$W/models"; cd "$W"
[ -d src ] || git clone -q --depth 1 -b "v$V" https://github.com/microsoft/onnxruntime src
[ -d venv ] || uv venv -q --python 3.12 venv
. venv/bin/activate
uv pip install -q onnx numpy flatbuffers packaging "onnxruntime==$V" 'cmake<4.3' ninja sympy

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
