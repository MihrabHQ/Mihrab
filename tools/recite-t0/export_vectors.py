"""
T4b fixtures: the follower of stream_sim.py, hop by hop, for
__tests__/reciteFollow.test.ts (docs/quran-recite-build.md §3.3).

  venv/bin/python -I scripts/export_vectors.py <model dir> <out dir>

For each case the follower runs with each window's log-probabilities rounded
to steps of 1/16 and floored at -15.9375 (what the fixture stores, one byte
each: q = -16·lp), and the fixture records every hop's
window, its time and the two speech answers the follower may ask for, then
the follower's result: when each word was heard, the stops, the relocations.
The TypeScript port must give the same result from the same hops.

Every case is studio audio from EveryAyah (Hani ar-Rifai, a reciter the model
never saw). Nothing of the maintainer's recordings is used. The same run with
float32 windows is reported beside it, so the rounding is shown not to change
a decision.
"""
import base64
import gzip
import json
import os
import sys

import numpy as np
import onnxruntime as ort
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402
import plain_ort as po  # noqa: E402

po.SESSION = ort.InferenceSession(os.path.join(sys.argv[1], "model.int8.onnx"))
import stream_sim as ss  # noqa: E402

OUT = sys.argv[2]
REC = "Hani_Rifai_64kbps"


def ayah_wave(s, a):
    w, _ = sf.read(os.path.join(ev.ROOT, "wav", REC, f"{s:03d}{a:03d}.wav"), dtype="float32")
    return w


def join(parts):
    gap = np.zeros(int(ss.PAUSE * 16000), dtype=np.float32)
    out = []
    for p in parts:
        out += [p, gap]
    return np.concatenate(out)


def words(s, a0, a1):
    out = []
    for a in range(a0, a1 + 1):
        out += ev.expected_words(s, a)
    return out


# name: (audio, expected words, start anywhere)
CASES = {
    "ikhlas": (lambda: join([ayah_wave(112, a) for a in range(1, 5)]), lambda: words(112, 1, 4), False),
    "fatihah": (lambda: join([ayah_wave(1, a) for a in range(1, 8)]), lambda: words(1, 1, 7), False),
    # 67:3 not recited: the follower must pass its words and carry on at 67:4.
    "mulk-skip": (lambda: join([ayah_wave(67, a) for a in (1, 2, 4, 5)]), lambda: words(67, 1, 5), False),
    # al-Ikhlāṣ twice: the second time the reciter goes back to its start.
    "ikhlas-again": (lambda: join([ayah_wave(112, a) for a in (1, 2, 3, 4, 1, 2, 3, 4)]), lambda: words(112, 1, 4), False),
    # A page begun at 67:3: found there; 67:1–2 neither heard nor passed.
    "mulk-anywhere": (lambda: join([ayah_wave(67, a) for a in (3, 4, 5)]), lambda: words(67, 1, 5), True),
    # al-Raḥmān's refrain three times on one page: the follower must not take
    # the refrain it has just heard for the next one (nearest_copy).
    "rahman-refrain": (lambda: join([ayah_wave(55, a) for a in range(13, 21)]), lambda: words(55, 13, 20), False),
}


def quant(lp):
    return (-np.clip(np.round(-lp * 16.0), 0, 255) / 16.0).astype(np.float32)


def greedy(lp):
    out, prev = [], -1
    for i in lp.argmax(axis=1):
        if i != prev and i != 0:
            out.append(po.TOKENS[i])
        prev = i
    return "".join(" " if c == "▁" else c for c in out).strip()


def run(wave, exp0, anywhere, f16):
    hops = []
    orig = ss.letters

    def patched(seg):
        lp, _ = orig(seg)
        if f16:
            lp = quant(lp)
        hops.append(lp)
        return lp, greedy(lp)

    ss.letters = patched
    ss.STOP_LOG.clear()
    ss.RELOC_LOG.clear()
    try:
        heard, skipped, stops = ss.follow(wave, exp0, anywhere)
    finally:
        ss.letters = orig
    return hops, heard, sorted(skipped), stops, list(ss.STOP_LOG), list(ss.RELOC_LOG)


def hop_times_and_speech(wave):
    """The follower's own padded audio and hop times (stream_sim.follow)."""
    floor = max(1e-4, 0.5 * float(np.sqrt(np.percentile(
        wave[: len(wave) // 1600 * 1600].reshape(-1, 1600).__pow__(2).mean(axis=1), 5))))
    tail = np.random.default_rng(0).normal(0.0, floor, int(ss.TAIL * 16000)).astype(np.float32)
    w = np.concatenate([wave, tail])
    total = len(w) / 16000
    ts, t = [], ss.HOP
    while t <= total + ss.HOP:
        ts.append(t)
        t += ss.HOP
    return ts, [[bool(ss.speaking(w, t - ss.RELOCATE_AFTER, t)), bool(ss.speaking(w, t - ss.STUCK, t))] for t in ts]


def main():
    os.makedirs(OUT, exist_ok=True)
    report = {}
    for name, (audio, exp, anywhere) in CASES.items():
        wave, exp0 = audio(), exp()
        hops, heard, skipped, stops, stop_log, reloc = run(wave, exp0, anywhere, True)
        _, heard32, skipped32, stops32, _, _ = run(wave, exp0, anywhere, False)
        ts, speech = hop_times_and_speech(wave)
        assert len(ts) == len(hops), (name, len(ts), len(hops))
        fx = {
            "name": name,
            "words": exp0,
            "startAnywhere": anywhere,
            "hops": [{
                "t": t,
                "T": int(lp.shape[0]),
                "lp": base64.b64encode(np.round(-lp * 16.0).astype(np.uint8).tobytes()).decode(),
                "speech": sp,
            } for t, lp, sp in zip(ts, hops, speech)],
            "heardAt": heard,
            "skipped": skipped,
            "stops": stops,
            "stopLog": stop_log,
            "relocLog": reloc,
        }
        with gzip.open(os.path.join(OUT, f"{name}.json.gz"), "wt", encoding="utf-8") as f:
            json.dump(fx, f, ensure_ascii=False)
        report[name] = {
            "seconds": round(len(wave) / 16000, 1),
            "words": len(exp0),
            "hops": len(hops),
            "heard": sum(h is not None for h in heard),
            "skipped": [exp0[k] for k in skipped],
            "stops": stops,
            "relocations": reloc,
            "float32_same_decisions": [h is None for h in heard] == [h is None for h in heard32]
            and skipped == skipped32 and stops == stops32,
            "bytes": os.path.getsize(os.path.join(OUT, f"{name}.json.gz")),
        }
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
