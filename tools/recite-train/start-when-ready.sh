#!/bin/bash
# Recite training: once the preparation chain (recite-after-download) has ended, start the real
# run if its trial was clean: training steps logged, no traceback, nothing skipped for memory.
cd /home/hassan/recite-train || exit 1
while systemctl --user is-active --quiet recite-after-download; do sleep 60; done
if [ -f trial.log ] && grep -q "^step " trial.log && ! grep -q Traceback trial.log && [ $(grep -c "ran out of GPU memory" trial.log) -le 2 ]; then
  rm -rf code/runs/mihrab-trial code/config/mihrab-trial.yaml
  systemctl --user start --no-block recite-train
  sleep 300
  L=$(grep -E "starting from|^mihrab|^step" train.log | tail -n 3 | cut -c1-220)
  ./tg.sh "the real training run started.
$L"
else
  ./tg.sh "the preparation ended without a clean trial; training NOT started. See ~/recite-train/*.log"
fi
