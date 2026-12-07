"""
T3 fixture: the model's features (plain_ort.fbank) of a fixed signal, for the
native ports to match (docs/quran-recite-build.md §3.5).

  python3 tools/recite-t0/export_fbank.py > __tests__/fixtures/recite/fbank.json

The signal is made here, not recorded: 1.3 s of a rising tone, two steady
tones and a little noise from a fixed seed, so nothing in the fixture is
anyone's voice or anyone's recording. 1.3 s, not a round number, so the
reflected edge at the end is exercised. Pure numpy: no model.
"""
import base64
import json
import math
import sys

import numpy as np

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
    """plain_ort.fbank, copied: the reference."""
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


n = int(1.3 * SR)
t = np.arange(n) / SR
wave = (0.2 * np.sin(2 * np.pi * (200 + 1500 * t) * t)
        + 0.05 * np.sin(2 * np.pi * 440 * t)
        + 0.03 * np.sin(2 * np.pi * 3100 * t)
        + np.random.default_rng(7).normal(0, 0.01, n)).astype(np.float32)
feats = fbank(wave)
json.dump({
    "sampleRate": SR,
    "samples": n,
    "wave": base64.b64encode(wave.astype("<f4").tobytes()).decode(),
    "frames": int(feats.shape[0]),
    "bins": BINS,
    "feats": base64.b64encode(feats.astype("<f4").tobytes()).decode(),
}, sys.stdout)
print()
