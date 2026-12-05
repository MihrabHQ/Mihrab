"""
Can this Mac train the model? One training step of quran-asr-tiny's own code
(forward, CTC loss, backward, AdamW) on Apple's GPU (MPS) and on the CPU, with a
batch shaped like the app's use: 5-second windows.

  venv/bin/python scripts/mac_train_bench.py
Prints hours of audio trained per hour, to set against the original run's
~24,000 hours of audio in ~1.5 days on an RTX 5070 Ti Laptop.
"""
import os
import sys
import time

import torch
import torch.nn.functional as F

CODE = os.path.expanduser("~/recite-t0/models/quran-asr-tiny/code")
sys.path.insert(0, CODE)
from quran_asr import config as config_mod, model as model_mod, text  # noqa: E402

cfg = config_mod.load(os.path.join(CODE, "config", "full.yaml"))


def run(device, clips, seconds, steps, ctc_on_cpu):
    torch.manual_seed(0)
    model = model_mod.build(cfg.model, len(text.VOCAB)).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=1e-4)
    frames = int(seconds * 100)
    x = torch.randn(clips, frames, 80, device=device)
    lens = torch.full((clips,), frames, dtype=torch.long, device=device)
    letters = int(seconds * 8)
    tgt = torch.randint(1, len(text.VOCAB), (clips, letters))
    tlen = torch.full((clips,), letters, dtype=torch.long)
    model.train()
    times = []
    for i in range(steps + 2):
        t0 = time.perf_counter()
        opt.zero_grad(set_to_none=True)
        lp, out_lens = model(x, lens)[:2]
        if ctc_on_cpu:
            loss = F.ctc_loss(lp.transpose(0, 1).cpu(), tgt, out_lens.cpu(), tlen, blank=0, reduction="sum", zero_infinity=True)
        else:
            loss = F.ctc_loss(lp.transpose(0, 1), tgt.to(device), out_lens, tlen.to(device), blank=0, reduction="sum", zero_infinity=True)
        (loss / tlen.sum()).backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
        opt.step()
        if device.type == "mps":
            torch.mps.synchronize()
        if i >= 2:
            times.append(time.perf_counter() - t0)
    step = sum(times) / len(times)
    print(f"{device.type:4s} ctc_on_cpu={ctc_on_cpu!s:5s} {clips} x {seconds:.0f}s: {step:.2f} s/step = "
          f"{clips * seconds / step:,.0f} h of audio per hour", flush=True)


print("torch", torch.__version__, "mps", torch.backends.mps.is_available(), "threads", torch.get_num_threads())
mps, cpu = torch.device("mps"), torch.device("cpu")
for clips, seconds in ((8, 5.0), (16, 5.0), (32, 5.0), (48, 5.0)):
    for on_cpu in (False, True):
        try:
            run(mps, clips, seconds, 8, on_cpu)
        except Exception as e:
            print(f"mps {clips} x {seconds:.0f}s ctc_on_cpu={on_cpu}: failed:", str(e).splitlines()[0][:120], flush=True)
run(cpu, 84, 5.0, 3, False)
