"""
Mihrab: apply our changes to the author's training code (run in the code folder, once; safe to
run again). Copies in align.py, prepare_retasy.py and quran_asr/mihrab.py beside this file first.

  data.py   a training item may be a crop window or a noise clip (quran_asr/mihrab.py)
  train.py  adds them to the training list; RetaSy counts as ordinary people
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
    """    def _item(self, i):
        e = self.entries[i]
        if self.augment_cfg is not None and self.augment_on:
            rng = audio.rng_for((self.seed, self.epoch, i))
            speed = audio.pick_speed(self.augment_cfg, rng)
            wave = audio.load(e["path"], speed=speed)
            # Faster/slower recitation at the same pitch, e.g. a quick review (hadr) or a slow tartil.
            letters = len(e["text"].replace(" ", ""))
            wave = audio.time_stretch(wave, audio.pick_tempo(self.augment_cfg, rng, e["duration"] / speed, letters))
            wave = audio.augment(wave, self.augment_cfg, rng)
        else:
            rng = None
            wave = audio.load(e["path"])
        feats = features.fbank(torch.from_numpy(wave))
        if self.spec_cfg is not None and rng is not None:
            feats = spec_augment(feats, self.spec_cfg, rng)
        return feats, torch.tensor(text.encode(e["text"]), dtype=torch.long), i
""",
    """    def _item(self, i):
        e = self.entries[i]
        label = e["text"]
        aug = self.augment_cfg is not None and self.augment_on
        # Mihrab: crop windows and noise clips (quran_asr/mihrab.py) have their own randomness,
        # drawn even before augmentation starts.
        rng = audio.rng_for((self.seed, self.epoch, i)) if (aug or e.get("crop") or e.get("noise")) else None
        speed = audio.pick_speed(self.augment_cfg, rng) if aug else 1.0
        if e.get("noise"):
            wave, label = mihrab.noise_wave(e, rng, speed), ""
        else:
            plan = mihrab.crop_plan(e, rng, self.mihrab_cfg) if e.get("crop") and self.mihrab_cfg else None
            if plan:  # only the window is decoded: a 5 s window of a 4-minute ayah reads 5 s
                start, end, label = plan
                wave = mihrab.load_window(e["path"], start, end, speed)
            else:
                wave = audio.load(e["path"], speed=speed)
        if aug:
            # Faster/slower recitation at the same pitch, e.g. a quick review (hadr) or a slow tartil.
            letters = len(label.replace(" ", ""))
            wave = audio.time_stretch(wave, audio.pick_tempo(self.augment_cfg, rng, len(wave) / audio.SAMPLE_RATE,
                                                             max(1, letters)))
            wave = audio.augment(wave, self.augment_cfg, rng)
        feats = features.fbank(torch.from_numpy(wave))
        if self.spec_cfg is not None and aug:
            feats = spec_augment(feats, self.spec_cfg, rng)
        return feats, torch.tensor(text.encode(label), dtype=torch.long), i
"""), (
    "from . import audio, features, text\n",
    "from . import audio, features, mihrab, text\n"), (
    """        self.augment_on = True  # off for the first steps of training (see train.py)
""",
    """        self.augment_on = True  # off for the first steps of training (see train.py)
        self.mihrab_cfg = None  # Mihrab: the config's `mihrab` section, for crop windows
""")])

patch("train.py", [(
    """    print(f"train {len(train_entries)} clips ({data.hours(train_entries):.1f} h), "
          f"valid {len(valid_entries)} clips ({data.hours(valid_entries):.1f} h)")
""",
    """    print(f"train {len(train_entries)} clips ({data.hours(train_entries):.1f} h), "
          f"valid {len(valid_entries)} clips ({data.hours(valid_entries):.1f} h)")
    # Mihrab: windows cut mid-word and clips of only the room, as the app feeds the model.
    train_entries, mihrab_line = mihrab.add_crops_and_noise(train_entries, cfg)
    print(mihrab_line)
"""), (
    """    ordinary = ("iqraeval", "tlog")
""",
    """    ordinary = ("iqraeval", "tlog", "retasy")  # Mihrab: + RetaSy's learners
"""), (
    """    train_ds = EpochDataset(train_entries, cfg.augment, cfg.spec_augment, seed=t.seed)
""",
    """    train_ds = EpochDataset(train_entries, cfg.augment, cfg.spec_augment, seed=t.seed)
    train_ds.mihrab_cfg = getattr(cfg, "mihrab", None)
"""), (
    "from quran_asr import data, model as model_mod, text\n",
    "from quran_asr import data, mihrab, model as model_mod, text\n")])
print("patched data.py and train.py")
