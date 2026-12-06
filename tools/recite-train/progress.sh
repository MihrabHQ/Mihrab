#!/bin/bash
# Recite training: one Telegram line on where things are. Run hourly by recite-progress.timer.
# recite-train is a oneshot service: while it runs, systemd calls it "activating".
running() { systemctl --user show -p ActiveState --value "$1" | grep -qE "^(active|activating)$"; }
G=$(nvidia-smi --query-gpu=temperature.gpu --format=csv,noheader 2>/dev/null | head -1)
if ! running recite-train; then
  # Before training: the preparation step that is running, and its last progress line.
  running recite-after-download || exit 0
  S=$(pgrep -af "python (download|prepare|prepare_retasy|align|train).py" | grep -o "[a-z_]*\.py" | head -1)
  L=$(tail -c 400 ~/recite-train/${S%.py}.log 2>/dev/null | tr "\r" "\n" | grep -v "^\s*$" | tail -1 | cut -c1-160)
  ~/recite-train/tg.sh "preparing, step ${S%.py}: ${L} GPU ${G}."
  exit 0
fi
L=$(grep -E "^step" ~/recite-train/train.log | tail -1 | cut -c1-160)
V=$(grep -E "valid: letter error" ~/recite-train/train.log | tail -1 | sed "s/^ *//" | cut -c1-80)
~/recite-train/tg.sh "training: ${L}
last ${V} (published model: 2.88% on this set, which favours it on tlog)
GPU ${G}."
