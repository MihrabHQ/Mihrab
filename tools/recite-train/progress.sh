#!/bin/bash
# Recite training: one Telegram line on where the run is. Run hourly by recite-progress.timer
# while recite-train.service is active.
if ! systemctl --user is-active --quiet recite-train.service; then
  # Before training: the preparation step that is running, and its last progress line.
  systemctl --user is-active --quiet recite-after-download.service || exit 0
  S=$(pgrep -af "python (download|prepare|prepare_retasy|align|train).py" | grep -o "[a-z_]*\.py" | head -1)
  L=$(tail -c 400 ~/recite-train/${S%.py}.log 2>/dev/null | tr "\r" "\n" | grep -v "^\s*$" | tail -1 | cut -c1-160)
  G=$(nvidia-smi --query-gpu=temperature.gpu --format=csv,noheader 2>/dev/null | head -1)
  ~/recite-train/tg.sh "preparing, step ${S%.py}: ${L} GPU ${G}."
  exit 0
fi
M=$(~/recite-bench/venv/bin/python - <<"PY"
import json, os, time
p = os.path.expanduser("~/recite-train/code/runs/mihrab/status.json")
try:
    s = json.load(open(p))
except Exception as e:
    print("training is running; no status yet."); raise SystemExit
step, total = s.get("step", 0), s.get("total_steps") or 0
parts = [f"step {step:,} of {total:,} ({100 * step / total:.0f}%)" if total else f"step {step:,}",
         f"epoch {s.get(\x27epoch\x27, 0) + 1} of {s.get(\x27epochs\x27, \x27?\x27)}",
         f"{s.get(\x27hours_seen\x27, 0):,.0f} h of audio heard"]
for k, label in (("eta_hours", "about {:.1f} h left"), ("audio_h_per_h", "{:,.0f} h of audio per hour")):
    if isinstance(s.get(k), (int, float)): parts.append(label.format(s[k]))
for k in ("valid_cer", "best_cer"):
    if isinstance(s.get(k), (int, float)): parts.append(f"{k.replace(\x27_cer\x27, \x27\x27)} letter error {100 * s[k]:.2f}%")
age = time.time() - s.get("updated_at", 0)
if age > 900: parts.append(f"WARNING: no update for {age / 60:.0f} min")
print("training, " + "; ".join(parts) + ".")
PY
)
G=$(nvidia-smi --query-gpu=temperature.gpu,utilization.gpu,memory.used --format=csv,noheader 2>/dev/null | head -1)
~/recite-train/tg.sh "$M GPU: $G"
