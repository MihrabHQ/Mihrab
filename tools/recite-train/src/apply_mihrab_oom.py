"""
Mihrab: the second round of changes to the author's code, after the first trials ran out of
memory (run in the code folder after apply_mihrab.py; safe to run again).

  data.py   no clip longer than MAX_SECONDS after speed and tempo changes: slowing a 4-minute
            ayah to 0.75x ran the 6 GB card out of memory
  train.py  after a batch runs out of memory, free it outside the except block: inside it the
            exception's traceback still holds the failed batch's activations, the memory stayed
            taken, and every later batch failed too (356 in a row)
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
    """        speed = audio.pick_speed(self.augment_cfg, rng) if aug else 1.0
""",
    """        speed = audio.pick_speed(self.augment_cfg, rng) if aug else 1.0
        if e["duration"] / speed > MAX_SECONDS:  # Mihrab: never stretch a long ayah past what fits
            speed = 1.0
"""), (
    """            wave = audio.time_stretch(wave, audio.pick_tempo(self.augment_cfg, rng, len(wave) / audio.SAMPLE_RATE,
                                                             max(1, letters)))
""",
    """            seconds = len(wave) / audio.SAMPLE_RATE
            rate = audio.pick_tempo(self.augment_cfg, rng, seconds, max(1, letters))
            wave = audio.time_stretch(wave, max(rate, seconds / MAX_SECONDS))  # rate < 1 lengthens
"""), (
    "from . import audio, features, mihrab, text\n",
    "from . import audio, features, mihrab, text\n\n"
    "# Mihrab: no training clip longer than this after speed and tempo changes.\n"
    "MAX_SECONDS = 240.0\n")])

patch("train.py", [(
    """                except torch.OutOfMemoryError:
                    # A rare oversized batch: skip it rather than stop the run.
                    del x, lens
                    log_probs = out_lens = loss = None
                    opt.zero_grad(set_to_none=True)
                    torch.cuda.empty_cache()
                    skipped += 1
""",
    """                except torch.OutOfMemoryError:
                    # A rare oversized batch: skip it rather than stop the run.
                    oom = True
                else:
                    oom = False
                if oom:
                    # Mihrab: freed outside the except block, where the traceback no longer holds
                    # the failed batch's activations.
                    x = lens = log_probs = out_lens = loss = total = inter = rest = None
                    opt.zero_grad(set_to_none=True)
                    gc.collect()
                    torch.cuda.empty_cache()
                    skipped += 1
"""), (
    "import csv\n",
    "import csv\nimport gc\n")])
print("patched data.py and train.py (out-of-memory)")
