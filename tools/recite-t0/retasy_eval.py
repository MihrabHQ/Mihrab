"""
T0: the follower on RetaSy/quranic_audio_dataset — single āyahs recited into a
phone by learners in non-Arabic-speaking countries (arXiv:2405.02675), some
labelled by annotators.

  hf download RetaSy/quranic_audio_dataset --repo-type dataset --local-dir $RECITE_T0/data/retasy
  venv/bin/python -I scripts/retasy_eval.py [max unlabelled clips]

Each clip is matched to its āyah in the app's bundled text (the card's text is
in another spelling), then followed as a live recitation of that āyah alone.
Per label: the share of expected words heard, and of clips heard whole.
  correct              should be heard
  not_related_quran,   should NOT be heard: the audio is something else
  not_match_aya
  in_correct           vowel mistakes, which a letters-only model cannot see
  in_complete          part of the āyah
Only numbers are written. The dataset states no licence: measurement only,
never redistributed, never in the repository.
"""
import collections
import glob
import io
import json
import os
import sys

import numpy as np
import pyarrow.parquet as pq
import soundfile as sf
from scipy.signal import resample_poly

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402
import stream_sim as ss  # noqa: E402

SURAHS = {"Al-Faatihah": 1, "Al-Ikhlas": 112, "An-Nas": 114, "Al-Kafiroon": 109, "Al-Falaq": 113,
          "Al-Kauthar": 108, "Al-Asr": 103, "Al-Masad": 111, "Al-Humazah": 104, "An-Nasr": 110,
          "Al-Qadr": 97, "Al-Fil": 105, "Al-Maaoon": 107, "Quraish": 106, "Al-NABAA": 78}
ISTIADHAH, BASMALAH = ss.OPTIONAL[:5], ss.OPTIONAL[5:]


def skel(words):
    return ev.skeleton("".join(words))


def bundled(surah):
    n = len(json.load(open(os.path.join(ev.MIHRAB, f"{surah:03d}.json"), encoding="utf-8"))["arabic"])
    return [ev.expected_words(surah, a) for a in range(1, n + 1)]


CACHE = {}


def expected(surah_name, aya_text):
    """The bundled words of the āyah the card's text names; None when it is not one āyah of the surah."""
    said = skel([ev.norm_word(w) for w in aya_text.split()])
    if said == skel(ISTIADHAH):
        return ISTIADHAH
    if said == skel(BASMALAH):
        return BASMALAH
    s = SURAHS.get(surah_name)
    if s is None:
        return None
    ayahs = CACHE.setdefault(s, bundled(s))
    for words in ayahs:
        if skel(words) == said:
            return words
    return None


def load(b):
    w, sr = sf.read(io.BytesIO(b), dtype="float32")
    if w.ndim > 1:
        w = w.mean(axis=1)
    if sr != 16000:
        g = np.gcd(sr, 16000)
        w = resample_poly(w, 16000 // g, sr // g).astype(np.float32)
    return w


def main():
    cap = int(sys.argv[1]) if len(sys.argv) > 1 else 800
    stat = collections.defaultdict(lambda: collections.Counter())
    unlabelled = skipped = 0
    # RETASY_ONLY=<retasy_test.jsonl>: only the clips of speakers held out of training
    only = None
    if os.environ.get("RETASY_ONLY"):
        only = {os.path.splitext(os.path.basename(json.loads(l)["path"]))[0]
                for l in open(os.environ["RETASY_ONLY"], encoding="utf-8") if l.strip()}
    for f in sorted(glob.glob(os.path.join(ev.ROOT, "data", "retasy", "data", "*.parquet"))):
        pf = pq.ParquetFile(f)
        for batch in pf.iter_batches(batch_size=64):
            for r in batch.to_pylist():
                if only is not None and os.path.splitext(os.path.basename(r["audio"]["path"]))[0] not in only:
                    continue
                label = r["final_label"] or "unlabelled"
                if label == "unlabelled":
                    if unlabelled >= cap:
                        continue
                exp = expected(r["Surah"], r["Aya"] or "")
                if exp is None or label == "multiple_aya":
                    skipped += 1
                    continue
                try:
                    wave = load(r["audio"]["bytes"])
                except Exception:
                    skipped += 1
                    continue
                if len(wave) < 8000 or len(wave) > 60 * 16000:
                    skipped += 1
                    continue
                if label == "unlabelled":
                    unlabelled += 1
                keep = ss.OPTIONAL
                if exp is ISTIADHAH:
                    ss.OPTIONAL = []
                elif exp is BASMALAH:
                    ss.OPTIONAL = ISTIADHAH
                heard_at, _, _ = ss.follow(wave, exp)
                ss.OPTIONAL = keep
                h = sum(x is not None for x in heard_at)
                groups = [label]
                if label == "correct":
                    groups.append("correct/" + (r["reciter_gender"] or "?"))
                    if r["reciter_age"] in ("under_14", "14-18"):
                        groups.append("correct/" + r["reciter_age"])
                    if r["golden"]:
                        groups.append("correct/expert-labelled")
                for g in groups:
                    c = stat[g]
                    c["clips"] += 1
                    c["words"] += len(exp)
                    c["heard"] += h
                    c["whole"] += h == len(exp)
                    c["none"] += h == 0
                    c["seconds"] += len(wave) / 16000
    out = {"mode": "scored" if ss.FORCED else "transcript", "skipped": skipped}
    for g, c in sorted(stat.items()):
        out[g] = {"clips": c["clips"], "words": c["words"], "minutes": round(c["seconds"] / 60, 1),
                  "words_heard": f"{100 * c['heard'] / max(1, c['words']):.1f}%",
                  "clips_heard_whole": f"{100 * c['whole'] / max(1, c['clips']):.1f}%",
                  "clips_nothing_heard": f"{100 * c['none'] / max(1, c['clips']):.1f}%"}
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
