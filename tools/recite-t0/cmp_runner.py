"""
Compare a new model with the published one on the follower tests, fairly.

  venv/bin/python -I scripts/cmp_runner.py <new model dir> own_follow|stream_sim|retasy_eval [args]

The follower runs on the NEW model (plain onnxruntime, as the app will). Where a word ends in the
audio, from which the delay is measured, still comes from the PUBLISHED model's whole-file decode,
so both models are timed against the same ends.
"""
import os
import sys

import onnxruntime as ort

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402  (the published model: word ends)
import plain_ort as po  # noqa: E402

new_dir, script = sys.argv[1], sys.argv[2]
po.SESSION = ort.InferenceSession(os.path.join(new_dir, "model.int8.onnx"))
sys.argv = [script] + sys.argv[3:]
mod = __import__(script)
mod.main()
