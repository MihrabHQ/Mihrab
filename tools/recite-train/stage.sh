#!/bin/bash
# Recite training: run one stage of the pipeline, logged, with a Telegram line at its start and end.
#   stage.sh download|prepare|train|export [extra args]
cd ~/recite-train/code || exit 1
V=~/recite-bench/venv/bin; S="$1"; shift
LOG=~/recite-train/$S.log
~/recite-train/tg.sh "$S started on the Dell."
$V/python "$S.py" --config config/mihrab.yaml "$@" >> "$LOG" 2>&1
rc=$?
T=$(tail -n 4 "$LOG" | tr "\r" "\n" | tail -n 4 | cut -c1-300)
if [ $rc = 0 ]; then ~/recite-train/tg.sh "$S finished.
$T"; else ~/recite-train/tg.sh "$S STOPPED (exit $rc).
$T"; fi
exit $rc
