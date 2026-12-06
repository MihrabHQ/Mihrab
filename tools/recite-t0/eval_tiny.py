"""
T0 (docs/quran-recite-plan.md): quran-asr-tiny against the app's own bundled text.

  venv/bin/python -I scripts/eval_tiny.py [wav_dir ...]

For each clip SSSAAA.wav: decode, align the letters to the āyah's expected words
(Mihrab's assets/quran/surahs/SSS.json, reduced by the model's own rules), and
count a word heard when enough of its letters are matched.

Then, for up to 3 interior words of each āyah, cut that word's audio out and
decode again: the cut word should NOT be heard (a "false heard" if it is).

Degraded copies (phone-like band limit, noise) are scored the same way.
"""
import glob
import json
import os
import sys
import time

import numpy as np
import sherpa_onnx
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
# Models, audio and results live outside the repository (never committed).
ROOT = os.environ.get("RECITE_T0", os.path.expanduser("~/recite-t0"))
MODEL = os.environ.get("RECITE_MODEL") or os.path.join(ROOT, "models", "quran-asr-tiny")
MIHRAB = os.path.expanduser("~/git/Mihrab/assets/quran/surahs")
THRESHOLDS = (0.5, 0.6, 0.75)

# ── the model's own reduction (code/quran_asr/text.py, MIT) ────────────────
LETTERS = "ءابتثجحخدذرزسشصضطظعغفقكلمنهوي"
FOLD = {"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ٲ": "ا", "ٳ": "ا", "ى": "ي", "ئ": "ي",
        "ے": "ي", "ی": "ي", "ؤ": "و", "ة": "ه", "ک": "ك"}


def is_mark(c):
    o = ord(c)
    return (0x064B <= o <= 0x065F or o == 0x0670 or 0x06D6 <= o <= 0x06ED or o in (0x0640, 0x200F, 0x06DE)
            or 0x0660 <= o <= 0x0669 or c.isdigit())


def norm_word(w):
    return "".join(FOLD.get(c, c) for c in w if not is_mark(c) and FOLD.get(c, c) in LETTERS)


def expected_words(surah, ayah):
    text = json.load(open(os.path.join(MIHRAB, f"{surah:03d}.json"), encoding="utf-8"))["arabic"][ayah - 1]
    words = []
    for w in text.split():
        n = norm_word(w)
        if n in ("ا", "ي") and words:
            words[-1] += n
        elif n:
            words.append(n)
    # EveryAyah's first-āyah files carry no basmalah; the bundled text does.
    if ayah == 1 and surah not in (1, 9) and words[:4] == ["بسم", "الله", "الرحمن", "الرحيم"]:
        words = words[4:]
    return words


def skeleton(s):
    return s.replace("ا", "").replace("ء", "")


def align(hyp_letters, exp_words):
    """Per expected word: share of its (skeleton) letters matched in a global alignment."""
    ref, owner = [], []
    for i, w in enumerate(exp_words):
        for c in skeleton(w):
            ref.append(c)
            owner.append(i)
    hyp = list(skeleton(hyp_letters))
    n, m = len(hyp), len(ref)
    d = np.zeros((n + 1, m + 1), dtype=np.int32)
    d[:, 0] = np.arange(n + 1)
    d[0, :] = np.arange(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (hyp[i - 1] != ref[j - 1]))
    matched = [0] * len(exp_words)
    i, j = n, m
    while i > 0 and j > 0:
        if d[i, j] == d[i - 1, j - 1] + (hyp[i - 1] != ref[j - 1]):
            if hyp[i - 1] == ref[j - 1]:
                matched[owner[j - 1]] += 1
            i, j = i - 1, j - 1
        elif d[i, j] == d[i - 1, j] + 1:
            i -= 1
        else:
            j -= 1
    sizes = [max(1, len(skeleton(w))) for w in exp_words]
    return [matched[k] / sizes[k] for k in range(len(exp_words))]


# ── the model ──────────────────────────────────────────────────────────────
rec = sherpa_onnx.OfflineRecognizer.from_zipformer_ctc(
    model=os.path.join(MODEL, "model.int8.onnx"), tokens=os.path.join(MODEL, "tokens.txt"), num_threads=2)


def decode(wave):
    s = rec.create_stream()
    s.accept_waveform(16000, wave)
    rec.decode_stream(s)
    r = s.result
    return r.text.replace("▁", " ").strip(), list(r.tokens), list(r.timestamps)


def hyp_words_with_start(tokens, stamps):
    """[(word, start_seconds)] from token stream; ▁ separates words."""
    out, cur, start = [], "", None
    for t, ts in zip(tokens, stamps):
        if t in ("▁", " "):
            if cur:
                out.append((cur, start))
            cur, start = "", None
            continue
        if start is None:
            start = ts
        cur += t
    if cur:
        out.append((cur, start))
    return out


def degrade(wave, kind, rng):
    if kind == "clean":
        return wave
    # Phone band: 300–3400 Hz, then noise at a set SNR.
    from scipy.signal import butter, sosfilt
    sos = butter(4, [300, 3400], btype="band", fs=16000, output="sos")
    w = sosfilt(sos, wave).astype(np.float32)
    snr = {"phone20": 20, "phone10": 10}[kind]
    p = np.mean(w ** 2) + 1e-12
    noise = rng.standard_normal(len(w)).astype(np.float32) * np.sqrt(p / (10 ** (snr / 10)))
    return (w + noise).astype(np.float32)


def main(dirs):
    rng = np.random.default_rng(7)
    results = {}
    t_audio = t_cpu = 0.0
    for kind in ("clean", "phone20", "phone10"):
        heard = {th: [0, 0] for th in THRESHOLDS}
        false = {th: [0, 0] for th in THRESHOLDS}
        neighbours = {th: [0, 0] for th in THRESHOLDS}
        per_ayah = []
        for d in dirs:
            for path in sorted(glob.glob(os.path.join(d, "*.wav"))):
                name = os.path.basename(path)[:-4]
                surah, ayah = int(name[:3]), int(name[3:])
                exp = expected_words(surah, ayah)
                wave, sr = sf.read(path, dtype="float32")
                assert sr == 16000
                wave = degrade(wave, kind, rng)
                t0 = time.perf_counter()
                text, tokens, stamps = decode(wave)
                dt = time.perf_counter() - t0
                if kind == "clean":
                    t_audio += len(wave) / 16000
                    t_cpu += dt
                ratios = align(text.replace(" ", ""), exp)
                for th in THRESHOLDS:
                    heard[th][0] += sum(r >= th for r in ratios)
                    heard[th][1] += len(ratios)
                per_ayah.append((os.path.basename(d), name, round(min(ratios), 2), text, " ".join(exp)))

                # Cut a word out and see whether it is still "heard".
                hw = hyp_words_with_start(tokens, stamps)
                if len(exp) < 3 or len(hw) < 3:
                    continue
                picks = sorted({len(exp) // 4 + 1, len(exp) // 2, (3 * len(exp)) // 4} - {0, len(exp) - 1})
                for k in picks[:3]:
                    # The hypothesis word most like expected word k, by position share.
                    h = min(range(len(hw)), key=lambda i: abs(i / max(1, len(hw) - 1) - k / max(1, len(exp) - 1)))
                    if h == 0 or h >= len(hw) - 1:
                        continue
                    a = max(0.0, hw[h][1] - 0.04)
                    b = hw[h + 1][1] - 0.04
                    if b <= a:
                        continue
                    cut = np.concatenate([wave[: int(a * 16000)], wave[int(b * 16000):]])
                    t2, _, _ = decode(cut)
                    r2 = align(t2.replace(" ", ""), exp)
                    for th in THRESHOLDS:
                        false[th][0] += r2[k] >= th
                        false[th][1] += 1
                        for nb in (k - 1, k + 1):
                            if 0 <= nb < len(exp) and ratios[nb] >= th:
                                neighbours[th][0] += r2[nb] >= th
                                neighbours[th][1] += 1
        results[kind] = {
            "heard": {th: f"{100 * a / b:.1f}% of {b}" for th, (a, b) in heard.items()},
            "false_heard_after_cut": {th: f"{100 * a / b:.1f}% of {b}" for th, (a, b) in false.items()},
            "neighbours_still_heard": {th: f"{100 * a / b:.1f}% of {b}" for th, (a, b) in neighbours.items()},
        }
        if kind == "clean":
            results["worst_clean"] = sorted(per_ayah, key=lambda x: x[2])[:8]
    results["rtf_mac_2threads"] = round(t_cpu / t_audio, 4)
    results["audio_seconds"] = round(t_audio, 1)
    print(json.dumps(results, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(sys.argv[1:] or sorted(glob.glob(os.path.join(ROOT, "wav", "*"))))
