"""
Mihrab: RetaSy's learners' recordings (arXiv:2405.02675) as training clips and as a test set.

Single ayahs (and the isti'adha and basmala) recited into a phone app by learners in
non-Arabic-speaking countries; some labelled by annotators. Split by speaker, so the test set's
voices are never trained on:

  test   a quarter of the speakers with an id, and every clip without one (their speaker is not
         known, so they cannot be kept apart from the training speakers in the other direction);
         every label, for measuring: data/manifests/<name>/retasy_test.jsonl
  train  the other speakers' clips that are the ayah: the annotators' "correct" and "in_correct"
         (vowel mistakes; the letters are still the ayah's) when the published model's transcript
         is near it, and unlabelled clips when it is as near as prepare.py asks of tlog.
         A basmala or isti'adha said first is added to the label, as for tlog.

Appended to train.jsonl (earlier RetaSy lines replaced). Run after prepare.py:

  python prepare_retasy.py --config config/mihrab.yaml
"""
import glob
import io
import json
import os
import zlib

import numpy as np
import pyarrow.parquet as pq
import soundfile as sf
import soxr

import prepare
from quran_asr import config as config_mod
from quran_asr import quran, text

SURAHS = {"Al-Faatihah": 1, "Al-Ikhlas": 112, "An-Nas": 114, "Al-Kafiroon": 109, "Al-Falaq": 113,
          "Al-Kauthar": 108, "Al-Asr": 103, "Al-Masad": 111, "Al-Humazah": 104, "An-Nasr": 110,
          "Al-Qadr": 97, "Al-Fil": 105, "Al-Maaoon": 107, "Quraish": 106, "Al-NABAA": 78}
KEEP_LABELLED = ("correct", "in_correct")


def skel(t):
    return text.skeleton(text.normalize(t).replace(" ", ""))


def main():
    args = config_mod.from_args(__doc__).parse_args()
    cfg = config_mod.load(args.config)
    m, d = cfg.mihrab, cfg.data
    hafs = quran.load_hafs(cfg.paths.data_dir)
    istiadha, basmala = text.normalize(quran.ISTIADHA), quran.BASMALA
    by_surah = {}
    for name, s in SURAHS.items():
        by_surah[name] = {skel(quran.hafs_label(hafs, s, a)): (s, a)
                          for (ss, a) in hafs if ss == s}

    def ayah_of(surah_name, aya_text):
        k = skel(aya_text or "")
        if k == skel(istiadha):
            return 0, 0, istiadha
        if k == skel(basmala) and surah_name != "Al-Faatihah":
            return 0, 1, basmala
        hit = by_surah.get(surah_name, {}).get(k)
        if hit is None:
            return None
        return hit[0], hit[1], quran.hafs_label(hafs, *hit)

    folder = os.path.join(cfg.paths.data_dir, "audio", "retasy")
    os.makedirs(folder, exist_ok=True)
    rows = []
    files = sorted(glob.glob(os.path.join(m.retasy_dir, "data", "*.parquet")))
    for f in files:
        for batch in pq.ParquetFile(f).iter_batches(batch_size=128):
            for r in batch.to_pylist():
                label = r["final_label"] or "unlabelled"
                hit = ayah_of(r["Surah"], r["Aya"])
                if hit is None and label != "not_related_quran":
                    continue
                path = os.path.join(folder, os.path.splitext(os.path.basename(r["audio"]["path"]))[0] + ".wav")
                if not os.path.exists(path):
                    try:
                        w, sr = sf.read(io.BytesIO(r["audio"]["bytes"]), dtype="float32", always_2d=True)
                    except Exception:  # noqa: BLE001
                        continue
                    w = w.mean(axis=1)
                    if sr != 16000:
                        w = soxr.resample(w, sr, 16000, quality="HQ")
                    sf.write(path, np.clip(w, -1, 1), 16000, subtype="PCM_16")
                dur = sf.info(path).duration
                rid = r["reciter_id"] or "Unknown"
                test = rid == "Unknown" or zlib.crc32(rid.encode()) % 100 < 100 * m.retasy_test_share
                rows.append(dict(path=path, duration=round(dur, 3), label=label, golden=bool(r["golden"]), riwaya="hafs",
                                 speaker=rid, gender=r["reciter_gender"], age=r["reciter_age"],
                                 sura=hit[0] if hit else -1, aya=hit[1] if hit else -1,
                                 text=hit[2] if hit else "", test=test))
    print(f"RetaSy: {len(rows)} clips mapped to a text ({sum(r['test'] for r in rows)} for testing)", flush=True)

    mdir = config_mod.manifest_dir(cfg)
    with open(os.path.join(mdir, "retasy_test.jsonl"), "w", encoding="utf-8", newline="\n") as f:
        for r in rows:
            if r["test"]:
                f.write(json.dumps({k: v for k, v in r.items() if k != "test"}, ensure_ascii=False) + "\n")

    cands = [r for r in rows if not r["test"] and r["text"]
             and (r["label"] in KEEP_LABELLED or r["label"] == "unlabelled")
             and d.min_duration <= r["duration"] <= 30.0]
    heard = prepare.transcribe_tlog(cfg, cands)
    limit = getattr(d, "tlog_max_error", 0.35)
    kept, dropped, relabelled = [], 0, 0
    for r in cands:
        err, label = prepare.best_label(dict(r), heard[r["path"]], hafs)
        if err > (0.5 if r["label"] in KEEP_LABELLED else limit) or len(label) * 1.3 > r["duration"] * 25:
            dropped += 1
            continue
        relabelled += label != r["text"]
        kept.append(dict(path=r["path"], duration=r["duration"], text=text.normalize(label), reciter="retasy",
                         riwaya="hafs", sura=r["sura"], aya=r["aya"], source="retasy"))

    train_path = os.path.join(mdir, "train.jsonl")
    with open(train_path, encoding="utf-8") as f:
        lines = [line for line in f if line.strip() and '"source": "retasy"' not in line]
    with open(train_path, "w", encoding="utf-8", newline="\n") as f:
        f.writelines(lines)
        for e in kept:
            f.write(json.dumps(e, ensure_ascii=False) + "\n")
    print(f"RetaSy: {len(kept)} training clips ({sum(e['duration'] for e in kept) / 3600:.1f} h, "
          f"{relabelled} with a basmala/isti'adha or neighbouring ayah); {dropped} dropped "
          f"(the audio does not match the text)", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
