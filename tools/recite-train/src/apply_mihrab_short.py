"""
Mihrab: the third change after training began (run in the code folder after the others; safe to
run again).

At step 13,600 a training item came out with almost no audio: CTC got an input length of -1 and
the run stopped (2026-12-06 08:18). A crop window read where the file had less audio than its
measured length, or a quiet stretch shorter than it looked, gives a few samples at most. Now:
  - a crop window shorter than half a second is replaced by the whole clip and its whole label;
  - any item shorter than half a second is padded with silence to half a second (its label is
    what was said in it, which silence added after it does not change).
"""
import sys


def patch(path, pairs):
    s = open(path, encoding="utf-8").read()
    for a, b in pairs:
        if b in s:
            continue
        if s.count(a) != 1:
            sys.exit(f"{path}: cannot find the place to patch:\n{a}")
        s = s.replace(a, b)
    open(path, "w", encoding="utf-8").write(s)


patch("quran_asr/data.py", [(
    """                start, end, label = plan
                wave = mihrab.load_window(e["path"], start, end, speed)
""",
    """                start, end, label = plan
                wave = mihrab.load_window(e["path"], start, end, speed)
                if len(wave) < MIN_SAMPLES:  # Mihrab: a window that read (almost) nothing
                    wave, label = audio.load(e["path"], speed=speed), e["text"]
"""), (
    """        feats = features.fbank(torch.from_numpy(wave))
""",
    """        if len(wave) < MIN_SAMPLES:  # Mihrab: CTC needs some frames; silence after the words is not a word
            wave = np.pad(wave, (0, MIN_SAMPLES - len(wave)))
        feats = features.fbank(torch.from_numpy(wave))
"""), (
    "MAX_SECONDS = 240.0\n",
    "MAX_SECONDS = 240.0\n# Mihrab: no training item shorter than this (an empty one stopped the run with CTC length -1).\n"
    "MIN_SAMPLES = audio.SAMPLE_RATE // 2\n"), (
    "import torch\n",
    "import numpy as np\nimport torch\n")])
print("patched data.py (short items)")
