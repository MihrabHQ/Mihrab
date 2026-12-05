"""
The model without sherpa-onnx: numpy Kaldi fbank (the model card's recipe) +
onnxruntime + greedy CTC. This is what the app will do on the phone, so it must
give the same letters as sherpa-onnx on every test clip.
"""
import glob
import math
import os
import sys

import numpy as np
import onnxruntime as ort
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eval_tiny as ev  # noqa: E402

SR, SHIFT, LENGTH, FFT, BINS = 16000, 160, 400, 512, 80
EPS = np.finfo(np.float32).eps


def mel(f):
    return 1127.0 * math.log(1.0 + f / 700.0)


def banks():
    bins = FFT // 2
    width = SR / FFT
    lo, hi = mel(20.0), mel(SR / 2 - 400.0)
    delta = (hi - lo) / (BINS + 1)
    out = np.zeros((BINS, bins), dtype=np.float64)
    for b in range(BINS):
        left, center, right = lo + b * delta, lo + (b + 1) * delta, lo + (b + 2) * delta
        for i in range(bins):
            m = mel(width * i)
            if left < m < right:
                out[b, i] = (m - left) / (center - left) if m <= center else (right - m) / (right - center)
    return out.astype(np.float32)


BANKS = banks()
WINDOW = np.power(0.5 - 0.5 * np.cos(2 * np.pi * np.arange(LENGTH) / (LENGTH - 1)), 0.85).astype(np.float32)


def fbank(wave):
    n = len(wave)
    t = (n + SHIFT // 2) // SHIFT
    idx = np.arange(t)[:, None] * SHIFT + SHIFT // 2 - LENGTH // 2 + np.arange(LENGTH)[None, :]
    idx = np.where(idx < 0, -idx - 1, idx)
    idx = np.clip(np.where(idx >= n, 2 * n - 1 - idx, idx), 0, n - 1)
    fr = wave[idx].astype(np.float32)
    fr = fr - fr.mean(axis=1, keepdims=True)
    fr = np.concatenate([fr[:, :1] * (1 - 0.97), fr[:, 1:] - 0.97 * fr[:, :-1]], axis=1)
    fr = fr * WINDOW
    spec = np.fft.rfft(fr, n=FFT)
    power = (spec.real ** 2 + spec.imag ** 2).astype(np.float32)
    return np.log(np.maximum(power[:, : FFT // 2] @ BANKS.T, EPS)).astype(np.float32)


TOKENS = [line.split()[0] if not line.startswith(" ") else " " for line in
          open(os.path.join(ev.MODEL, "tokens.txt"), encoding="utf-8").read().splitlines()]
SESSION = ort.InferenceSession(os.path.join(ev.MODEL, "model.int8.onnx"))


def transcribe(wave):
    x = fbank(wave)[None]
    lp, ln = SESSION.run(None, {"x": x, "x_lens": np.array([x.shape[1]], dtype=np.int64)})
    ids = lp[0, : int(ln[0])].argmax(axis=1)
    out, prev = [], -1
    for i in ids:
        if i != prev and i != 0:
            out.append(TOKENS[i])
        prev = i
    return "".join(" " if t == "▁" else t for t in out).strip()


if __name__ == "__main__":
    same = differ = 0
    for p in sorted(glob.glob(os.path.join(ev.ROOT, "wav", "*", "*.wav"))):
        w, _ = sf.read(p, dtype="float32")
        a = transcribe(w)
        b, _, _ = ev.decode(w)
        if " ".join(a.split()) == " ".join(b.split()):
            same += 1
        else:
            differ += 1
            print("DIFF", os.path.basename(p), "|", a[:60], "|", b[:60])
    print(f"same {same}, differ {differ}")
