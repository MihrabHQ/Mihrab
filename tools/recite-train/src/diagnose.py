"""
Mihrab: why is a run worse than the published model on validation? (run in the code folder)

For the published model, the run's best.pt, and best.pt with the published model's BatchNorm
running statistics put back: letter error per source, and the errors split into substitutions,
deletions and insertions. If putting the statistics back recovers the error, training on short
windows and noise moved the BatchNorm statistics away from whole clips; if deletions dominate,
the model learned to drop letters at clip edges.

  python diagnose.py --config config/mihrab.yaml [run_dir]
"""
import os
import sys

import torch
from torch.utils.data import DataLoader

from quran_asr import config as config_mod
from quran_asr import data, model as model_mod, text


def counts(hyp, ref):
    """(substitutions, deletions, insertions, reference letters), letters only."""
    h, r = hyp.replace(" ", ""), ref.replace(" ", "")
    n, m = len(h), len(r)
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        d[i][0] = i
    for j in range(m + 1):
        d[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (h[i - 1] != r[j - 1]))
    i, j, s, de, ins = n, m, 0, 0, 0
    while i > 0 or j > 0:
        if i > 0 and j > 0 and d[i][j] == d[i - 1][j - 1] + (h[i - 1] != r[j - 1]):
            s += h[i - 1] != r[j - 1]
            i, j = i - 1, j - 1
        elif j > 0 and d[i][j] == d[i][j - 1] + 1:
            de += 1
            j -= 1
        else:
            ins += 1
            i -= 1
    return s, de, ins, m


def main():
    args = config_mod.from_args(__doc__)
    args.add_argument("run_dir", nargs="?")
    a = args.parse_args()
    cfg = config_mod.load(a.config)
    run_dir = a.run_dir or cfg.paths.run_dir
    valid = data.read_manifest(os.path.join(config_mod.manifest_dir(cfg), "valid.jsonl"))
    # DIAG_CPU=1 while a run holds the GPU; DIAG_EVERY=3 for a third of the clips
    dev = torch.device("cpu" if os.environ.get("DIAG_CPU") or not torch.cuda.is_available() else "cuda")
    valid = valid[:: int(os.environ.get("DIAG_EVERY", "1"))]
    torch.set_num_threads(4)
    published = torch.load(cfg.train.init_from, map_location="cpu", weights_only=False)["model"]
    ours = torch.load(os.path.join(run_dir, "best.pt"), map_location="cpu", weights_only=False)["model"]
    bn_back = dict(ours)
    for k, v in published.items():
        if "running_mean" in k or "running_var" in k or "num_batches_tracked" in k:
            bn_back[k] = v
    loader = DataLoader(data.RecitationDataset(valid), collate_fn=data.collate,
                        batch_sampler=data.DurationBatchSampler(valid, 60, 1.0, False), num_workers=2)
    for name, state in (("published", published), ("ours", ours), ("ours + published BatchNorm stats", bn_back)):
        m = model_mod.build(cfg.model, len(text.VOCAB))
        m.load_state_dict(state)
        m.to(dev).eval()
        tot = {}
        with torch.no_grad():
            for x, lens, _t, _tl, idx in loader:
                lp, ol = m(x.to(dev), lens.to(dev))
                for ids, i in zip(model_mod.greedy_decode(lp, ol), idx):
                    e = valid[i]
                    c = counts(text.decode(ids), e["text"])
                    for key in ("all", e.get("source") or "studio"):
                        acc = tot.setdefault(key, [0, 0, 0, 0])
                        for j in range(4):
                            acc[j] += c[j]
        line = []
        for key in ("all", "studio", "iqraeval", "tlog"):
            s, de, ins, n = tot[key]
            line.append(f"{key} {100 * (s + de + ins) / n:.2f}% (sub {100 * s / n:.2f} del {100 * de / n:.2f} "
                        f"ins {100 * ins / n:.2f})")
        print(f"{name}:\n  " + "\n  ".join(line), flush=True)


if __name__ == "__main__":
    main()
