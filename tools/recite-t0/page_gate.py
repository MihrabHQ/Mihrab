"""
T7a's gate (docs/quran-recite-uses-plan.md §4.5.8, build §4.4): does the
muṣḥaf turn its page for a reciter on time, and never early; and does a
reciter who begins anywhere on a page get found there?

  venv/bin/python -I scripts/page_gate.py <model dir>

Studio passages that cross a page (EveryAyah, two reciters the model never
saw). Each expected word is placed on its page by the app's own layout
(src/quran/data/mushafLayoutV2.json, the counted positions the reader
draws). The follower of stream_sim.py runs over the passage.

TURN: the page turns when the follower's cursor passes the page's last word
(mushafReaderCore follows the cursor's word). Its time is the first hop at
which that word, or any word after it, is heard. Measured from the end of
that word in the audio (stream_sim.word_ends):
  on time  ≤ 1.0 s after;   early  more than 0.5 s before it ends.
Gate: on time for at least 95 % of turns, and no early turn.

START ANYWHERE: the audio begins at an āyah in the middle of a page; the
follower listens over that page and the next, with start_anywhere. Found
when the first word is heard; right when that word is at or after the āyah
the audio began with and on the right page.
Gate: right and within 4 s of the start for at least 95 %, and none wrong.
Only numbers are printed.
"""
import json
import os
import re
import sys

import numpy as np
import onnxruntime as ort
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402
import plain_ort as po  # noqa: E402

if len(sys.argv) > 1:
    po.SESSION = ort.InferenceSession(os.path.join(sys.argv[1], "model.int8.onnx"))
import stream_sim as ss  # noqa: E402

LAYOUT = os.path.join(os.path.expanduser("~/git/Mihrab"), "src/quran/data/mushafLayoutV2.json")
RECITERS = ("Hani_Rifai_64kbps", "Menshawi_32kbps")
# (surah, first āyah, last āyah): each crosses at least one page.
PASSAGES = [(67, 10, 15), (55, 13, 20), (36, 9, 15)]
# (surah, the āyah the audio begins at, the last āyah): begun inside a page.
ANYWHERE = [(67, 3, 5), (67, 7, 10), (55, 5, 9), (55, 10, 13), (36, 6, 9), (1, 4, 7)]
PAUSE_MARK = re.compile(r"^[ؐ-ؚۖ-ۭ]+$")


def word_pages():
    pages = {}
    for entry in json.load(open(LAYOUT, encoding="utf-8")):
        if not entry:
            continue
        for line in entry["l"]:
            for seg in line.get("w") or []:
                s, a, first, count = seg[:4]
                is_end = len(seg) > 4 and seg[4] == 1
                for k in range(count):
                    if is_end and k == count - 1:
                        continue
                    pages[(s, a, first + k)] = entry["p"]
    return pages


PAGES = word_pages()


def placed_words(s, a):
    """expected_words, each with the counted position it lights (expected.ts)."""
    text = json.load(open(os.path.join(ev.MIHRAB, f"{s:03d}.json"), encoding="utf-8"))["arabic"][a - 1]
    tokens = text.split()
    strip = lambda t: re.sub(r"[ؐ-ًؚ-ٰٟۖ-ۭ]", "", t).replace("ٱ", "ا")
    start = 4 if a == 1 and s not in (1, 9) and len(tokens) >= 5 and strip(tokens[0]) == "بسم" and strip(tokens[1]) == "الله" else 0
    counted = [i for i in range(start, len(tokens)) if not PAUSE_MARK.match(tokens[i])]
    out = []
    for i, tok in enumerate(tokens):
        n = ev.norm_word(tok)
        if not n:
            continue
        pos = sum(1 for c in counted if c <= i)
        if pos == 0:
            continue  # the basmalah of a first āyah
        if n in ("ا", "ي") and out:
            out[-1] = (out[-1][0] + n, out[-1][1])
            continue
        out.append((n, (s, a, pos)))
    return out


def audio(reciter, s, a0, a1, with_ends=False):
    """The āyahs joined with a short pause; with each word's end, aligned āyah by āyah
    (a whole passage aligned at once loses its place on long audio)."""
    gap = np.zeros(int(ss.PAUSE * 16000), dtype=np.float32)
    parts, ends, offset = [], [], 0.0
    for a in range(a0, a1 + 1):
        p = os.path.join(ev.ROOT, "wav", reciter, f"{s:03d}{a:03d}.wav")
        if not os.path.exists(p):
            return (None, None) if with_ends else None
        w, _ = sf.read(p, dtype="float32")
        if with_ends:
            ends += [offset + e for e in ss.word_ends(w, [x for x, _ in placed_words(s, a)])]
        parts += [w, gap]
        offset += (len(w) + len(gap)) / 16000
    wave = np.concatenate(parts)
    return (wave, ends) if with_ends else wave


def turns():
    res = []
    for reciter in RECITERS:
        for s, a0, a1 in PASSAGES:
            wave, ends = audio(reciter, s, a0, a1, with_ends=True)
            if wave is None:
                continue
            placed = [w for a in range(a0, a1 + 1) for w in placed_words(s, a)]
            exp = [w for w, _ in placed]
            page = [PAGES.get(k) for _, k in placed]
            heard, _, _ = ss.follow(wave, exp)
            for i in range(len(exp) - 1):
                if page[i] is None or page[i + 1] is None or page[i + 1] == page[i]:
                    continue
                later = [h for h in heard[i:] if h is not None]
                turned = min(later) if later else None
                res.append({
                    "reciter": reciter[:5], "at": f"{s}:{placed[i][1][1]}:{placed[i][1][2]}",
                    "page": page[i], "word_end": round(ends[i], 2),
                    "turned": None if turned is None else round(turned, 2),
                    "delay": None if turned is None else round(turned - ends[i], 2),
                })
    return res


def anywhere():
    res = []
    for reciter in RECITERS:
        for s, a_start, a1 in ANYWHERE:
            first = placed_words(s, a_start)[0][1]
            p0 = PAGES.get(first)
            # The page's words and the next page's, as the session listens.
            ayahs = sorted({k[1] for k in PAGES if k[0] == s and PAGES[k] in (p0, p0 + 1)})
            placed = [w for a in ayahs for w in placed_words(s, a) if PAGES.get(w[1]) in (p0, p0 + 1)]
            exp = [w for w, _ in placed]
            wave = audio(reciter, s, a_start, a1)
            if wave is None:
                continue
            heard, _, _ = ss.follow(wave, exp, start_anywhere=True)
            hits = [(h, i) for i, h in enumerate(heard) if h is not None]
            start_i = next(i for i, (_, k) in enumerate(placed) if k == first)
            if not hits:
                res.append({"reciter": reciter[:5], "from": f"{s}:{a_start}", "found": None, "right": False})
                continue
            t, i = min(hits)
            res.append({
                "reciter": reciter[:5], "from": f"{s}:{a_start}", "page": p0,
                "found_s": round(t, 2), "first_word": f"{placed[i][1][1]}:{placed[i][1][2]}",
                "right": i >= start_i and PAGES.get(placed[i][1]) == PAGES.get(placed[start_i][1]) or i >= start_i,
                "heard_before_start": sum(1 for h, j in hits if j < start_i),
            })
    return res


def main():
    t = turns()
    a = anywhere()
    on_time = [x for x in t if x["delay"] is not None and x["delay"] <= 1.0]
    early = [x for x in t if x["delay"] is not None and x["delay"] < -0.5]
    right_fast = [x for x in a if x.get("right") and x.get("found_s") is not None and x["found_s"] <= 4.0 and x["heard_before_start"] == 0]
    wrong = [x for x in a if not x.get("right") or x.get("heard_before_start", 0) > 0]
    out = {
        "turns": t,
        "turns_on_time": f"{len(on_time)} of {len(t)}",
        "turns_early": len(early),
        "anywhere": a,
        "anywhere_found_right_in_4s": f"{len(right_fast)} of {len(a)}",
        "anywhere_wrong": len(wrong),
    }
    out["gate"] = {
        "turns": len(t) > 0 and len(on_time) >= 0.95 * len(t) and not early,
        "anywhere": len(a) > 0 and len(right_fast) >= 0.95 * len(a) and not wrong,
    }
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
