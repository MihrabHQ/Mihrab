"""
cmp_runner.py with the model's answers kept on disk, for sweeping the follower's numbers.

  venv/bin/python -I scripts/cmp_cached.py <new model dir> own_follow|stream_sim|retasy_eval [args]

The follower's thresholds (RECITE_TAU, RECITE_DELTA, RECITE_EDGE_JUMP, …) change what is done
with the model's letter probabilities, not the probabilities: for a given window of audio the
model answers the same whatever they are. So each answer is written under
$RECITE_T0/cache/<model file's hash>/ by the hash of the features it was given, and a second
run with other thresholds reads it back instead of running the model. Results are identical to
cmp_runner.py's (the same arrays, to the bit). RECITE_HOP and RECITE_WINDOW change the windows,
and so miss the cache the first time they are used.
"""
import hashlib
import os
import sys

import numpy as np
import onnxruntime as ort

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402
import plain_ort as po  # noqa: E402

new_dir, script = sys.argv[1], sys.argv[2]
path = os.path.join(new_dir, "model.int8.onnx")
tag = hashlib.sha256(open(path, "rb").read()).hexdigest()[:16]
CACHE = os.path.join(ev.ROOT, "cache", tag)
os.makedirs(CACHE, exist_ok=True)


class Kept:
    def __init__(self, session):
        self.session = session

    def run(self, names, feed):
        x = feed["x"]
        key = hashlib.sha1(np.ascontiguousarray(x).tobytes()).hexdigest()
        f = os.path.join(CACHE, key[:2], key + ".npz")
        if os.path.exists(f):
            try:
                d = np.load(f)
                return [d["lp"], d["ln"]]
            except Exception:
                pass
        lp, ln = self.session.run(names, feed)
        os.makedirs(os.path.dirname(f), exist_ok=True)
        tmp = f + f".{os.getpid()}.tmp.npz"
        np.savez(tmp, lp=lp, ln=ln)
        os.replace(tmp, f)
        return [lp, ln]


so = ort.SessionOptions()
so.intra_op_num_threads = int(os.environ.get("RECITE_THREADS", "2"))  # several runs side by side share the cores
po.SESSION = Kept(ort.InferenceSession(path, sess_options=so))
sys.argv = [script] + sys.argv[3:]
mod = __import__(script)
# RECITE_SET="TH=0.65;SHORT_TAU=0.6;SKIP=-5": numbers of stream_sim.py or forced.py that have no
# environment variable of their own, set after import (both modules are asked for the name).
import forced  # noqa: E402
import stream_sim as _ss  # noqa: E402
for pair in filter(None, os.environ.get("RECITE_SET", "").split(";")):
    name, value = pair.split("=")
    hit = False
    for m in (_ss, forced):
        if hasattr(m, name):
            setattr(m, name, type(getattr(m, name))(float(value)))
            hit = True
    if not hit:
        raise SystemExit(f"RECITE_SET: no such number: {name}")
mod.main()
