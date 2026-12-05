"""
T0d: the follower of stream_sim.py on a person's own recordings.

  venv/bin/python -I scripts/own_follow.py

Each clip in $RECITE_T0/own is a recitation of the ranges below, in order. The
canonical text of the ranges is the expected text; the follower runs over the
clip as it would live. Reported per clip: words heard, the words not heard,
delay, stops, and an unsaid word put into the text at three places.
Only text and numbers are printed. The recordings stay on the maintainer's Mac as a private
test set (his decision, 2026-12-05): never committed, never trained on.
"""
import json
import os
import sys
import time

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402
import stream_sim as ss  # noqa: E402

CLIPS = {
    "p601_know_well": [(103, 1, 3), (104, 1, 9), (105, 1, 5)],
    "p585_know_half_well": [(80, 1, 42)],
    "p151_reading": [(7, 1, 11)],
    "p599_fast_zalzala": [(99, 1, 8)],
}


def expected(ranges):
    exp, where = [], []
    for s, a0, a1 in ranges:
        for a in range(a0, a1 + 1):
            for w in ev.expected_words(s, a):
                exp.append(w)
                where.append(f"{s}:{a}")
    return exp, where


def main():
    out = {}
    tot = {"words": 0, "heard": 0, "stops": 0, "cuts": 0, "false": 0, "audio": 0.0, "cpu": 0.0}
    delays_all = []
    for name, ranges in CLIPS.items():
        p = os.path.join(ev.ROOT, "own", name + ".wav")
        if not os.path.exists(p):
            continue
        wave, _ = sf.read(p, dtype="float32")
        exp, where = expected(ranges)
        ss.STOP_LOG.clear()
        ss.RELOC_LOG.clear()
        t0 = time.perf_counter()
        heard_at, skipped, stops = ss.follow(wave, exp)
        cpu = time.perf_counter() - t0
        stop_log = list(ss.STOP_LOG)
        relocs = [f"{t}s: {where[min(a, len(exp) - 1)]} -> {where[b]}" for t, a, b in ss.RELOC_LOG]
        ends = ss.word_ends(wave, exp)
        heard = sum(h is not None for h in heard_at)
        d = [h - e for h, e in zip(heard_at, ends) if h is not None]
        missed = [f"{where[k]} {exp[k]}" for k, h in enumerate(heard_at) if h is None]
        cuts = false = 0
        for k in (len(exp) // 4, len(exp) // 2, 3 * len(exp) // 4):
            near = set(exp[max(0, k - 3): k + 3])
            pool = [w for j, w in enumerate(exp) if abs(j - k) > 6 and w not in near and len(w) >= 2]
            if not pool:
                continue
            x = pool[(k * 7) % len(pool)]
            h2, _, _ = ss.follow(wave, exp[:k] + [x] + exp[k:])
            cuts += 1
            false += h2[k] is not None
        dd = np.array(d) if d else np.array([0.0])
        out[name] = {
            "seconds": round(len(wave) / 16000, 1),
            "words": len(exp),
            "words_per_min": round(60 * len(exp) / (len(wave) / 16000)),
            "heard": f"{100 * heard / len(exp):.1f}%",
            "missed": missed,
            "delay_median_s": round(float(np.median(dd)), 2),
            "delay_p90_s": round(float(np.percentile(dd, 90)), 2),
            "delay_max_s": round(float(dd.max()), 2),
            "stops": stop_log,
            "found_again": relocs,
            "unsaid_word_heard": f"{false}/{cuts}",
        }
        tot["words"] += len(exp); tot["heard"] += heard; tot["stops"] += stops
        tot["cuts"] += cuts; tot["false"] += false
        tot["audio"] += len(wave) / 16000; tot["cpu"] += cpu
        delays_all += d
    da = np.array(delays_all)
    out["all"] = {
        "words": tot["words"],
        "heard": f"{100 * tot['heard'] / max(1, tot['words']):.1f}%",
        "delay_median_s": round(float(np.median(da)), 2),
        "delay_p90_s": round(float(np.percentile(da, 90)), 2),
        "delay_max_s": round(float(da.max()), 2),
        "stops": tot["stops"],
        "unsaid_word_heard": f"{tot['false']}/{tot['cuts']}",
        "cpu_per_audio_second_mac": round(tot["cpu"] / tot["audio"], 3),
    }
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
