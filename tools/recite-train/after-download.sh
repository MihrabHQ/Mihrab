#!/bin/bash
# Recite training: everything up to the real run, each step reported on Telegram.
#   download        EveryAyah, Iqra'Eval, tlog (resumes)
#   prepare         manifests; tlog labels checked with the published model
#   prepare_retasy  RetaSy split by speaker: training clips, and a test set never trained on
#   align           every training clip's letters placed in time (for windows and quiet)
#   trial           three minutes of the real config under another run folder: speed and heat
cd /home/hassan/recite-train || exit 1
# FROM=prepare_retasy after-download.sh: start at that step (the ones before it are done)
FROM=${FROM:-download}; go=0
for s in download prepare prepare_retasy align; do
  [ "$s" = "$FROM" ] && go=1
  [ $go = 1 ] && { ./stage.sh $s || exit 1; }
done
cd code && sed -e "s#runs/mihrab#runs/mihrab-trial#g" config/mihrab.yaml > config/mihrab-trial.yaml
/home/hassan/recite-bench/venv/bin/python train.py --config config/mihrab-trial.yaml --stop-after 0.12 > ../trial.log 2>&1
rc=$?
T=$(grep -E "^step|starting from|^train [0-9]|^mihrab|ordinary people|skipped" ../trial.log | tail -n 6 | cut -c1-260)
G=$(nvidia-smi --query-gpu=temperature.gpu,memory.used --format=csv,noheader | head -1)
../tg.sh "three-minute trial of training ended (exit $rc). GPU: $G
$T
Data is ready. The real run has not been started: systemctl --user start recite-train"
