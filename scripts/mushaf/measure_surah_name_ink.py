#!/usr/bin/env python3
"""Measure the ink of what the muṣḥaf's furniture writes in Amiri Quran.

The surah band's name ("سُورَةُ …", as the page table writes it) and the
basmalah are set in Amiri Quran, whose vertical metrics are tall on purpose
(ascent 1.815 em, descent 0.634 em — room for stacked marks). Both platforms
centre the font's METRIC box in a line, and that box's centre is 0.59 em
above the baseline, while the letters sit much lower. Centred by its
metrics, a name sat about half an em below the middle of the band, and the
basmalah hung under its flourishes, on the ayah below.

This shapes each with HarfBuzz and writes what is inked, in ems from the
baseline, so `mushafOrnaments.tsx` can centre the ink instead, and size the
names so that the tallest and the widest both fit.

  src/quran/data/surahNameInk.json
    {"names": [[bottom, top, width], …114], "basmalah": [bottom, top]}

    python3 scripts/mushaf/measure_surah_name_ink.py

Requires: uharfbuzz  (pip install uharfbuzz)
"""
from __future__ import annotations

import json
import re
import sys

FONT = "android/app/src/main/assets/fonts/AmiriQuran.ttf"
PAGES = "src/quran/data/pages.json"
ORNAMENTS = "src/quran/mushafOrnaments.tsx"
OUT = "src/quran/data/surahNameInk.json"


def main() -> int:
    import uharfbuzz as hb

    with open(PAGES, encoding="utf-8") as fh:
        names = [s["name"] for s in json.load(fh)["surahs"]]
    if len(names) != 114:
        print(f"expected 114 surahs, found {len(names)}", file=sys.stderr)
        return 1
    with open(ORNAMENTS, encoding="utf-8") as fh:
        basmalah = re.search(r"const BASMALAH = '([^']+)'", fh.read()).group(1)
    face = hb.Face(hb.Blob.from_file_path(FONT))
    font = hb.Font(face)
    upem = face.upem

    def ink(text: str) -> tuple[float, float, float]:
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(font, buf)
        top = bottom = x = 0.0
        left, right = float("inf"), float("-inf")
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
            ext = font.get_glyph_extents(info.codepoint)
            if ext is not None and ext.width:
                y = pos.y_offset + ext.y_bearing
                top, bottom = max(top, y), min(bottom, y + ext.height)
                start = x + pos.x_offset + ext.x_bearing
                left, right = min(left, start), max(right, start + ext.width)
            x += pos.x_advance
        return round(bottom / upem, 3), round(top / upem, 3), round((right - left) / upem, 3)

    out = {"names": [ink(n) for n in names], "basmalah": ink(basmalah)[:2]}
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write(json.dumps(out, separators=(",", ":")) + "\n")
    tallest = max(t - b for b, t, _ in out["names"])
    widest = max(w for _, _, w in out["names"])
    print(f"wrote {OUT}; tallest {tallest:.3f} em, widest {widest:.3f} em, basmalah {out['basmalah']}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
