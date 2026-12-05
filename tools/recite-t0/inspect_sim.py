"""Where the follower stops on clean audio, and which cut words it still hears."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stream_sim as S  # noqa: E402

for reciter in ("Hani_Rifai_64kbps", "Menshawi_32kbps"):
    for surah, a0, a1 in S.PASSAGES:
        p = S.passage(reciter, surah, a0, a1)
        if p is None:
            continue
        wave, exp, ends = p
        heard, skipped, stops = S.follow(wave, exp)
        late = [(k, exp[k], round(h - e, 1)) for k, (h, e) in enumerate(zip(heard, ends)) if h is not None and h - e > 2]
        miss = [(k, exp[k]) for k, h in enumerate(heard) if h is None]
        if stops or late or miss:
            print(f"{reciter[:5]} {surah}:{a0}-{a1} stops={stops} late={late} missed={miss}")
        for k in (len(exp) // 3, len(exp) // 2, 2 * len(exp) // 3):
            if k <= 0 or k >= len(exp) - 1:
                continue
            a, b = ends[k - 1] - 0.04, ends[k] - 0.04
            if b <= a:
                continue
            cut = np.concatenate([wave[: int(a * 16000)], wave[int(b * 16000):]])
            h2, _, _ = S.follow(cut, exp)
            if h2[k] is not None:
                ctx = " ".join(exp[max(0, k - 2): k + 3])
                print(f"   FALSE {reciter[:5]} {surah} word {k} '{exp[k]}' in [{ctx}] cut {b - a:.2f}s heard at {h2[k]:.1f}")
