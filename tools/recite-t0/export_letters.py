"""
T4a fixture: the Qur'an as the model spells it, per surah, for
__tests__/reciteLetters.test.ts (docs/quran-recite-build.md §3.1).

  python3 tools/recite-t0/export_letters.py > __tests__/fixtures/recite/letters.json

For each surah: the SHA-256 of its āyahs' expected words (eval_tiny.expected_words),
one āyah per line, words joined by a space; and the full words of a few āyahs
that exercise every rule (a first āyah's basmalah, al-Fātiḥah's, at-Tawbah's
opening, a lone alif joined, 37:130's two-token word, the disjoined letters).
Pure text: no model, no audio.
"""
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("RECITE_T0", "/nonexistent")

# eval_tiny loads the model at import; take its text functions only.
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "eval_tiny.py"), encoding="utf-8").read()
ns = {}
start = src.index("LETTERS = ")
end = src.index("\n\n\n", src.index("def expected_words"))
exec("import json, os\nMIHRAB = %r\n" % os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "quran", "surahs")
     + src[start:end], ns)
expected_words = ns["expected_words"]

SAMPLES = [(1, 1), (1, 2), (2, 1), (2, 2), (9, 1), (19, 1), (36, 1), (37, 130), (42, 2), (68, 1), (96, 1), (114, 6), (2, 255)]

out = {"surahs": {}, "samples": {}}
for s in range(1, 115):
    text = json.load(open(os.path.join(ns["MIHRAB"], f"{s:03d}.json"), encoding="utf-8"))["arabic"]
    lines = [" ".join(expected_words(s, a)) for a in range(1, len(text) + 1)]
    out["surahs"][str(s)] = hashlib.sha256("\n".join(lines).encode("utf-8")).hexdigest()
for s, a in SAMPLES:
    out["samples"][f"{s}:{a}"] = expected_words(s, a)
json.dump(out, sys.stdout, ensure_ascii=False, indent=0)
print()
