"""Fetch EveryAyah test clips for T0 into ~/recite-t0/audio/<reciter>/SSSAAA.mp3."""
import os
import sys
import subprocess

ROOT = os.path.expanduser("~/recite-t0/audio")
RECITERS = ["Hani_Rifai_64kbps", "Menshawi_32kbps"]
PASSAGES = [(1, 1, 7), (67, 1, 10), (2, 255, 255), (2, 282, 282), (36, 1, 5),
            (55, 1, 13), (112, 1, 4), (19, 1, 3), (20, 1, 5)]

missing = 0
for r in RECITERS:
    os.makedirs(os.path.join(ROOT, r), exist_ok=True)
    for s, a0, a1 in PASSAGES:
        for a in range(a0, a1 + 1):
            name = f"{s:03d}{a:03d}.mp3"
            dest = os.path.join(ROOT, r, name)
            if os.path.exists(dest) and os.path.getsize(dest) > 0:
                continue
            # curl, not urllib: this Python has no CA bundle, curl uses the system's.
            ok = subprocess.run(["curl", "-sf", "-o", dest, f"https://everyayah.com/data/{r}/{name}"]).returncode == 0
            if not ok:
                missing += 1
                print("miss", r, name, file=sys.stderr)
print("done, missing", missing)
