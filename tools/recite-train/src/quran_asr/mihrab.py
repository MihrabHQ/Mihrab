"""
Mihrab: train the model on what Recite actually feeds it.

The app decodes the last few seconds of the microphone every 0.4 s: a window that starts and
ends mid-word, and often holds only the room. The published model trained on whole ayahs, so
at a window's end it completes a familiar phrase that has not been said yet ("ولا الضالين"
while the reciter is still on "غير المغضوب"), and on room noise it writes letters. Two kinds of
extra training clip, added to the training list by train.py:

  crop   a window of an aligned clip, labelled with only the letters whose sound lies inside
         it (align.py places every letter in time with the published model);
  noise  a clip with no recitation in it, labelled with nothing: the quiet before a phone
         recording begins (found by the alignments), or synthetic room noise and hum.

Config (the `mihrab:` section of the yaml):
  crop_share        crop windows, in hours per hour of the training audio
  crop_seconds      [shortest, longest] window: the app's is 5 s, a slow phone's 3 s
  noise_share       noise clips, in hours per hour of the training audio
  noise_seconds     [shortest, longest] noise clip
  min_align_score   an alignment's mean letter probability below this is a wrong label: no crops
"""
import json
import os
import random

import numpy as np

from . import audio, text

FRAME = 0.04  # seconds per model output frame
CUT_AFTER = 0.16  # a window edge, after the middle of the last letter it keeps
SR = audio.SAMPLE_RATE
ORDINARY = ("/tlog/", "/iqraeval/", "/retasy/")  # phone recordings: their quiet is a real room's


def load_alignments(path):
    out = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    a = json.loads(line)
                    out[a["path"]] = a
    return out


def add_crops_and_noise(entries, cfg):
    """The training list with crop and noise clips added; and a line saying how many."""
    m = getattr(cfg, "mihrab", None)
    if m is None:
        return entries, "mihrab: off"
    rnd = random.Random(1234)  # the same list every session, so a resumed run sees the same data
    aligns = load_alignments(os.path.join(cfg.paths.data_dir, "align.jsonl"))
    base = sum(e["duration"] for e in entries)
    out = list(entries)

    lo, hi = m.crop_seconds
    cands = []
    for e in entries:
        a = aligns.get(e["path"])
        if (a and a["score"] >= m.min_align_score and e["duration"] >= lo + 0.5
                and len(a["mid"]) == len(text.encode(e["text"]))):
            cands.append((e, a))
    crops = 0
    if cands and m.crop_share > 0:
        mean_len = sum(min(hi, e["duration"]) + lo for e, _ in cands) / (2 * len(cands))
        per = m.crop_share * base / (mean_len * len(cands))
        for e, a in cands:
            for _ in range(int(per) + (rnd.random() < per - int(per))):
                out.append(dict(e, crop=True, duration=round(min(hi, e["duration"]), 3), full_duration=e["duration"],
                                mid=np.asarray(a["mid"], dtype=np.uint16).tobytes()))
                crops += 1

    nlo, nhi = m.noise_seconds
    quiet = [(p, a["lead"]) for p, a in aligns.items()
             if a.get("lead", 0) >= nlo + 0.2 and any(s in p for s in ORDINARY)]
    noise = 0
    if m.noise_share > 0:
        for k in range(int(m.noise_share * base / ((nlo + nhi) / 2))):
            length = rnd.uniform(nlo, nhi)
            lead_path = None
            if quiet and rnd.random() < 0.6:
                lead_path, lead = quiet[rnd.randrange(len(quiet))]
                length = min(length, lead)
            out.append(dict(path=f"noise:{k}", noise=True, lead_path=lead_path, duration=round(length, 3),
                            text="", reciter="noise", riwaya="hafs", source="noise"))
            noise += 1
    added = sum(e["duration"] for e in out[len(entries):]) / 3600
    return out, (f"mihrab: {len(aligns)} alignments; {crops} crop windows from {len(cands)} clips, "
                 f"{noise} noise clips ({len(quiet)} real quiet stretches); +{added:.0f} h")


def crop_plan(e, rng, cfg):
    """
    A window of the clip, on its own timeline, and the letters whose (aligned) sound lies inside:
    (start s, end s, label). Chosen before anything is decoded, so only the window is read.
    """
    lo, hi = cfg.crop_seconds
    total = e.get("full_duration", e["duration"])
    if total < lo + 0.3:
        return None
    mids = np.frombuffer(e["mid"], dtype=np.uint16).astype(np.float64) * FRAME
    tokens = text.encode(e["text"])
    length = rng.uniform(lo, min(hi, total))
    start = rng.uniform(0.0, total - length)
    end = start + length
    # The window's edges move to the nearest point between two letters, so no letter is half in
    # and half out. The model marks a letter late, near the end of its sound, so a cut goes
    # CUT_AFTER past a letter's mark (measured: 0.16 s agrees best with what the model hears in
    # the window, short of the ends it invents).
    cuts = np.concatenate([[0.0], mids[:-1] + CUT_AFTER, [total]])
    start = float(cuts[np.abs(cuts - start).argmin()])
    end = float(cuts[np.abs(cuts - end).argmin()])
    if end - start < lo * 0.6:
        end = min(total, start + length)
    word = text.TOKEN_ID[text.WORD]
    kept = "".join(" " if t == word else text.VOCAB[t] for t, m in zip(tokens, mids) if start <= m < end)
    return start, end, " ".join(kept.split())


def load_window(path, start, end, speed=1.0):
    """Only [start, end) seconds of a recording, mono, at 16 kHz / speed."""
    import soundfile as sf
    import soxr
    with audio.quiet_decoder(), sf.SoundFile(path) as f:
        sr = f.samplerate
        f.seek(min(int(start * sr), max(0, f.frames - 1)))
        wave = f.read(int((end - start) * sr), dtype="float32", always_2d=True)
    wave = audio.to_mono(wave)
    target = SR / speed
    if abs(sr - target) > 1e-3:
        wave = soxr.resample(wave, sr, target, quality="HQ")
    return np.ascontiguousarray(wave, dtype=np.float32)


def noise_wave(e, rng, speed):
    """A recording's quiet before its first letter, or synthetic room noise, of e's length."""
    n = int(e["duration"] * SR / speed)
    if e.get("lead_path"):
        try:
            w = audio.load(e["lead_path"], speed=speed, max_seconds=e["duration"] + 0.1)[:n]
            if len(w) >= SR // 4:
                return w
        except Exception:  # noqa: BLE001
            pass
    level = 10 ** (rng.uniform(-70, -30) / 20)
    w = audio._colored_noise(n, rng)
    w = w / (np.sqrt(np.mean(w ** 2)) + 1e-9) * level
    if rng.random() < 0.3:  # mains hum, as from a charger
        t = np.arange(n) / SR
        f0 = 50.0 if rng.random() < 0.7 else 60.0
        hum = sum(np.sin(2 * np.pi * f0 * h * t + rng.uniform(0, 6.3)) / h for h in (1, 2, 3))
        w = w + hum * level * rng.uniform(0.5, 3.0)
    return w.astype(np.float32)
