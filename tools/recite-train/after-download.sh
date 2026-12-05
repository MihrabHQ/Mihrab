#!/bin/bash
# Recite training: once the download ends — prepare, then a three-minute trial of training
# under another run name (so the real run starts clean), and a Telegram line with its speed.
while pgrep -f "download.py --config config/mihrab.yaml" > /dev/null; do sleep 30; done
cd /home/hassan/recite-train || exit 1
tail -n 3 download.log | grep -q "failed=0" || ./tg.sh "download ended; check download.log before training."
./stage.sh prepare || exit 1
cd code && sed -e "s/^name: mihrab/name: mihrab-trial/" -e "s#runs/mihrab#runs/mihrab-trial#g" config/mihrab.yaml > config/mihrab-trial.yaml
/home/hassan/recite-bench/venv/bin/python train.py --config config/mihrab-trial.yaml --stop-after 0.05 > ../trial.log 2>&1
rc=$?
T=$(grep -E "^step|starting from|train [0-9]|ordinary people|skipped" ../trial.log | tail -n 5 | cut -c1-260)
G=$(nvidia-smi --query-gpu=temperature.gpu,memory.used --format=csv,noheader | head -1)
../tg.sh "three-minute trial of training ended (exit $rc). GPU: $G
$T
Everything but tlog is ready. The real run has not been started."
