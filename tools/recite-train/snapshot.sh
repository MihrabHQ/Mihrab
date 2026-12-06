#!/bin/bash
# Recite training: keep the weights of the run every 6 hours (runs/mihrab-snapshots/step_N.pt,
# model only), so the checkpoint that does best on the fair tests can be chosen afterwards.
# best.pt is chosen by the validation set, which favours the published model on tlog.
systemctl --user show -p ActiveState --value recite-train | grep -qE "^(active|activating)$" || exit 0
cd /home/hassan/recite-train/code || exit 1
mkdir -p runs/mihrab-snapshots
/home/hassan/recite-bench/venv/bin/python - <<'PY'
import torch
c = torch.load("runs/mihrab/last.pt", map_location="cpu", weights_only=False)
p = "runs/mihrab-snapshots/step_%06d.pt" % c["step"]
torch.save({"model": c["model"], "model_config": c.get("model_config"), "step": c["step"]}, p)
print(p)
PY
