#!/bin/bash
# Recite training: the GTX 1060 is a laptop chip (it slows itself at 99 C, shuts down at 104 C).
# Slowing down is fine (the maintainer's call); this only guards the shutdown. Every minute:
# three readings in a row at HOT or above pause the training run (it saves on SIGINT); when the
# card has cooled to COOL, the run is started again (it resumes from its checkpoint).
HOT=102; COOL=90
S=/run/user/$(id -u)/recite-heat; mkdir -p "$S"
t=$(nvidia-smi --query-gpu=temperature.gpu --format=csv,noheader,nounits 2>/dev/null | head -1)
[ -n "$t" ] || exit 0
if [ -f "$S/paused" ]; then
  if [ "$t" -le "$COOL" ]; then
    rm -f "$S/paused" "$S/count"
    systemctl --user start --no-block recite-train
    /home/hassan/recite-train/tg.sh "the GPU has cooled to ${t} C: training resumed."
  fi
  exit 0
fi
systemctl --user show -p ActiveState --value recite-train | grep -qE "^(active|activating)$" || { rm -f "$S/count"; exit 0; }
if [ "$t" -ge "$HOT" ]; then
  n=$(( $(cat "$S/count" 2>/dev/null || echo 0) + 1 )); echo $n > "$S/count"
  if [ "$n" -ge 3 ]; then
    touch "$S/paused"; rm -f "$S/count"
    systemctl --user stop recite-train
    /home/hassan/recite-train/tg.sh "the GPU reached ${t} C three minutes running: training paused; it restarts by itself at ${COOL} C."
  fi
else
  rm -f "$S/count"
fi
