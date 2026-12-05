"""
Mihrab: place every letter of every training clip in time, with the published model.

CTC forced alignment of each clip's label against the published model's letter probabilities
(torchaudio; the model is the config's mihrab.align_model). For each clip one line in data/align.jsonl:

  path    the clip
  mid     per token of the label (letters and word breaks), the 40 ms frame at its middle
  score   the mean probability of the label's tokens on their frames: low means a wrong label
  lead    seconds of quiet before the first letter (0.4 s short of where the model marks it:
          the mark comes late, and the sound begins before it)

quran_asr/mihrab.py cuts training windows with `mid` and takes quiet from `lead`. Resumes: clips
already in the file are skipped. Run after prepare.py (and prepare_retasy.py).

  python align.py --config config/mihrab.yaml
"""
import json
import os
import time

import torch
import torchaudio.functional as AF
from torch.utils.data import DataLoader

from quran_asr import config as config_mod
from quran_asr import data, model as model_mod, text

FRAME = 0.04


def main():
    args = config_mod.from_args(__doc__).parse_args()
    cfg = config_mod.load(args.config)
    m = cfg.mihrab
    entries = data.read_manifest(os.path.join(config_mod.manifest_dir(cfg), "train.jsonl"))
    out_path = os.path.join(cfg.paths.data_dir, "align.jsonl")
    done = set()
    if os.path.exists(out_path):
        with open(out_path, encoding="utf-8") as f:
            done = {json.loads(line)["path"] for line in f if line.strip()}
    todo = [e for e in entries if e["path"] not in done and e["duration"] <= m.align_max_seconds]
    print(f"align: {len(done)} clips aligned before, {len(todo)} to align", flush=True)
    if not todo:
        return 0

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    init = torch.load(m.align_model, map_location="cpu", weights_only=False)
    model = model_mod.build(config_mod._wrap(init["model_config"]), len(text.VOCAB))
    model.load_state_dict(init["model"])
    model.to(device).eval()
    loader = DataLoader(data.RecitationDataset(todo), collate_fn=data.collate,
                        batch_sampler=data.DurationBatchSampler(todo, 300, 1.0, False),
                        num_workers=cfg.data.prepare_workers)
    started, count, failed, last = time.time(), 0, 0, 0.0
    with open(out_path, "a", encoding="utf-8", newline="\n") as f, torch.no_grad():
        for x, lens, tokens, token_lens, idx in loader:
            log_probs, out_lens = model(x.to(device), lens.to(device))
            log_probs = log_probs.float()
            offset = 0
            for k, i in enumerate(idx):
                n = int(token_lens[k])
                target = tokens[offset: offset + n]
                offset += n
                frames = int(out_lens[k])
                e = todo[i]
                try:
                    ali, scores = AF.forced_align(log_probs[k: k + 1, :frames],
                                                  target[None].to(device, dtype=torch.int32), blank=0)
                    spans = AF.merge_tokens(ali[0], scores[0].exp(), blank=0)
                except Exception:  # noqa: BLE001 (too short for its label, or an empty label)
                    spans = []
                if n == 0 or len(spans) != n:
                    failed += 1
                    continue
                f.write(json.dumps(dict(
                    path=e["path"],
                    mid=[(s.start + s.end - 1) // 2 for s in spans],
                    score=round(sum(s.score for s in spans) / n, 3),
                    lead=round(max(0.0, spans[0].start * FRAME - 0.4), 2))) + "\n")
                count += 1
            if time.time() - last > 60:
                last = time.time()
                rate = (count + failed) / (last - started)
                print(f"  {count + failed}/{len(todo)} clips, {failed} not alignable, "
                      f"~{(len(todo) - count - failed) / max(rate, 1e-9) / 60:.0f} min left", flush=True)
    print(f"align: {count} clips aligned, {failed} not alignable", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
