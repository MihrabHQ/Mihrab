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
| `mihrab-train.patch` | `train.init_from`: start from published weights with a fresh optimizer |
| `mihrab-prepare.patch` | Checks tlog labels with the published model when there is no run yet; no bf16 on a card without it. With `mihrab-download.patch`: no Warsh reciters → the Warsh text (an asset of the author's app) is not needed. Recite is Ḥafṣ only for now |
| `mihrab.yaml` | The author's `full.yaml`, changed: no Warsh, fp32 (half precision is slower on this card), 200 s batches and āyahs up to 4 min (6 GB), lr 1e-4, 3 epochs, `tlog_shards: 351` (every usable shard; the 60 test shards are never trained on) |
| `tg.sh` | One Telegram message through the server's own update bot (`~/.server-update-bot.env`; the chat is read from `notify-failure.sh`) |
| `stage.sh` | `stage.sh download\|prepare\|train\|export`: one stage, logged, a Telegram line at its start and end |
| `progress.sh` + `recite-progress.timer` | Hourly Telegram line while `recite-train.service` runs: step, hours of audio, letter error, GPU temperature |
| `recite-train.service` | The run: `systemctl --user start recite-train`; `stop` pauses it (SIGINT, it saves); `start` again resumes |
| `after-download.sh` | After the first download: prepare, then a three-minute trial under another run name |

Start: `systemctl --user start recite-train`. Watch: `tail -f ~/recite-train/train.log`.

Not done yet:
RetaSy as a training source (split by speaker; the test half never trained on),
training on 5-second windows cut mid-word, noise-only clips as silence.
