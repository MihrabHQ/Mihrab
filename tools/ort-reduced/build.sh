#!/bin/bash
# ONNX Runtime for Android with only the operations the recitation model uses.
#
#   tools/ort-reduced/build.sh <work folder> [arm64-v8a|armeabi-v7a]
#
# A trial (README.md beside this has the figures); no build of the app uses it.
set -euo pipefail
W=$1; ABI=${2:-arm64-v8a}; V=1.28.0
: "${ANDROID_HOME:?}" "${JAVA_HOME:?}"
mkdir -p "$W/models"; cd "$W"
[ -d src ] || git clone -q --depth 1 -b "v$V" https://github.com/microsoft/onnxruntime src
[ -d venv ] || uv venv -q --python 3.12 venv
. venv/bin/activate
uv pip install -q onnx numpy flatbuffers packaging "onnxruntime==$V" 'cmake<4.3' ninja sympy
[ -f models/model.int8.onnx ] || curl -fsSL -o models/model.int8.onnx https://github.com/MihrabHQ/Mihrab/releases/download/data-recite-v2/model.int8.onnx
# The runtime joins operations together as it loads a model, and what they are
# joined into is not in the model: without this, "Kernel not found" on the phone.
python - <<'E'
import onnxruntime as o
s = o.SessionOptions(); s.graph_optimization_level = o.GraphOptimizationLevel.ORT_ENABLE_ALL
s.optimized_model_filepath = 'models/as-loaded.onnx'
o.InferenceSession('models/model.int8.onnx', s, providers=['CPUExecutionProvider'])
E
(cd src && python tools/python/create_reduced_build_config.py --format ONNX "$W/models" "$W/ops.config")
python src/tools/ci_build/build.py --build_dir "$W/$ABI" --config MinSizeRel --parallel --update --build --skip_tests \
  --cmake_generator Ninja --android --android_abi "$ABI" --android_api 24 --android_sdk_path "$ANDROID_HOME" \
  --android_ndk_path "$ANDROID_HOME/ndk/27.1.12297006" --build_shared_lib \
  --include_ops_by_config "$W/ops.config" --enable_reduced_operator_type_support --disable_ml_ops \
  --cmake_extra_defines onnxruntime_BUILD_UNIT_TESTS=OFF
ls -la "$W/$ABI/MinSizeRel/libonnxruntime.so"
