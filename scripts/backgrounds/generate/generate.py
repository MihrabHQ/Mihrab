#!/usr/bin/env python3
"""
Draw Mihrab's own card backgrounds.

  python3 scripts/backgrounds/generate/generate.py                 # every picture, full size
  python3 scripts/backgrounds/generate/generate.py --proof m-x ... # quarter size, into ~/Mihrab-backgrounds/proofs
  python3 scripts/backgrounds/generate/generate.py --list          # the pictures, as JSON, for build.ts --own

Full-size masters go to ~/Mihrab-backgrounds/originals/<id>-p.png (2160x3840)
and <id>-l.png (3840x2160), where scripts/backgrounds/build.ts reads them.
Needs numpy, scipy and Pillow.
"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import Canvas, save  # noqa: E402
import nature  # noqa: E402

import nature2  # noqa: E402

SCENES = dict(nature.SCENES)
SCENES.update(nature2.SCENES)
import land  # noqa: E402

SCENES.update(land.SCENES)
try:
    import islamic  # noqa: E402
    SCENES.update(islamic.SCENES)
except ImportError:
    pass
HOME = os.path.join(os.path.expanduser('~'), 'Mihrab-backgrounds')


def main(argv):
    if '--list' in argv:
        import json
        print(json.dumps([{'id': i, 'category': c, 'title': t, 'module': fn.__module__, 'scene': fn.__name__} for i, (fn, c, t) in SCENES.items()]))
        return
    proof = '--proof' in argv
    ids = [a for a in argv if not a.startswith('--')] or list(SCENES)
    out = os.path.join(HOME, 'proofs' if proof else 'originals')
    os.makedirs(out, exist_ok=True)
    for i in ids:
        fn = SCENES[i][0]
        for o in ('p', 'l'):
            t = time.time()
            cv = Canvas(o, 0.25 if proof else 1.0)
            save(fn(cv), os.path.join(out, f'{i}-{o}.png'))
            print(f'{i}-{o} {cv.W}x{cv.H} {time.time() - t:.1f}s', flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
