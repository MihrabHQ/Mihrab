"""
E1 (docs/quran-recite-uses-plan.md §4.12, docs/quran-recite-build.md §3.4):
does "one unheard word is not a miss" keep clean āyahs from being marked
missed, and still mark the āyahs a reciter really skipped?

  venv/bin/python -I scripts/marks_gate.py <model dir>

The follower of stream_sim.py runs on the studio passages (two reciters the
model never saw) and on the maintainer's four recordings (never trained on).
Each word is heard or not; each āyah is then marked by two rules:

  old: an āyah with any unheard word is missed;
  E1:  an unheard word with heard words on both sides is "taken" (counts
       nowhere); an āyah is missed only when it has two or more unheard
       words in a row (a run), or a run that reaches its edge.

A lone unheard word at the very end of a span, after a heard one, is taken
too: there is nothing after it to wait for. A lone unheard word at the very
start is taken likewise (the follower's first hop).

Gate: clean āyahs marked missed under 2 %; on p585 (80:20–23 skipped) all four
marked. Only text and numbers are printed; the recordings stay on the Mac.
"""
import json
import os
import sys

import onnxruntime as ort
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402
import plain_ort as po  # noqa: E402

if len(sys.argv) > 1:
    po.SESSION = ort.InferenceSession(os.path.join(sys.argv[1], "model.int8.onnx"))
import stream_sim as ss  # noqa: E402
import own_follow as of  # noqa: E402

SKIPPED_ON_PURPOSE = {"p585_know_half_well": {"80:20", "80:21", "80:22", "80:23"}}


def word_states(heard):
    """heard: [bool] per word → 'heard' | 'taken' | 'muted'."""
    n = len(heard)
    out = ["heard" if h else None for h in heard]
    k = 0
    while k < n:
        if heard[k]:
            k += 1
            continue
        j = k
        while j < n and not heard[j]:
            j += 1
        run = j - k
        before = k > 0 and heard[k - 1]
        after = j < n and heard[j]
        lone = run == 1 and (before or k == 0) and (after or j == n)
        for i in range(k, j):
            out[i] = "taken" if lone else "muted"
        k = j
    return out


def mark(where, states, heard):
    """Per āyah: (old rule, E1 rule) → True when missed."""
    ayahs = {}
    for w, st, h in zip(where, states, heard):
        old, new = ayahs.get(w, (False, False))
        ayahs[w] = (old or not h, new or st == "muted")
    return ayahs


def run(name, wave, exp, where):
    heard_at, _, _ = ss.follow(wave, exp)
    heard = [h is not None for h in heard_at]
    states = word_states(heard)
    return mark(where, states, heard), sum(1 for s in states if s == "taken")


def main():
    res = {"clean": {"ayahs": 0, "old_missed": 0, "e1_missed": 0, "taken_words": 0, "where_missed": []},
           "skipped": {}}
    # Studio: the passages of stream_sim, both held-out reciters.
    for reciter in ("Hani_Rifai_64kbps", "Menshawi_32kbps"):
        for surah, a0, a1 in ss.PASSAGES:
            wave, exp, where = None, [], []
            p = ss.passage(reciter, surah, a0, a1)
            if p is None:
                continue
            wave, exp, _ = p
            for a in range(a0, a1 + 1):
                where += [f"{surah}:{a}"] * len(ev.expected_words(surah, a))
            marks, taken = run(reciter, wave, exp, where)
            c = res["clean"]
            c["ayahs"] += len(marks)
            c["old_missed"] += sum(o for o, _ in marks.values())
            c["e1_missed"] += sum(n for _, n in marks.values())
            c["taken_words"] += taken
            c["where_missed"] += [f"{reciter[:5]} {k}" for k, (_, n) in marks.items() if n]
    # The maintainer's recordings.
    for name, ranges in of.CLIPS.items():
        p = os.path.join(ev.ROOT, "own", name + ".wav")
        if not os.path.exists(p):
            continue
        wave, _ = sf.read(p, dtype="float32")
        exp, where = of.expected(ranges)
        marks, taken = run(name, wave, exp, where)
        skipped = SKIPPED_ON_PURPOSE.get(name, set())
        if skipped:
            res["skipped"][name] = {
                "really_skipped": sorted(skipped),
                "e1_marked": sorted(k for k in skipped if marks[k][1]),
                "old_marked": sorted(k for k in skipped if marks[k][0]),
            }
        c = res["clean"]
        for k, (o, n) in marks.items():
            if k in skipped:
                continue
            c["ayahs"] += 1
            c["old_missed"] += o
            c["e1_missed"] += n
            if n:
                c["where_missed"].append(f"{name[:4]} {k}")
        c["taken_words"] += taken
    c = res["clean"]
    c["old_share"] = f"{100 * c['old_missed'] / max(1, c['ayahs']):.1f}%"
    c["e1_share"] = f"{100 * c['e1_missed'] / max(1, c['ayahs']):.1f}%"
    gate_clean = c["e1_missed"] / max(1, c["ayahs"]) < 0.02
    gate_skip = all(set(v["really_skipped"]) == set(v["e1_marked"]) for v in res["skipped"].values())
    res["gate"] = {"clean_under_2pct": gate_clean, "every_skip_marked": gate_skip, "pass": gate_clean and gate_skip}
    print(json.dumps(res, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
