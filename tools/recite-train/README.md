# Recite: training our own model, on the home server

`docs/quran-recite-progress.md` has the measurements that led here. These are
the files that live on the Dell (`~/recite-train`), kept so the setup can be
rebuilt. No data, weights or secrets are here.

The model is `Abdou/quran-asr-tiny` (MIT: code, weights and the whole training
pipeline), continued from its published `model.pt` on more of what Recite
meets: ordinary people on phone microphones.

| On the server | What |
|---|---|
| `~/recite-bench/venv` | Python 3.13, torch 2.6.0+cu124 (the GTX 1060's driver is 550), the pipeline's requirements |
| `~/recite-train/upstream` | `hf download Abdou/quran-asr-tiny`, untouched |
| `~/recite-train/code` | `upstream/code` with the three patches here |
| `~/recite-train/code/config/mihrab.yaml` | `mihrab.yaml` |
| `~/recite-train/data-retasy` | `RetaSy/quranic_audio_dataset` (not yet in the training set) |
| `~/.config/systemd/user/recite-*` | `systemd/` |

| File | What it does |
|---|---|
| `mihrab-train.patch` | `train.init_from`: start from published weights with a fresh optimizer; crop and noise clips added to the training list; RetaSy counts as ordinary people |
| `mihrab-data.patch` | A training item may be a crop window or a noise clip |
| `src/quran_asr/mihrab.py` | Crop windows (cut between letters, labelled with only what is inside) and noise clips (a phone recording's quiet before its first letter, or synthetic room noise and hum), labelled with nothing |
| `src/align.py` | Every training clip's letters placed in time by the published model (CTC forced alignment, torchaudio): `data/align.jsonl` |
| `src/prepare_retasy.py` | RetaSy split by speaker: a quarter of known speakers and every unknown one are a test set never trained on (`retasy_test.jsonl`); the rest train, labels checked with the published model |
| `src/apply_mihrab.py` | Applies the data.py and train.py changes to the author's code (safe to run twice) |
| `src/apply_mihrab_short.py` | Then: an item shorter than 0.5 s (a window that read almost nothing) is replaced by its whole clip or padded; one stopped the first run with CTC length −1 |
| `src/apply_mihrab_oom.py` | Then: no clip stretched past 240 s by speed/tempo augmentation; after an out-of-memory batch, memory freed outside the except block (it stayed taken, and every later batch failed) |
| `mihrab-download.patch` | No Warsh text needed without Warsh reciters; a tlog file cut short by the connection is fetched again instead of stopping the download |
| `mihrab-prepare.patch` | Checks tlog labels with the published model when there is no run yet; no bf16 on a card without it. No Warsh reciters → the Warsh text (an asset of the author's app) is not needed. Recite is Ḥafṣ only for now |
| `mihrab.yaml` | The author's `full.yaml`, changed: no Warsh, fp32 (half precision is slower on this card), 200 s batches and āyahs up to 4 min (6 GB), lr 2e-5, 2 epochs, `tlog_shards: 351` (every usable shard; the 60 test shards are never trained on) |
| `tg.sh` | One Telegram message through the server's own update bot (`~/.server-update-bot.env`; the chat is read from `notify-failure.sh`) |
| `stage.sh` | `stage.sh download\|prepare\|train\|export`: one stage, logged, a Telegram line at its start and end |
| `progress.sh` + `recite-progress.timer` | Hourly Telegram line: during preparation, the step and its progress; during training, step, hours of audio, letter error, GPU temperature |
| `recite-train.service` | The run: `systemctl --user start recite-train`; `stop` pauses it (SIGINT, it saves); `start` again resumes |
| `heat-guard.sh` + `recite-heat.timer` | Only guards the shutdown: three readings at 102 °C pause the run (it saves), at 90 °C it starts again. The card holds 95–96 °C under load and slows itself at 99 °C, which is fine (maintainer's decision, 2026-12-05). One of its two fans reads 0 RPM |
| `start-when-ready.sh` | Waits for the chain to end and starts `recite-train` if the trial was clean; Telegram either way |
| `snapshot.sh` + `recite-snapshot.timer` | Every 6 h the run's weights go to `runs/mihrab-snapshots/step_N.pt`: the checkpoint is chosen on the fair tests afterwards, not by `best.pt` |
| `src/diagnose.py` | Validation letter error per source, split into wrong, missing and added letters, for the published model and the run (and with the published BatchNorm statistics) |
| `after-download.sh` | download → prepare → prepare_retasy → align → a three-minute trial in another run folder, each reported on Telegram |

Start: `systemctl --user start recite-train`. Watch: `tail -f ~/recite-train/train.log`.

